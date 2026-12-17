import * as T from 'three';
import {V,env,plane,camera,rad,PI,TAU,binary,drive} from './pipeline.js';
import {gRot,gX,gZ,deck,cable,span} from './gate.js';
import {bayLevel} from './bay.js';
import {articulate} from './jet.js';

export const clamp=(s,a,b)=>Math.max(a,Math.min(s,b)), sat=x=>clamp(x,0,1);
const {sin,cos,abs,min,max,sqrt,atan2}=Math;
const smooth=x=>{x=sat(x);return x*x*(3-2*x)};
const smoothstep=(a,b,x)=>smooth((x-a)/(b-a));
export const mix=(a,b,t)=>a+(b-a)*t;
const ease=(a,b,rate,dt)=>mix(a,b,1-Math.exp(-rate*dt));
const wrap=a=>a-TAU*Math.floor(.5+a/TAU);
const follow=(a,b,rate,dt)=>a+wrap(b-a)*(1-Math.exp(-rate*dt));

const G0=9.80665, DEG=PI/180;

// ------------------------------------------------------------------
// Claude Fable 5.2 6DOF aerodynamic + fly-by-wire flight model
// ------------------------------------------------------------------
class FlightModel {
 constructor(){
  this.pos=V(); this.vel=V(); this.quat=new T.Quaternion();
  this.omega=V(); // body rates: x pitch-up, y yaw-left, z roll-left (rad/s)
  this.mass=27000; this.S=78.04;
  this.throttle=0.62; this.engine=0.62; this.ab=0;
  this.alpha=0; this.beta=0; this.nz=1; this.mach=0; this.ias=0; this.qbar=0;
  this.surf={pitch:0,roll:0,yaw:0,lef:0,flap:0,brake:0,tv:0,nozzle:0};
  this.brake=0;
  this._v=V(); this._f=V(); this._q=new T.Quaternion();
  this._fwd=V(0,0,-1); this._up=V(0,1,0); this._right=V(1,0,0);
 }
 reset(pos,headingDeg,speed,pitchDeg=0,bankDeg=0){
  this.pos.copy(pos);
  const e=new T.Euler(pitchDeg*DEG,-headingDeg*DEG,-bankDeg*DEG,'YXZ');
  this.quat.setFromEuler(e);
  this.vel.set(0,0,-1).applyQuaternion(this.quat).multiplyScalar(speed);
  this.quat.multiply(new T.Quaternion().setFromAxisAngle(V(1,0,0),1.9*DEG*(235/max(speed,120))**2));
  this.omega.set(0,0,0); this.engine=clamp(this.throttle/0.8,0,1); this.ab=clamp((this.throttle-0.82)/0.18,0,1); this.nz=1;
  this.brake=0; this.ias=speed;
 }
 axes(){
  this._fwd.set(0,0,-1).applyQuaternion(this.quat);
  this._up.set(0,1,0).applyQuaternion(this.quat);
  this._right.set(1,0,0).applyQuaternion(this.quat);
 }
 get heading(){ this.axes(); return (atan2(this._fwd.x,-this._fwd.z)/DEG+360)%360; }
 get yawRad(){ this.axes(); return atan2(this._fwd.x,-this._fwd.z); }
 get pitch(){ this.axes(); return Math.asin(clamp(this._fwd.y,-1,1)); }
 get bank(){ this.axes(); return atan2(-this._right.y,this._up.y); }
 step(dt,c){
  const h=max(this.pos.y,0);
  const rho=1.225*Math.exp(-h/8500), sos=340.3-0.0041*min(h,11000);
  this.axes();
  const fwd=this._fwd, up=this._up, right=this._right;
  const Vmag=max(this.vel.length(),1.0);
  const vb=this._v.copy(this.vel).applyQuaternion(this._q.copy(this.quat).invert());
  const alpha=atan2(-vb.y,-vb.z), beta=Math.asin(clamp(vb.x/Vmag,-1,1));
  const qbar=0.5*rho*Vmag*Vmag, M=Vmag/sos;
  this.alpha=alpha; this.beta=beta; this.mach=M; this.qbar=qbar; this.ias=Vmag*sqrt(rho/1.225);
  // engine spool + afterburner
  this.throttle=clamp(c.throttle,0,1);
  const milCmd=clamp(this.throttle/0.8,0,1), abCmd=clamp((this.throttle-0.82)/0.18,0,1);
  this.engine+=(milCmd-this.engine)*clamp(dt/(this.engine<milCmd?1.1:0.8),0,1);
  const abTarget=this.engine>0.93?abCmd:0;
  this.ab+=(abTarget-this.ab)*clamp(dt/0.45,0,1);
  const sig=Math.pow(rho/1.225,0.75);
  const Tmil=232e3*sig*(1+0.05*M)*(0.06+0.94*Math.pow(this.engine,1.6));
  const T=Tmil+this.ab*(312e3*sig*(1+0.12*M)-Tmil);
  // aerodynamics
  const aa=abs(alpha), sa=Math.sign(alpha);
  let CL;
  const a1=24*DEG, a2=36*DEG, CLa=3.3;
  if(aa<a1) CL=CLa*aa;
  else if(aa<a2){ const t=(aa-a1)/(a2-a1); CL=CLa*a1+(1.52-CLa*a1)*(t*(2-t)); }
  else CL=1.52*sin(2*aa)/sin(2*a2);
  CL*=sa;
  this.brake+=((c.brake?1:0)-this.brake)*clamp(dt/0.35,0,1);
  const wave=0.022*smoothstep(0.86,1.05,M)+0.006*smoothstep(1.05,2.0,M);
  const CD=0.0175+wave+0.125*CL*CL+1.6*Math.pow(sin(aa),2)*smoothstep(a1,50*DEG,aa)+0.055*this.brake+0.4*beta*beta;
  const CY=-1.1*beta;
  const F=this._f.set(0,0,0);
  const vhat=this._v.copy(this.vel).multiplyScalar(1/Vmag);
  const ld=up.clone().addScaledVector(vhat,-up.dot(vhat)); if(ld.lengthSq()>1e-8)ld.normalize();
  const sd=right.clone().addScaledVector(vhat,-right.dot(vhat)); if(sd.lengthSq()>1e-8)sd.normalize();
  const L=qbar*this.S*CL;
  F.addScaledVector(ld,L).addScaledVector(vhat,-qbar*this.S*CD).addScaledVector(sd,qbar*this.S*CY);
  const tvAng=this.surf.tv*20*DEG;
  F.addScaledVector(fwd,T*cos(tvAng));
  this.nz=(L+T*sin(alpha))/(this.mass*G0);
  F.y-=this.mass*G0;
  // fly-by-wire rate command
  const auth=clamp(qbar/9000,0.12,1.0);
  const tvAuth=clamp(T/250e3,0,1)*0.45;
  const pAuth=min(1,auth+tvAuth);
  const alim=27*DEG;
  let qCmd=c.pitch*34*DEG*pAuth;
  if(c.assist){
   const cb=up.y, ab=abs(atan2(-right.y,up.y));
   const w=1-smoothstep(80*DEG,112*DEG,ab);
   qCmd+=(G0/Vmag)*(clamp(1/max(cb,0.2222),1,4.5)-cb)*w*clamp(auth*1.6,0,1);
  }
  const qG=(9.0-1.0)*G0/Vmag, qGn=(-3.0-1.0)*G0/Vmag;
  qCmd=clamp(qCmd,qGn*1.4,qG*1.25);
  if(this.nz>8.6 && qCmd>0) qCmd*=clamp((9.4-this.nz)/0.8,0,1);
  if(this.nz<-2.6 && qCmd<0) qCmd*=clamp((this.nz+3.4)/0.8,0,1);
  const aLim=2.6*(alim-alpha); if(qCmd>aLim) qCmd=aLim;
  const aLimN=2.6*(-12*DEG-alpha); if(qCmd<aLimN) qCmd=aLimN;
  const pCmd=-c.roll*150*DEG*clamp(auth*1.3,0.2,1);
  const rCmd=-2.4*beta-c.yaw*18*DEG*auth;
  const o=this.omega;
  o.x+=(qCmd-o.x)*clamp(dt/0.16,0,1);
  o.z+=(pCmd-o.z)*clamp(dt/0.08,0,1);
  o.y+=(rCmd-o.y)*clamp(dt/0.25,0,1);
  if(aa>40*DEG) o.x-=sa*0.6*dt;
  this.vel.addScaledVector(F,dt/this.mass);
  this.pos.addScaledVector(this.vel,dt);
  const wl=o.length();
  if(wl>1e-7){ this._q.setFromAxisAngle(this._v.copy(o).multiplyScalar(1/wl),wl*dt); this.quat.multiply(this._q).normalize(); }
  // control surfaces
  const s=this.surf, sc=clamp(1.25-qbar/42000,0.3,1.0);
  s.pitch=clamp(c.pitch*sc*0.8+(qCmd-o.x)*1.2-alpha*0.5,-1,1);
  s.roll=clamp(c.roll*sc,-1,1);
  s.yaw=clamp(c.yaw*0.8+beta*4.0,-1,1);
  s.lef=clamp((alpha/DEG-2)/18,0,1)*(M<1.1?1:0.3);
  s.flap=smoothstep(125,90,Vmag)*(alpha>0?1:0.5);
  s.brake=this.brake;
  s.tv=clamp(s.pitch*clamp(1.5-qbar/14000,0,1),-1,1);
  s.nozzle=this.ab>0.02?0.35+0.65*this.ab:clamp(0.7-this.engine*0.9,0,0.7);
 }
}

