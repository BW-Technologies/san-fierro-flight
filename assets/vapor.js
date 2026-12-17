import * as T from 'three';
import {V,scene,plane,camera,material,common,env} from './pipeline.js';
import {flight as f,sat} from './flight.js';
// The tip vortices retain the position, load and time of each previous sample.
const emit=[V(-5.882,-.29,4.014),V(5.882,-.29,4.014)];
const N=168;
let ribbons=[],last=-1,previousLoad=0,warp;
function ribbon(i){
 let points=new Float32Array(N*6),factors=new Float32Array(N*8);
 let curve=new T.BufferGeometry();
 let pos=new T.BufferAttribute(points,3).setUsage(T.DynamicDrawUsage),fade=new T.BufferAttribute(factors,4).setUsage(T.DynamicDrawUsage);
 curve.setAttribute('position',pos);curve.setAttribute('condition',fade);
 let ids=[];
 for(let j=0;j<N*2-2;j+=2)ids.push(j,j+1,j+2,j+1,j+2,j+3);
 curve.setIndex(ids);
 const smoke=material(`attribute vec4 condition;
 varying vec4 info; varying vec3 P;
 void main(){
  P=position;info=condition;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }`,common+`
 varying vec4 info;varying vec3 P;
 void main(){
  vec2 st=vec2(info.z*.8,info.x*.029);
  vec3 w=texture(noiseMap,st).rgb;
  float dist=info.x+(w.g-.5)*.42;
  float core=exp(-sq(dist)*21.);
  float a=(core*.51+exp(-sq(dist)*4.)*.43)*info.y*(.72+.52*w.g);
  gl_FragColor=vec4(haze(vec3(.96,1.01,1.03),P),a);
 }`,{},{transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true});
 let strip=new T.Mesh(curve,smoke);strip.frustumCulled=false;strip.renderOrder=8;strip.layers.set(1);scene.add(strip);
 return {strip,curve,positions:pos,factors:fade,history:[],source:emit[i]};
}
const temp=V(),ray=V(),edge=V(),head=V();
function extend(sheet,t,amount,reset){
 let {strip,curve,positions,factors,source,history}=sheet;
 if(reset)history.length=0;
 if(t!==last||reset){
  head.copy(source).applyQuaternion(plane.quaternion).add(plane.position);
  if(history.length>0 && t-history[0].t<.0044){
   if(history.length>1 && t-history[1].t<.008)history.shift();
  }
  if(history.length>N-1)history.pop();
  history.unshift({p:head.clone(),t,amount});
  while(history.length>0 && t-history[history.length-1].t>1.1)history.pop();
 }
 strip.visible=plane.visible&&history.length>1&&history.some(a=>a.amount>.001);
 if(!strip.visible)return;
 const n=history.length;
 curve.setDrawRange(0,(n-1)*6);
 for(let j=0;j<n;j++){
  const a=history[j],age=t-a.t;
  temp.subVectors(history[Math.max(0,j-1)].p,history[Math.min(n-1,j+1)].p).normalize();
  ray.subVectors(camera.position,a.p);
  edge.crossVectors(temp,ray).normalize();
  let dis=.084+.467*age+age*age*.8;
  let alpha=a.amount*sat(1-age*.97)**3*sat(age*69)*.79;
  for(let k=0;k<2;k++){
   let off=(2*k-1)*dis;
   positions.setXYZ(j*2+k,a.p.x+edge.x*off+age*.74,a.p.y+edge.y*off-.82*age,a.p.z+edge.z*off);
   factors.setXYZW(j*2+k,k*2-1,alpha,a.t,0);
  }
 }
 positions.needsUpdate=factors.needsUpdate=true;
}
export function condensation(){
 if(!ribbons.length)ribbons=[ribbon(0),ribbon(1)];
 const t=f.simTime;
 const reset=f.warp!==warp;warp=f.warp;
 const transient=Math.min(1,Math.abs(f.rollRate)*.33+Math.abs(f.spin)*.61);
 const stress=sat((f.g-2.61)*.243);
 const humidity=1.-sat((f.altitude-400)/1900);
 if(reset)previousLoad=0;
 previousLoad+=(stress*(.72+humidity*.28)-previousLoad)*(1.-Math.exp(-6.*Math.max(0.,t-last)));
 const amount=sat(previousLoad+.41*transient+.09*sat((f.airspeed-241)/50));
 env.loadG.value=plane.visible?previousLoad:0;
 for(let r of ribbons)extend(r,t,amount,reset);
 last=t;
}
