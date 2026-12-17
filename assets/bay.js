import * as T from 'three';
import {world,scene,V,TAU,material} from './pipeline.js';
import {Parts,locate,randomStream,baseVert,baseFrag,sides,solidMaterial} from './model.js';
import {hangers} from './gate.js';
const steel=0x818988,silver=0xb3b3af,shadow=0x555b60,lime=0xdcd9cf,paving=0x8d8b88,warm=0xbcb5aa,zinc=0x8e9090;
const bayX=8772,bayZ=2385,bayRot=-.703;
const approach=part=>part<0?.015:.047;
export function bayLevel(z){
 let a=Math.abs(z);
 if(a<=1510)return 78.6-.000003*z*z;
 return 71.76-approach(z)*(a-1510);
}
function westSpan(){
 const b=new Parts();let ropes=[];
 // central concrete anchorage
 b.post(0,0,-3,67,49,54,warm,35,49);
 for(let s of sides){
  b.box(s*14.5,43,0,7,84,60,silver);
  b.post(0,1607*s,-2,bayLevel(1607*s)-8,33,19,zinc,27,17);
  for(let a of [392,1096]){
   const z=a*s;
   b.box(0,1,z,48,12,32,steel);b.post(0,z,6,11,37,21,warm,36,20);
   for(let x of [-13.1,13.1]){
    b.post(x,z,10,161,4.85,10,steel,3.03,6.72);b.box(x,12,z,6.25,4,13.15,zinc);
    b.box(x,161,z,4.3,2,9,shadow);b.cyl(x,163,z,.5,3,0xbf3022);
    for(let sign of sides){b.post(x,z+4.97*sign,10,160,5.1,.53,silver,3.35,.53,0,-sign*1.69);}
   }
   for(let [h,l] of [[13,39],[39,66],[77,104],[104,131],[131,158]]){
    b.box(0,l,z,28,1.36,4,steel);
    b.beam(V(12,h,z),V(-12,l,z),3.71,1.61,steel,V(0,0,1));
    b.beam(V(-12,h,z),V(12,l,z),3.68,1.7,steel,V(0,0,1));
   }
  }
  function y(z){if(z<392)return 80+79*(.63+.37*z/392)*z/392;if(z>1096){let k=(1510-z)/414;return 73+86*(.57+.43*k)*k;}return 83+76*((z-744)/352)**2;}
  for(let sign of sides){
   const x=sign*12.85;
   for(let j=0;j<100;j++){
    let a=j*15.1,e=a+15.1;
    b.pipe(V(x,y(a),s*a),V(x,y(e),s*e),.9,silver,7);
    if(j>2&&j<99)ropes.push([x,bayLevel(a)-2,s*a,y(a)]);
   }
  }
 }
 // orthotropic deck, stiffening truss and two levels of traffic
 const rng=randomStream(386);
 for(let j=-107;j<134;j++){
  let z=j*15.5,e=z+15.5,y=bayLevel(z),Y=bayLevel(e);
  b.beam(V(0,y-.85,z),V(0,Y-.85,e),25.3,1.7,paving);
  b.beam(V(0,y-10.58,z),V(0,Y-10.58,e),25.3,1.76,shadow);
  for(let s of sides){
   let x=12.6*s;
   b.beam(V(x,y,z),V(x,Y,e),.82,1.84,silver);
   b.beam(V(x,y-9.5,z),V(x,Y-9.5,e),.88,1.48,steel);
   b.box(x,y-5,z,.75,10.86,.78,steel);
   b.beam(V(x,y-10,z),V(x,Y-.5,e),.53,.42,steel);b.beam(V(x,y-.5,z),V(x,Y-10,e),.53,.47,steel);
   if(j%3===0)b.cyl(x,y+3.8,z,.13,8,steel,4);
   if(rng()>.39){let lane=rng()*4|0;b.box((lane-1.5)*4,y+.73,z+(s+1)*3.78,2.05,1.44,4.44,rng()<.66?lime:shadow);}
  }
  if(z>1610&&j%4===0)b.post(0,z,-1,y-10,19,5.5,warm,25,6.09);
 }
 locate(b.mesh(),bayX,bayZ,bayRot);
 scene.add(locate(hangers(ropes,0x878b87,.49),bayX,bayZ,bayRot));
}
function flyway(b,arr,width,num=80,split=0){
 const line=new T.CatmullRomCurve3(arr.map(a=>V(...a)));
 const p=line.getSpacedPoints(num);
 for(let i=0;i<num;i++){
  let a=p[i],d=p[i+1],v=d.clone().sub(a).normalize();
  let across=V(-v.z,0,v.x).normalize();
  for(let s of (split>0?sides:[0])){
   let x=a.clone().addScaledVector(across,split*s),y=d.clone().addScaledVector(across,split*s);
   let u=x.clone().addScaledVector(v,-.74),w=y.clone().addScaledVector(v,.74);let yOff=V(0,-1.7,0);
   b.beam(u.clone().add(yOff),w.clone().add(yOff),width,3.42,paving,across);
   for(let e of sides)b.beam(u.clone().addScaledVector(across,e*width/2),w.clone().addScaledVector(across,e*width/2),.56,2.07,split>0?lime:silver,across);
   if(i%(split>0?4:2)===0){
    b.post(x.x,x.z,-3,x.y-3,5,6,warm,7.2,9);
    b.beam(x.clone().addScaledVector(across,-width*.4).add(V(0,-5,0)),x.clone().addScaledVector(across,width*.4).add(V(0,-5,0)),5.45,3.44,silver,v);
   }
  }
 }
}
function eastSpan(){
 const b=new Parts();
 flyway(b,[[9850,61,1028],[10113,61,695],[10392,61,508],[10544,60,405],[10887,57,204],[11038,55,125],[11310,51,50],[12021,31,-81],[12752,13,-216],[13230,5,-257]],25.5,121,17.5);
 const x=10441,z=482;
 b.cyl(x,3,z,22,9,silver,12);
 for(let s of sides){
  for(let t of sides)b.post(x+s*4,z+t*4,6,160,6,7.33,0xe7e4d7,3.72,4.6,-s*1.45,-t*1.45);
  b.box(x,59,z,37,6,48,lime);
  for(let l of [-180,390]){
   const pt=f=>V(x+l*.839*f+s*f*19.4,154-96*((1.4-.4*f)*f),z-l*.545*f+s*f*30);
   for(let i=0;i<27;i++){
    let p=pt(i/27);
    b.pipe(p,pt((i+1)/27),.83,lime,6);
    if(i>0)b.pipe(p,V(x+l*.839*i/27+s*18,60,z-l*.545*i/27+s*27),.17,lime,4);
   }
  }
 }
 b.mesh();
}
function port(){
 const b=new Parts(),r=randomStream(71);
 // container terminals along the Oakland shoreline
 for(let [x0,z0,x1,z1,count] of [[11925,1390,12755,842,5],[12784,965,13663,998,4],[13816,962,14944,307,4],[13361,1740,14546,1693,7]]){
  let normal=V(z1-z0,0,x0-x1).normalize();if(z0>1600)normal.negate();
  for(let i=0;i<count;i++){
   let t=(.2+i*(1.+.1*r()))/count,x=x0+(x1-x0)*t,z=z0+(z1-z0)*t;
   let p=(u,y,v)=>V(x+normal.x*u-normal.z*v,y,z+normal.z*u+normal.x*v);
   for(let s of sides){
    b.beam(p(0,2,10*s),p(-6,81,8*s),3,3.9,rimColor(i));b.beam(p(-41,2,10*s),p(-18,47,10*s),3,4,silver);
    b.beam(p(-86,49,8*s),p(5,49,8*s),3.1,4.3,silver);
    b.beam(p(-6,82,8*s),p(-78,49,8*s),1.2,1.3,lime);
    let end=p(i%3===0?61:29,i%3===0?49:91,8*s);
    b.beam(p(5,49,8*s),end,3.3,3.95,lime); b.pipe(p(-6,82,8*s),end,.61,silver,4);
    b.beam(p(-6,81,8),p(-6,81,-8),3.8,3,lime);
   }
   for(let j=0;j<33;j++){
    let a=p(-r()*80-65,5,r()*160-60);b.box(a.x,5,a.z,22,6+r()*2,6,r()>.52?0xb4512a:0x578193);
   }
  }
 }
 function rimColor(i){return i%2?0xf5ecdb:0xb4bdbc;}
 b.mesh();
}
export function bay(){westSpan();eastSpan();port();}