export const fm=new FlightModel();
export const input={x:0,y:0,yaw:0,throttle:0.62,boost:0,brake:0,orbit:false,lookBack:false};
export const position=plane.position;
export const flight={
 live:false,paused:false,crash:0,elapsed:0,simTime:0,intro:0,
 yaw:0,bank:0,pitch:0,pitchRate:0,rollRate:0,turnRate:0,g:1,thrust:.62,burn:0,airspeed:165,mach:0.48,
 heading:0,altitude:184,ground:0,near:0,climb:0,dist:0,
 spin:0,spinTimer:0,assist:0,returning:false,
 view:0,lookYaw:0,lookUp:0,zoom:1,dragYaw:0,dragPitch:0,dragDelay:0,
 chaseYaw:116*rad,chaseUp:0,chaseRoll:0,center:0,mode:0,warp:0,
};
const f=flight;
let hills,terrain,blocks;

export async function elevationData(){
 [terrain,blocks,hills]=await Promise.all(['surface','ground','hills'].map(n=>binary(n).then(x=>new Int16Array(x))));
 let base=new Uint8Array(blocks.length);
 for(let i=0;i<blocks.length;i++)base[i]=Math.round(6.75*Math.sqrt(Math.max(0,blocks[i])));
 let density=new T.DataTexture(base,4096,4096,T.RedFormat);
 density.magFilter=T.LinearFilter;density.minFilter=T.LinearMipmapLinearFilter;density.generateMipmaps=true;density.needsUpdate=true;
 env.profile.value=density;
}
function terrainHeight(x,z){
 let i=x*.25+1024,j=z*.25+1024;
 if(min(i,j)<0 || max(i,j)>4094){
  i=(x+36864)*.05;j=(z+36864)*.05;
  return max(0,(hills[Math.floor(i)+4096*Math.floor(j)]||0)*.5);
 }
 let k=Math.floor(i)+4096*Math.floor(j),a=i%1,b=j%1;
 return max(0,mix(mix(terrain[k],terrain[k+1],a),mix(terrain[k+4096],terrain[k+4097],a),b)*.25);
}
function building(x,z){
 const i=Math.round(x*.25)+1024,j=Math.round(z*.25)+1024;
 if(i<0||i>=4096||j<0||j>=4096)return 0;
 return blocks[i+j*4096]*.25;
}
function structure(x,y,z,r){
 if(abs(x)<460 && abs(z)<1680){
  let u=(x-gX)*cos(gRot)-(z-gZ)*sin(gRot),v=(z-gZ)*cos(gRot)+(x-gX)*sin(gRot),a=abs(v);
  if(abs(u)<17+r && v>=-1325 && v<1542){
   if(y>deck(v)-10-r*.38 && y<deck(v)+3+r*.33)return true;
   if(a<985 && y>deck(v) && abs(y-cable(v))<1.35+r*.42 && abs(u)>11-r)return true;
   if(abs(a-span)<10+r && y<226 && (abs(u)>max(3.,9.-r) || y<79 ||
      abs(y-112)<9 || abs(y-153)<8 || abs(y-189.4)<7 || y>211))return true;
   if(a>976 && y<deck(v))return true;
  }
 }
 if(x>7340 && x<9950 && z>1080 && z<4060){
  let dx=x-8772,dz=z-2385,a=-.703;
  let u=dx*cos(a)-dz*sin(a),v=dz*cos(a)+dx*sin(a);
  if(abs(u)<14.6+r){
   if(y>bayLevel(v)-13-r*.33 && y<bayLevel(v)+1.6+r*.33)return true;
   if(abs(v)<30 && y<84 || min(abs(abs(v)-392),abs(abs(v)-1096))<7+r && y<160)return true;
  }
 }
 return false;
}
function heightAt(x,z){return max(terrainHeight(x,z),building(x,z))}

