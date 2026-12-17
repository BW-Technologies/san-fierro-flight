import {V,TAU,camera,canvas} from './pipeline.js';
import {flight as f,input,position,views,presets,begin,jump,trick,orbit,changeView,sat,clamp} from './flight.js';
import {toggleSound,sound,muted,updateSound} from './audio.js';
const $=id=>document.getElementById(id),body=document.body,docClass=(n,yes)=>body.classList.toggle(n,Boolean(yes));
const ctrl={map:false,help:false,clean:false,touch:false,keys:new Set(),wasPaused:false};
const tickList=[];
const bearing=$('heading'),guide=$('helpbox');
const stick=$('stick'),cursor=stick.firstElementChild;
const now=()=>performance.now()/1000;
const text=(id,s)=>{const c=$(id);if(c.textContent!==String(s))c.textContent=String(s);};

const showMap=()=>{ctrl.map=!ctrl.map;$('chart').classList.toggle('on',ctrl.map);docClass('showmap',ctrl.map);};
let noteUntil=0,tipUntil=0,stillAt=0,liveStart=0;
function note(s,ttl=1.81){text('note',s);noteUntil=now()+ttl;}
let steering=null,touchBoost=false,touchBrake=false,dragX=0,dragY=0;
const wake=()=>{stillAt=now()+3.2;};
const focus=()=>{window.focus();canvas.focus({preventScroll:true});};
function resetInputs(){
 ctrl.keys.clear();steering=null;touchBoost=touchBrake=input.orbit=false;
 stick.style.display='none';dragX=dragY=0;
}
function getControl(){
 if(!f.live){tipUntil=now()+11.;liveStart=now();if(ctrl.touch)note('Drag to steer',3.8);}
 docClass('live',true);begin();focus();sound();wake();
}
function pause(p){f.paused=p;resetInputs();wake();if(!p)focus()}
function help(show=!ctrl.help){
 if(!f.live)getControl();
 ctrl.help=show;guide.hidden=!show;docClass('guide',show);
 if(show){ctrl.wasPaused=f.paused;pause(true);}
 else pause(ctrl.wasPaused);
}
function view(){if(!f.live)getControl();changeView();note(views[f.view]);focus();}
function jumpTo(n){if(ctrl.help)help(false);getControl();jump(n);note(presets[n].name);}
const hot=['KeyW','KeyS','KeyA','KeyD','Numpad8','Numpad5','Numpad4','Numpad6','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyV','KeyC','KeyR','KeyN','KeyH','KeyM','KeyP','Escape','Slash','Digit1','Digit2','Digit3','Digit4'];
function keyDown(e){
 let k=e.code;
 if(!hot.includes(k)||e.metaKey||e.ctrlKey)return;
 e.preventDefault();
 if(e.repeat)return;
 if(ctrl.help){
  if(k==='Escape'||k==='Slash'||k==='KeyP')help(false);
  else if(k.startsWith('Digit'))jumpTo(+k.slice(-1)-1);
  return;
 }
 const was=f.live;
 if(!was)getControl();
 if(k==='Slash'){help();return;}
 if(k==='KeyP'||k==='Escape'){pause(!f.paused);return;}
 if(k==='KeyH'){ctrl.clean=!ctrl.clean;docClass('clean',ctrl.clean);return;}
 if(k==='KeyM'){showMap();return;}
 if(k==='KeyN'){toggleSound();note(muted?'Sound off':'Sound on');return;}
 if(k==='KeyV'){view();return;}
 if(k==='KeyR'){jumpTo(0);return;}
 if(k.startsWith('Digit')){jumpTo(+k.slice(-1)-1);return;}
 if(f.paused)pause(false);
 ctrl.keys.add(k);
}
function pointerDown(e){
 if(ctrl.help){help(false);return;}
 if(steering)return;
 let alt=e.altKey||e.button===2||e.button===1;
 if(!f.live||!alt)getControl();
 if(e.pointerType==='touch'&&!ctrl.touch){ctrl.touch=true;docClass('touch',true);}
 focus();e.preventDefault();canvas.setPointerCapture(e.pointerId);
 steering={x:e.clientX,y:e.clientY,id:e.pointerId,alt};
 input.orbit=alt;wake();
}
function pointerMove(e){
 wake();if(!steering || steering.id!==e.pointerId)return;
 let x=e.clientX-steering.x,y=e.clientY-steering.y;
 if(steering.alt){orbit(x/innerHeight,y/innerHeight);steering.x=e.clientX;steering.y=e.clientY;}
 else{
  const r=Math.min(94,Math.max(52,innerHeight*.101));
  const unit=v=>clamp((Math.abs(v)-4)/(r-4),0,1)*Math.sign(v);
  dragX=unit(x);dragY=unit(y);
  if(Math.hypot(x,y)>6){
   stick.style.display='block';
   stick.style.transform=`translate(${steering.x}px,${steering.y}px)`;
   cursor.style.transform=`translate(${dragX*43}px,${dragY*43}px)`;
  }
 }
}
function pointerUp(e){
 if(steering && steering.id===e.pointerId){
  steering=null;dragX=dragY=0;input.orbit=false;stick.style.display='none';
 }
}
let lastInT=now(), padOk=true;
const stickSm={pitch:0,roll:0,yaw:0};
const padPrev={cam:false,pause:false,map:false};
export function readInput(){
 const t=now(), dt=clamp(t-lastInT,0,0.05); lastInT=t;
 let k=ctrl.keys;
 const held=(a,b)=>k.has(a)||k.has(b)?1:0;

 // GTA V PC Keyboard controls:
 // W = throttle up / afterburner, S = throttle down / air brake
 // A / D = rudder left / right
 // Numpad 8 / 5 (or ArrowUp / ArrowDown) = pitch down / pitch up
 // Numpad 4 / 6 (or ArrowLeft / ArrowRight) = roll left / roll right
 // V = cycle camera, C = look behind (hold)
 let tp=held('Numpad5','ArrowDown')-held('Numpad8','ArrowUp')+dragY;
 let tr=held('Numpad6','ArrowRight')-held('Numpad4','ArrowLeft')+dragX;
 let ty=(k.has('KeyD')?1:0)-(k.has('KeyA')?1:0);
 let thrUp=(k.has('KeyW')||touchBoost)?1:0;
 let thrDn=(k.has('KeyS')||touchBrake)?1:0;
 let lookBack=k.has('KeyC');

 // GTA V Gamepad controls (Xbox / DualSense standard mapping):
 // Left Stick = Roll (X) & Pitch (Y: pull down = pitch up)
 // RT / R2 (btn 7) = Throttle Up / Afterburner, LT / L2 (btn 6) = Throttle Down / Air Brake
 // LB / L1 (btn 4) = Rudder Left, RB / R1 (btn 5) = Rudder Right
 // Right Stick = Orbit Camera, R3 (btn 11) = Look Behind, Select/View (btn 8) = Cycle Camera, Start (btn 9) = Pause
 let pads=[];
 if(padOk && navigator.getGamepads){ try{ pads=navigator.getGamepads()||[]; }catch{ padOk=false; } }
 for(const gp of pads){
  if(!gp || !gp.connected || gp.axes.length<2) continue;
  const dz=v=>Math.abs(v)<0.12?0:(v-Math.sign(v)*0.12)/0.88;
  const lx=dz(gp.axes[0]), ly=dz(gp.axes[1]);
  const rx=gp.axes.length>2?dz(gp.axes[2]):0, ry=gp.axes.length>3?dz(gp.axes[3]):0;
  const btn=i=>gp.buttons[i]?gp.buttons[i].value||0:0;
  const pressed=i=>Boolean(gp.buttons[i]&&gp.buttons[i].pressed);
  const rt=btn(7), lt=btn(6), lb=pressed(4)?1:0, rb=pressed(5)?1:0;
  if(lx||ly||rt>0.1||lt>0.1||lb||rb){ if(!f.live) getControl(); }
  tr+=lx; tp+=ly; ty+=(rb-lb);
  if(rt>0.08) thrUp=Math.max(thrUp,rt);
  if(lt>0.08) thrDn=Math.max(thrDn,lt);
  if(rx||ry){ orbit(rx*dt*0.85,ry*dt*0.7); input.orbit=true; }
  else if(!steering) input.orbit=false;
  if(pressed(11)) lookBack=true;
  const camP=pressed(8), pauseP=pressed(9), mapP=pressed(12);
  if(camP && !padPrev.cam) view();
  if(pauseP && !padPrev.pause) pause(!f.paused);
  if(mapP && !padPrev.map) showMap();
  padPrev.cam=camP; padPrev.pause=pauseP; padPrev.map=mapP;
  break;
 }

 const easeIn=(cur,tgt,up,down)=>cur+(tgt-cur)*Math.min(1,dt*(Math.abs(tgt)>Math.abs(cur)?up:down));
 stickSm.pitch=easeIn(stickSm.pitch,clamp(tp,-1,1),4.8,7.5);
 stickSm.roll=easeIn(stickSm.roll,clamp(tr,-1,1),5.8,18);
 stickSm.yaw=easeIn(stickSm.yaw,clamp(ty,-1,1),4.5,6.5);
 input.x=stickSm.roll;
 input.y=stickSm.pitch;
 input.yaw=stickSm.yaw;
 input.lookBack=lookBack;

 if(f.live && !f.paused){
  const dThr=thrUp-thrDn;
  input.throttle=clamp(input.throttle+dThr*dt*0.52,0,1);
 }
 input.boost=input.throttle>0.82?1:0;
 input.brake=(thrDn>0.5 && input.throttle<0.35)?1:0;
}
const mapImage=new Image();
export function controls(){
 ctrl.touch=matchMedia('(pointer:coarse)').matches;docClass('touch',ctrl.touch);
 if(ctrl.touch)text('takeOver','Tap to control');
 for(let i=0;i<23;i++){
  let t=document.createElement('div');t.className='tick';$('ticks').appendChild(t);tickList.push(t);
 }
 mapImage.src='./assets/chart.jpg';
 document.body.addEventListener('contextmenu',e=>e.preventDefault());
 canvas.addEventListener('pointerdown',pointerDown);
 window.addEventListener('pointermove',pointerMove);
 for(let k of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(k,pointerUp);
 canvas.addEventListener('wheel',e=>{
  if(!f.live||ctrl.help)return;e.preventDefault();
  f.zoom=clamp(f.zoom*Math.exp(-e.deltaY*.00081),.67,1.38);
 },{passive:false});
 window.addEventListener('keydown',keyDown);
 window.addEventListener('keyup',e=>ctrl.keys.delete(e.code));
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&f.live)pause(true);});
 window.addEventListener('blur',()=>{if(f.live)pause(true);});
 $('viewMode').onclick=view;
 $('chart').onclick=()=>{showMap();focus();};
 $('help').onclick=()=>help();$('closeHelp').onclick=()=>help(false);
 $('play').onclick=()=>{help(false);pause(false);};
 $('pause').onclick=()=>pause(!f.paused);
 $('speaker').onclick=()=>{toggleSound();focus();};
 for(let i=0;i<presets.length;i++){
  let b=document.createElement('button');b.innerHTML=`<em>${i+1}</em>${presets[i].name}`;b.onclick=()=>jumpTo(i);$('routes').appendChild(b);
 }
 for(let [i,id] of ['jetBoost','jetBrake'].entries()){
  let c=$(id);let fn=s=>{if(i)touchBrake=s;else touchBoost=s;};
  c.onpointerdown=e=>{e.preventDefault();c.setPointerCapture(e.pointerId);fn(true);};
  c.onpointerup=c.onpointercancel=c.onlostpointercapture=()=>fn(false);
 }
}
function compass(){
 let a=(f.heading%360+360)%360;
 let step=Math.floor(a/5),d=a/5-step;
 let dir=Math.round(a)%360;
 const val=String(dir).padStart(3,'0')+'°';if(val!==bearing.textContent)bearing.textContent=val;
 tickList.forEach((el,i)=>{
  let n=(step+i-11+72)%72;
  let s=n%3!==0?'':n%18===0?'NESW'[n/18]:String(n*5).padStart(3,'0');
  if(s!==el.textContent)el.textContent=s;
  el.style.left=((i-11-d)*22)+'px';el.style.opacity=Math.abs(i-11-d)<1.6?0:1;
 });
}
function chart(){
 if(!mapImage.naturalWidth)return;
 const c=$('map').getContext('2d'),r=210,scale=.0196;
 c.clearRect(0,0,r*2,r*2);
 c.save();c.translate(r,r);c.beginPath();c.arc(0,0,205,0,TAU);c.clip();
 c.fillStyle='#0c2032';c.fillRect(-r,-r,420,420);
 const unit=scale/.0375;
 c.drawImage(mapImage,-(36864+position.x)*scale,-(36864+position.z)*scale,3072*unit,3072*unit);
 c.lineWidth=2.5;c.strokeStyle='#fff9';c.stroke();
 c.save();c.rotate(f.yaw);
 c.beginPath();c.moveTo(0,-3);c.lineTo(-87,-210);c.lineTo(87,-210);c.closePath();
 const grad=c.createLinearGradient(0,0,0,-210);grad.addColorStop(0,'#fff4');grad.addColorStop(1,'#fff0');c.fillStyle=grad;c.fill();
 c.shadowColor='#031823';c.shadowBlur=8;c.fillStyle='#fff';c.beginPath();c.moveTo(0,-20);c.lineTo(14,15);c.lineTo(0,8);c.lineTo(-14,15);c.closePath();c.fill();c.restore();
 c.font='bold 18px Arial';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#eee';c.fillText('N',0,-186);
 for(let [x,z,t] of [[-110,50,'GATE'],[4700,-730,'ALCATRAZ'],[6970,3230,'SF']]){
  const a=(x-position.x)*scale,b=(z-position.z)*scale;
  if(Math.hypot(a,b)<33)continue;
  c.fillStyle=t==='GATE'?'#ffbd9a':'#dcf0fa';c.shadowBlur=5;c.shadowColor='#101724';
  c.font='bold 16px Arial';c.fillText(t,a,b-18);
 }
 c.restore();
}
let timer=0;
const pt=V();
export function ui(time){
 let t=now();
 docClass('tips',t<tipUntil-5.45 && f.view===0);docClass('extraTips',t>tipUntil-4.93 && t<tipUntil && f.view===0);docClass('still',t>stillAt&&!f.paused&&!ctrl.touch&&t>liveStart+6.1);
 docClass('paused',f.paused);docClass('crash',f.crash);docClass('return',f.returning);
 if(f.paused||f.returning||f.crash){text('statusText',f.crash?'Returning to flight':f.returning?'Returning to the bay':'Paused  ·  Click to resume');}
 $('fade').style.opacity=f.crash?String(sat((f.crash-.12)*3.31)):f.live&&f.elapsed<.42&&!f.assist?String(sat(1.-f.elapsed/.36)):'0';
 $('note').classList.toggle('show',t<noteUntil&&!f.paused&&!f.crash);
 if(f.live){
  updateSound(f);compass();
  const x=Math.cos(f.pitch);pt.set(Math.sin(f.yaw)*x,Math.sin(f.pitch),-Math.cos(f.yaw)*x);pt.multiplyScalar(2222).add(position).project(camera);
  const motion=$('motion');motion.style.transform=`translate(calc(-50% + ${pt.x*innerWidth*.5}px),calc(-50% - ${pt.y*innerHeight*.5}px))`;
  motion.style.visibility=(pt.z>0 && Math.abs(pt.x)<.84 && Math.abs(pt.y)<.72&&f.view===0&&!f.crash)?'visible':'hidden';
  if(ctrl.map)chart();
 }
 if(timer<t){
  timer=t+.08;
  const sped=Math.round(f.airspeed*1.94384), agl=Math.max(0,Math.round(f.near*3.28084));
  text('knots',sped);text('feet',Math.round(f.altitude*3.28084).toLocaleString('en-US'));text('agl',agl.toLocaleString('en-US'));
  text('labelThrottle',f.burn>.1&&f.live?'AFTERBURNER':input.brake?'BRAKE':'THR');text('thr',Math.round(f.thrust*100)+'%');
  $('throttle').style.transform=`scaleX(${f.thrust})`;
  $('air').classList.toggle('boost',f.thrust>.8);
  $('vspeed').style.left=`${50+clamp(f.climb*.5,-48,48)}%`;
 }
}