export const views=['Chase','Pilot','Formation','Front'];
export const presets=[
 {name:'Golden Gate',x:-1720,y:204,z:-710,deg:117.4},
 {name:'Downtown',x:7470,y:320,z:180,deg:193.5},
 {name:'Low pass',x:-1640,y:42,z:-74,deg:95},
 {name:'Alcatraz',x:2616,y:139,z:-1437,deg:108},
];

// Smoothed chase camera frame (Fable 5.2 style 6DOF follow)
const camFs=V(0,0,-1), camUs=V(0,1,0);
function snapChase(){
 fm.axes(); camFs.copy(fm._fwd); camUs.set(0,1,0);
}

export function jump(n=0){
 let p=presets[n];
 position.set(p.x,p.y,p.z);
 input.throttle=0.62;
 fm.throttle=0.62;
 fm.reset(position,p.deg,n===2?165:215,0,0);
 snapChase();
 Object.assign(f,{mode:n,crash:0,elapsed:0,dist:0,paused:false,yaw:p.deg*rad,pitch:0,pitchRate:0,bank:0,rollRate:0,turnRate:0,spin:0,spinTimer:0,assist:0,returning:false,
   airspeed:fm.ias,burn:0,thrust:0.62,g:1,heading:p.deg,chaseYaw:p.deg*rad,chaseRoll:0,chaseUp:0,
   lookYaw:0,lookUp:0,dragDelay:0,dragYaw:0,dragPitch:0,zoom:1,warp:f.warp+1});
 f.live=true;
}
export function begin(){
 if(!f.live){
  f.live=true; f.elapsed=1.; f.assist=0; f.rollRate=0;
  input.throttle=clamp(f.thrust,0.45,0.78);
  fm.throttle=input.throttle;
  fm.reset(position,f.yaw/rad,max(165,f.airspeed),f.pitch/rad,f.bank/rad);
  snapChase();
 }
 f.paused=false;
}
export function changeView(n=1){f.view=(f.view+n)%views.length;f.warp++;f.zoom=1;f.dragYaw=f.dragPitch=f.dragDelay=0;}
export function trick(s){/* Q/E is now direct rudder in Fable 5.2 6DOF flight */}
export function orbit(dx,dy){
 f.dragYaw=wrap(f.dragYaw-dx*2.9);f.dragPitch=clamp(f.dragPitch+dy*2.9,-1.38,1.09);f.dragDelay=2.2;
}

// Establishing scenic preview before user takes control
let lead={};
const take=28;
function leading(t){
 const d=1-Math.exp(-t*.032);
 const p=V(-1425+d*379,184-24*d+sin(t*.39)*1.3,-620+d*218+sin(t*.104)*14);
 const course=atan2(-81-p.x,p.z-57),s=cos(.193*t-.056);
 const yaw=course+rad*(18*s+3.5*cos(t*.37)+3.1*sin(t*.128+.6));
 const pitch=rad*(-.8-1.36*sin(t*.319)),bank=rad*(-17.7*s+.37+2.1*sin(t*.791));
 const chaseYaw=course-2.11*rad+1.25*rad*sin(.172*t);
 return {p,yaw,pitch,bank,chaseYaw,speed:161+4*sin(.46*t),thrust:.72+.058*sin(.52*t),burn:.366+.09*sin(.52*t),
  framing:{fov:37.3+d*11.+sin(t*.26)*.57,radius:28.9-d*5.94+sin(t*.485+.1)*.86,up:rad*(15.11+1.65*sin(.29*t+.01)),framing:.130+.008*sin(t*.31)}};
}
const path=new T.CatmullRomCurve3([
 leading(take).p, V(-696,157,-235), V(-95,127,34), V(519,95,314), V(1290,79,438), V(2230,152,377),
 V(3320,227,476),V(4646,219,1038),V(5652,205,1567),V(6263,246,2220),V(6825,274,2653),
 V(7790,242,2914),V(8512,196,2272),V(8494,122,1242),V(7673,97,344),V(6124,133,-84),
 V(5149,148,-461),V(4200,104,-1020),V(3110,68,-916),V(1810,52,-448),V(607,44,-21),
 V(-166,34,73),V(-1492,69,477),V(-2439,146,540),V(-3153,211,-138),V(-2980,304,-915),
 V(-2320,363,-1146),V(-1850,329,-865),leading(0).p
]);
path.arcLengthDivisions=2100;
const trackLength=path.getLength(),cruise=186,transition=5.6;
const lengthSec=trackLength/cruise+transition;
function distanceAlong(t){
 if(t<transition){let u=t/transition;return cruise*transition*(u*u*u-.5*u*u*u*u);}
 if(lengthSec-t<transition)return trackLength-distanceAlong(lengthSec-t);
 return cruise*(t-transition*.5);
}
const tangent=s=>path.getTangentAt(sat(s/trackLength));
const headingOf=d=>atan2(d.x,-d.z);
const incline=d=>Math.asin(clamp(d.y,-1,1));
function preview(dt){
 let t=f.intro=(f.intro+dt)%(take+lengthSec);
 let after=t-take;
 let slow=after<=0?leading(t):leading(after<lengthSec/2?take:0);
 let {yaw,pitch,bank,chaseYaw,speed,thrust,burn}=slow;
 lead=slow.framing;
 let rate=0,lift=0,tilt=0,roll=0;
 f.autoGame=0;
 position.copy(slow.p);
 if(after>0){
  let head=smooth(after/transition),tail=smooth((lengthSec-after)/transition);
  const w=head*tail;
  let s=clamp(distanceAlong(after),0,trackLength);
  let velocity=tangent(s);
  let pre=tangent(s-174),upcoming=tangent(s+174);
  let p=path.getPointAt(s/trackLength);
  let turn=wrap(headingOf(upcoming)-headingOf(pre))*cruise/348;
  let lean=clamp(Math.atan(turn*10.55),-1.11,1.11);
  let correction=.12*sin(.185*after)-turn*.41;
  position.copy(p);
  f.autoGame=w;
  yaw+=wrap(headingOf(velocity)-yaw)*w;
  pitch=mix(pitch,incline(velocity),w);
  bank=mix(bank,lean,w);
  lift=w*(incline(upcoming)-incline(pre))*cruise/348;
  rate=turn*w;tilt=w*incline(pre.clone().lerp(velocity,.7));roll=-lean*.206*w;
  chaseYaw+=wrap(headingOf(velocity)+correction-chaseYaw)*w;
  let extra=.172+.063*sin(after*.62)+.27*Math.abs(lean);
  speed=mix(speed,cruise+8*sin(after*.28),w);
  thrust=mix(thrust,.661+extra*.36,w);burn=mix(burn,extra,w);
 }
 f.yaw=yaw;f.pitch=pitch;f.bank=bank;f.pitchRate=lift;f.turnRate=rate;
 f.thrust=thrust;f.burn=burn;f.airspeed=speed;
 f.g=Math.hypot(1.08+.08*sin(.422*t)+speed*lift*.1,speed*rate*.1);
 f.climb=sin(pitch)*speed;
 f.chaseYaw=chaseYaw;f.chaseUp=tilt;f.chaseRoll=roll;
}

function update(dt){
 if(f.crash>0){f.crash+=dt;if(f.crash>1.29){jump(f.mode);f.elapsed=.16;}return;}
 f.elapsed+=dt;
 let rollCmd=input.x, pitchCmd=input.y, yawCmd=input.yaw||0, thr=input.throttle, brk=input.brake;
 // Soft boundary return if flying far outside the San Francisco Bay map
 const p=fm.pos;
 if(Math.hypot(p.x-3180,p.z-2940)>17750)f.returning=true;
 if(f.returning){
  fm.axes();
  const targetHdg=atan2(3180-p.x,-(2940-p.z));
  const err=wrap(targetHdg-fm.yawRad);
  const bankCmd=clamp(err*2.2,-1.1,1.1);
  rollCmd=clamp((bankCmd-fm.bank)*1.8,-1,1);
  pitchCmd=clamp((500-p.y)*0.004-fm.pitch*1.2,-0.3,0.45);
  yawCmd=0; thr=0.65; brk=0;
  if(abs(err)<.35 && Math.hypot(p.x-3180,p.z-2940)<16600)f.returning=false;
 }
 fm.step(dt,{pitch:pitchCmd,roll:rollCmd,yaw:yawCmd,throttle:thr,brake:brk,assist:true});
 position.copy(fm.pos);
 f.dist+=fm.vel.length()*dt;
 f.yaw=fm.yawRad; f.pitch=fm.pitch; f.bank=fm.bank;
 f.airspeed=fm.ias; f.mach=fm.mach; f.g=fm.nz;
 f.thrust=fm.throttle; f.burn=fm.ab; f.climb=fm.vel.y;
 f.rollRate=-fm.omega.z; f.pitchRate=fm.omega.x; f.turnRate=-fm.omega.y;

 // Terrain & structure collision
 const gnd=terrainHeight(p.x,p.z);
 const bld=building(p.x,p.z);
 if(p.y<max(gnd,0)+3.2 || p.y<bld+1.7 || structure(p.x,p.y,p.z,3.39)){
  f.crash=.001; return;
 }
}

const buffQ=new T.Quaternion(), buffE=new T.Euler(0,0,0,'YXZ');
function setAirframe(){
 const t=f.simTime;
 if(!f.live){
  const buff=.41+.64*f.burn+.17*max(0,f.g-1.);
  const slip=.0059*sin(t*2.4)+.0037*sin(t*5.367);
  const pitch=f.pitch+.0185+f.pitchRate*.211+buff*(.00353*sin(t*6.474)+.00135*sin(t*14.347));
  const bank=f.bank+buff*(.0054*sin(t*7.4)+.0025*sin(t*5.241));
  plane.rotation.set(pitch,-(f.yaw+slip+f.turnRate*.159),-bank,'YXZ');
  const control=clamp(-f.rollRate*.47-.16*bank+slip*3,-1.,1.);
  const elevate=clamp(f.pitchRate*2.87+.12*abs(bank)+.032*sin(t*3.6),-1.,1.);
  articulate(control,elevate,clamp(f.turnRate*2.+slip*8.,-1,1),f.thrust,f.burn);
  f.heading=f.yaw/rad;
 }else{
  const buff=.22+.45*f.burn+.12*max(0,abs(f.g)-1.5);
  buffE.set(buff*(.0022*sin(t*6.474)+.001*sin(t*14.347)),0,buff*(.003*sin(t*7.4)+.0016*sin(t*5.241)),'YXZ');
  buffQ.setFromEuler(buffE);
  plane.quaternion.copy(fm.quat).multiply(buffQ);
  const s=fm.surf;
  articulate(s.roll,s.pitch,s.yaw,fm.engine,fm.ab);
  f.heading=fm.heading;
 }
 f.altitude=position.y;
 f.ground=terrainHeight(position.x,position.z);
 f.near=f.altitude-f.ground;
}

const vec=V(),eye=V(),orbitQ=new T.Quaternion(),euler=new T.Euler(0,0,0,'YXZ'),rightV=V(),upO=V(),upRef=V();
let zoom=1;
function setCamera(dt){
 const aspect=max(camera.aspect,.32),t=f.simTime;
 const pilot=f.view===1,formation=f.view===2,reverse=f.view===3;
 if(input.orbit){f.dragDelay=2.0;}
 else if(!f.paused){
  f.dragDelay=max(0,f.dragDelay-dt);
  if(f.dragDelay<=0){f.dragYaw=follow(f.dragYaw,0,3.2,dt);f.dragPitch=ease(f.dragPitch,0,3.2,dt);}
 }
 f.lookYaw=follow(f.lookYaw,f.dragYaw,16,dt);
 f.lookUp=ease(f.lookUp,f.dragPitch,16,dt);
 zoom=ease(zoom,f.zoom,11.,dt);

 const rate=1.+.31*f.burn+.16*max(0,abs(f.g)-1);
 const shake=rad*rate*(.025*sin(16.3*t)+.018*sin(24.7*t)+.032*sin(2.8*t));
 const rock=rad*rate*(.026*sin(11.21*t)+.018*cos(19.04*t)+.055*sin(.87*t));

 if(!f.live){
  // Original Astra cinematic intro framing
  const tracking=f.autoGame;
  const speed=sat((f.airspeed-93)/220);
  let fov=mix(lead.fov,43+speed*6.1+f.burn*1.3,tracking);
  let arm=mix(lead.radius,25.98+speed*.81,tracking);
  let up=mix(lead.up,rad*(16.13+f.burn*.43),tracking);
  let offset=mix(lead.framing,.134-.042*sat(abs(f.bank)),tracking);
  let sm=clamp(1.705/aspect,1.,5.13);
  fov=min(118,2*Math.atan(Math.tan(.5*rad*fov)*sm**.894)/rad);
  arm*=sm**.028*(1.+(.13*abs(sin(f.bank)))*tracking);
  offset*=1.-sat((sm-1.)*.83)*.12;
  plane.visible=true;
  let lookYaw=f.chaseYaw+f.lookYaw-rad*2.4*sat((sm-1.)*1.5)*(1.-tracking);
  let h=clamp(up+f.lookUp,-1.36,1.4);
  arm/=zoom;
  eye.set(0,sin(h)*arm,cos(h)*arm);
  orbitQ.setFromEuler(euler.set(f.chaseUp*cos(lookYaw-f.chaseYaw),-lookYaw,(f.chaseRoll+rock)*.095));
  eye.applyQuaternion(orbitQ); camera.position.addVectors(eye,position);
  camera.up.set(0,1,0); camera.lookAt(position);
  camera.rotateZ(f.chaseRoll+rock+rad*.48*sin(t*.456)*(1.-tracking));
  camera.rotateX(Math.atan(2.*offset*Math.tan(fov*.5*rad))+shake);
  camera.fov=fov; camera.near=.65; camera.updateProjectionMatrix();
  return;
 }

 fm.axes();
 if(pilot){
  plane.visible=false;
  drive.z=-4;
  const gSink=clamp((fm.nz-1)*0.004,-0.02,0.035);
  const s=V(.008*sin(t*2.24),.904-gSink,-6.322).applyQuaternion(plane.quaternion);
  camera.position.copy(position).add(s);
  camera.quaternion.copy(plane.quaternion).multiply(orbitQ.setFromEuler(euler.set(-.122+clamp(f.lookUp,-.175,1.35)+shake,-clamp(f.lookYaw,-1.68,1.68),rock)));
  camera.fov=clamp((66+f.burn*2.5)/zoom,47,102);
  camera.near=.032; camera.updateProjectionMatrix();
  return;
 }

 // Fable 5.2 smooth 6DOF chase camera (supports full loops, rolls & inverted flight!)
 plane.visible=true;
 const k=1-Math.exp(-dt*4.5);
 camFs.lerp(fm._fwd,k).normalize();
 upRef.set(0,1,0).lerp(fm._up,0.34).normalize();
 camUs.lerp(upRef,1-Math.exp(-dt*3.0)).normalize();
 rightV.crossVectors(camFs,camUs);
 if(rightV.lengthSq()<1e-5) rightV.copy(fm._right); else rightV.normalize();
 upO.crossVectors(rightV,camFs).normalize();

 let yawOff=f.lookYaw;
 if(formation) yawOff-=45*rad+sin(t*.195)*.14;
 if(reverse || input.lookBack) yawOff+=PI;
 const baseDist=formation?30:reverse?27:26.5;
 const baseHeight=formation?7.2:reverse?4.5:5.2;
 const elev=atan2(baseHeight,baseDist)+clamp(f.lookUp,-1.15,1.25);
 const stretch=1+clamp(f.burn*0.11+(fm.vel.length()-210)*0.00045,-0.05,0.24);
 const r=Math.hypot(baseDist,baseHeight)*stretch/zoom;
 const cy=cos(yawOff), sy=sin(yawOff), ce=cos(elev), se=sin(elev);
 camera.position.copy(position)
  .addScaledVector(camFs,-r*ce*cy)
  .addScaledVector(rightV,-r*ce*sy)
  .addScaledVector(upO,r*se);

 // Ground & bridge avoidance for chase camera
 let ground=heightAt(camera.position.x,camera.position.z);
 if(ground>camera.position.y-2.5){
  let diff=ground-camera.position.y+2.5;
  camera.position.y+=min(r*.61,diff);
 }
 if(structure(camera.position.x,camera.position.y,camera.position.z,1.3))camera.position.y=max(camera.position.y,position.y+2.);

 camera.up.copy(upO);
 vec.copy(position).addScaledVector(camFs,9*cy).addScaledVector(upO,1.2);
 camera.lookAt(vec);
 camera.rotateX(shake);
 camera.rotateY(rock*.4);

 const fov=48+clamp((fm.vel.length()-180)*0.025,0,8)+f.burn*3.5;
 camera.fov=clamp(fov,42,74);
 camera.near=.65; camera.updateProjectionMatrix();
}

export function advance(dt){
 let running=!f.paused;
 const frameTime=running?dt:0;
 if(!f.live)preview(frameTime);
 else if(frameTime>0){
  let steps=Math.max(1,Math.ceil(frameTime*120));
  for(let j=0;j<steps;j++)update(frameTime/steps);
 }
 f.simTime+=frameTime;
 setAirframe(); setCamera(dt);
}
