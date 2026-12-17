import * as T from 'three';
import {scene,world,env,V,TAU,rad,common,shade,material,uniform} from './pipeline.js';
import {Parts,locate,pick,randomStream,sides,col,baseVert,baseFrag} from './model.js';
// Longitudinal bridge stations are in metres, positive towards Fort Point.
export const gX=-106,gZ=55,gRot=.0917,span=640;
export function deck(z){
 let a=Math.abs(z);
 if(a<=640)return 76.95-5.5*(z/640)**2;
 if(z<0 && a>1010)return 65.09+.0302*(a-1010);
 return 71.45-(a-640)*.0172;
}
export function cable(z){
 let s=Math.abs(z);
 if(s<=640)return 83.8+142.45*(s/640)**2;
 s=(s-640)/342.;return 226.25-158*s-54*s*(1-s);
}
// weathered coatings on the girders, zinc fastenings and roadway
const orange=0xbd3921,rust=0xae2f1a,oxide=0x8f2a1a,lip=0xd3492b,light=0xdd5335,concrete=0xb5a38a,smoke=0x775f4d;
function metalwork(){return material(baseVert+`
 void main(){
  vec3 p=position;
  if(abs(finish.w*255.-4.)<.1){
   float dist=distance((modelMatrix*vec4(position,1.)).xyz,cameraPosition);
   p+=normal*min(1.8,.00038*dist);
  }
  build(p,normal,finish);
 }`,baseFrag+`
 void main(){
  vec3 n=normalize(N);
  vec3 albedo=rgb.rgb;
  float type=floor(rgb.w+.5),gloss=.48,ao=1.;
  float len=length(cameraPosition-P);
  float shade=worldShadow(P,n)*flyingShadow(P);
  vec3 q=local;
  vec2 s=q.xz+vec2(.704,1.)*q.y;
  float stains=(texture(noiseMap,s*.004).g-.5)*.18;
  stains+=(texture(noiseMap,s*.157).g-.5)*.193;
  if(type==1.){
   // fluted columns, sheet seams
   float flutes=sin(6.283*(q.z*.88+q.x*.49));
   float plates=abs(fract(q.y*.392)-.5);
   float battens=.8+.2*smoothstep(0.,.03,plates);
   albedo*=mix(1.,battens+.05*flutes,1.-smoothstep(200.,1100.,len));
   gloss=.67;
  }else if(type==2.){
   // Walkways and six lanes of US 101
   float x=abs(q.x);
   float stripe=abs(fract((x-.14)/3.104)-.5);
   float dash=1.-step(.3,fract(q.z*.112));
   if(x>9.76){albedo=vec3(.63,.59,.57);gloss=.08;}
   else{
    albedo=vec3(.405,.398,.394)*(.946-.09*cos(stripe*22.));
    albedo+=.23*step(.478,stripe)*dash;
    if(x<.47 && x>.32)albedo=vec3(.88,.65,.20);
    if(x>9.35 && x<9.57)albedo=vec3(.87);
    albedo*=.96+.04*smoothstep(.0,.018,fract(q.z*.185));
   }
   gloss=.174;
  }else if(type==3.){
   ao=.57;
  }else if(type==4.){ao=1.;gloss=.33;}
  else if(type==5.){stains*=1.9;gloss=.087;ao=smoothstep(-1.,3.,q.y)*.52+.48;}
  if(type==6.){gl_FragColor=vec4(haze(vec3(1.7,.14,.05),P),1.);return;}
  albedo*=1.+stains; if(type!=2. && type!=5.)albedo=hue(albedo,.927)*vec3(.783,.92,1.016);
  vec3 c=lightObject(n,linear(albedo),shade,gloss,ao);
  // warm red paint bounced into the recesses
  c+=vec3(.011,.002,.001)*sat((albedo.r-albedo.b)*3.)*ao;
  gl_FragColor=vec4(haze(c,P),1.);
 }
`);}
function buildTower(b,sign){
 const z=sign*span;
 b.tag=5;
 // fender and cutwater
 if(sign===1){
  const ring=(rx,rz,h)=>Array.from({length:60},(_,i)=>V(rx*Math.cos(i*TAU/60),h,z+rz*Math.sin(i*TAU/60)));
  b.loft(ring(52.5,26,-4),ring(52,26,3.42),0x95856e);
  b.loft(ring(49,23,3.425),ring(49,23,3.53),0x695749);
  for(let i=0;i<60;i++){
   let a=i*TAU/60;
   b.beam(V(52*Math.cos(a),3.65,z+26*Math.sin(a)),V(52*Math.cos(a+TAU/60),3.65,z+26*Math.sin(a+TAU/60)),.84,.89,0xb1a188,V(0,1,0));
   if(i%5===0)b.cyl(50*Math.cos(a),4.12,z+24*Math.sin(a),.16,1.4,0xd7c29e,5);
  }
 }
 b.post(0,z,-3,12.6,43,23,0x958675,40,19);
 for(const s of sides){
  const x=s*13.75;
  for(let j=-2;j<=2;j++)b.post(j*5,z,-1.4,12.83,1.15,23.6,0xac967e,1.07,20.7);
  b.post(x,z,-1,13.2,14.3,24,concrete,13,21);
  b.post(x,z,12.8,22,11.65,20,oxide,11.3,18.8);
  b.box(x,21.8,z,11.75,.55,19.2,rust);
  b.tag=1;
  // successively narrower plate sections and long vertical ribs
  let sections=[[14,9.65,18],[21,8.95,17.8],[67,7,14.6],[110,6.45,12.4],[151,5.8,10.4],[187,5.3,9.25],[224.6,4.55,7.4]];
  for(let i=0;i<sections.length-1;i++){
   let [lo,w,l]=sections[i],[hi,W,L]=sections[i+1];
   b.post(x,z,lo,hi,w,l,orange,W,L);
   for(let r of sides){
    let ox=x+r*w*.483,dx=r*(W-w)*.483;
    b.post(ox,z,lo,hi,.59,l*.36,lip,.57,L*.36,dx);
    for(let p of sides){
     b.post(ox,z+p*l*.413,lo,hi,.46,l*.103,lip,.36,L*.103,dx,p*(L-l)*.413);
     b.post(x+r*w*.367,z+p*l*.5,lo,hi,.62,.37,lip,.59,.33,r*(W-w)*.367,p*(L-l)*.5);
     b.post(x+r*w*.13,z+p*l*.5,lo,hi,.28,.26,lip,.24,.24,r*(W-w)*.13,p*(L-l)*.5);
    }
   }
   b.box(x,hi-.18,z,W+.8,.52,L+.85,light);
   if(i>0)b.box(x,hi-.53,z,W+.5,.18,L+.72,oxide);
  }
  b.tag=0;
  b.box(x,224.68,z,4.99,.36,7.88,0x794533);
  b.box(x,225.29,z,2.67,1.12,6.2,orange);
  b.pipe(V(x,225.2,z-2.),V(x,225.2,z+2.),1.62,rust,16,1.62,true);
  b.box(x,227.2,z,1.6,2.6,2.36,rust);
  b.cyl(x,228.68,z,.46,.74,lip);
  b.tag=6;b.cyl(x,229.4,z,.38,.68,0xff542a);
  b.tag=0;
  b.cyl(x+.96,228.6,z,.065,3.5,rust,5);
  for(const y of [137.,178.,207.]){
   b.box(x+s*3.27,y,z,1.22,.16,6.3,rust);
   b.box(x+s*3.79,y+1,z,.088,.073,6.3,orange);
   for(let k=-3;k<=3;k++)b.box(x+s*3.79,y+.48,z+k,.09,.97,.084,rust);
  }
 }
 // lower double X at each pier
 for(let y of [22,42,62]){
  b.box(0,y,z,27,2.54,6.35,rust);
  if(y>45)continue;
  b.beam(V(-11,y,z),V(11,y+20,z),5.65,2.93,rust,V(0,0,1));
  b.beam(V(11,y,z),V(-11,y+20,z),5.67,2.93,rust,V(0,0,1));
  b.box(0,y+10,z,5,3.45,5.84,oxide);
 }
 b.tag=1;
 for(let [y,h,w] of [[112,13.6,7.45],[153.2,11.4,6.76],[189.4,10.1,5.72],[218.6,8.24,5.21]]){
  b.box(0,y,z,26,h,w,oxide);
  for(let s of sides){
   b.box(0,y+s*h*.422,z,24,.159*h,w+.81,orange);
   b.box(0,y+s*h*.478,z,24,.041*h,w+1.05,lip);
   // art deco brackets
   b.post(s*10.12,z,y-h/2-4,y-h/2+.1,1.05,w-.6,orange,1.65,w-.2);
   b.post(s*9.92,z,y-h/2-2.09,y-h/2,2.15,w-.28,orange,2.44,w-.04);
   b.post(s*8.52,z,y-h/2-1.1,y-h/2,1.47,w-.06,rust,3.33,w-.06);
  }
  for(let j=-5;j<=5;j++)b.box(j*1.97,y,z,.87,h*.696,w+.66,orange);
 }
 b.tag=0;
 b.cyl(0,223.5,z,.41,2.4,orange);b.pipe(V(0,224.6,z-1.05),V(0,224.6,z+1.05),1.24,oxide,12,1.24,true);
}
// A filtered band for the pairs of suspended steel ropes. Keep their projected coverage as they recede.
export function hangers(drops,color,width=.26){
 let p=[],i=[],u=[];
 for(const [x,y,z,h] of drops){
  const idx=p.length/3;
  p.push(x,y,z,x,y,z,x,h,z,x,h,z);u.push(-1,0,1,0,1,1,-1,1);i.push(idx,idx+1,idx+2,idx,idx+2,idx+3);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(i);
 const mat=material(`uniform float width;uniform vec2 viewport;varying vec2 k; varying vec3 P;
 void main(){
 P=(modelMatrix*vec4(position,1.)).xyz;
 float s=width*viewport.y*.5*projectionMatrix[1][1]/max(1.,length(P-cameraPosition));
 float w=max(s+1.,1.3);
 k=vec2(uv.x*w,s);
 gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 gl_Position.x+=uv.x*w*gl_Position.w/viewport.x;
 }`,common+`
 uniform vec3 dye; varying vec3 P;varying vec2 k;
 void main(){
 float a=min(1.,k.y)*sat(.5+(.5*max(1.,k.y)-.5*abs(k.x)));
 vec3 c=mix(dye*.7,dye,step(.0,k.x));
 gl_FragColor=vec4(haze(c,P),a);
 }`,{dye:uniform(new T.Color(color)),width:uniform(width)},{side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true});
 let m=new T.Mesh(g,mat);m.renderOrder=5;return m;
}
function wires(b){
 let drops=[];
 for(const s of sides){
  let x=s*13.75;
  for(let [a,e,N] of [[-982,-640,23],[-640,640,84],[640,982,23]]){
   for(let i=0;i<N*2;i++){
    let z=a+i*(e-a)/N/2,n=z+(e-a)/N/2,y=cable(z),Y=cable(n);
    b.tag=4;
    b.pipe(V(x,y,z),V(x,Y,n),.66,orange,10);
    b.tag=0;
    if(i%2===0 && i>0){
     if(y-deck(z)>1)drops.push([x,deck(z)-1,z,y-.22]);
     let d=V(0,Y-y,n-z).normalize();
     b.pipe(V(x,y,z).addScaledVector(d,-.34),V(x,y,z).addScaledVector(d,.34),.82,rust,9);
     b.cyl(x,y+.81,z,.063,1.6,rust,4);
    }
   }
  }
 }
 return hangers(drops,0xa72d18,.353);
}
function deckwork(b){
 for(let j=-87;j<102;j++){
  let z=j*640/42,w=(j+1)*640/42;let y=deck(z),Y=deck(w),at=(z+w)/2,h=(y+Y)/2;
  b.tag=3;
  // deck and bracing
  b.beam(V(0,y-.68,z),V(0,Y-.68,w),27.16,1.34,oxide);
  b.tag=2;
  b.quad(V(-13.46,y,z),V(-13.46,Y,w),V(13.46,Y,w),V(13.46,y,z),0x777777);
  b.tag=0;
  b.beam(V(0,y+.215,z),V(0,Y+.215,w),.24,.44,0xc9b788);
  for(let s of sides){
   const x=s*13.67;
   b.beam(V(x,y-1.25,z),V(x,Y-1.25,w),.86,1.13,orange);
   b.beam(V(x,y-8.43,z),V(x,Y-8.43,w),.87,.93,orange);
   b.beam(V(x,y-8.31,z),V(x,h-1.33,at),.42,.47,lip);
   b.beam(V(x,Y-8.31,w),V(x,h-1.33,at),.42,.47,orange);
   b.post(x,z,y-8.63,y,.48,.51,orange);
   b.box(x,y-7.96,z,.65,1.,1.37,rust);
   b.tag=3;
   b.beam(V(0,h-8.35,at),V(x,y-8.35,z),.28,.31,rust);
   b.beam(V(0,h-8.35,at),V(x,Y-8.35,w),.28,.31,oxide);
   b.tag=0;
   // curb rails
   b.beam(V(x,y+.57,z),V(x,Y+.57,w),.28,1.61,rust);
   b.beam(V(x,y+1.4,z),V(x,Y+1.4,w),.38,.18,lip);
   b.beam(V(s*9.74,y+.426,z),V(s*9.74,Y+.426,w),.28,.86,orange);
   for(let i=0;i<4;i++){
    b.post(x+.141*s,z+i*(w-z)*.25,y-.94,y+1.38,.132,.146,lip);
   }
   if(j%2===0 && Math.abs(j)!==42){
    b.cyl(s*10.1,y+3.5,z,.147,7.0,rust,6);
    b.beam(V(s*10.1,y+6.6,z),V(s*8.45,y+7.56,z),.164,.157,orange);
    b.box(s*7.98,y+7.54,z,1.37,.33,.53,oxide);
    b.box(s*7.98,y+7.35,z,1.26,.11,.48,0xf3ca7a);
   }
  }
  b.tag=3;
  b.box(0,y-8.51,z,27.22,.48,.5,rust);
  b.box(0,y-1.65,z,27.58,.83,.55,oxide);
  for(let p of sides)b.beam(V(0,y-2.,z),V(13.59*p,y-8.4,z),.295,.28,oxide);
  b.tag=0;
 }
}
function outworks(b){
 b.tag=5;
 for(let sign of sides){
  let z=sign*987;let y=deck(z);
  b.post(0,z,-5,y-8,36,21,concrete,32,18);
  for(let s of sides){
   b.post(14.8*s,z,-5,y+4,6.4,25,0xbba484,4.95,22);
   b.box(16.7*s,y*.53,z,1.37,y+2.5,18,0xc5b599);
   b.box(14*s,y+2.17,z,5.5,4,21,0xc6b795);
   b.post(13.72*s,z-5.9*sign,y+3,y+5,4.6,5,concrete,4,5);
  }
  b.post(0,z+132*sign,3,deck(z+132*sign)-3.8,32,18,concrete,30,12);
  for(let s of sides)b.post(s*15.45,z+132*sign,2,deck(z+132*sign)+1,5,17,concrete,4,13);
 }
 b.tag=0;
 // the Fort Point arch
 for(const s of sides){
  let x=12.55*s,lo=988;
  for(let i=0;i<16;i++){
   let z=lo+8.14*i, y=52.-Math.pow(i-8,2)*.27,Y=52.-Math.pow(i-7,2)*.27;
   for(let n of [0,-4.9])b.beam(V(x,y+n,z),V(x,Y+n,z+8.14),.94,1.06,orange);
   b.post(x,z,y-4.9,deck(z)-8,.67,.75,rust);
   b.beam(V(x,y-4.82,z),V(x,Y,z+8.14),.48,.48,orange);
   b.beam(V(x,y,z),V(x,deck(z+8)-8,z+8.14),.46,.44,rust);
  }
 }
 for(const z of [-1280,-1220,-1160,-1097,1172,1232,1292,1352,1412,1472]){
  let y=deck(z)-7.51;
  for(let s of sides){
   b.post(s*12.5,z,9,y,1.48,9,oxide);
   b.beam(V(-12.4,14,z+s*4),V(12.4,42,z+s*4),.68,.69,rust);
   b.beam(V(12.4,14,z+s*4),V(-12.4,42,z+s*4),.68,.69,rust);
   for(let st of sides)b.post(s*12.5,z+st*4,9,y,2.24,2,orange);
  }
  b.box(0,y,z,28,1,11,rust);
 }
}
// Traffic on the six-lane span. Each car is a single instance of a multi-finish shell.
function motorists(){
 let b=new Parts();
 b.tag=3;b.box(0,.046,0,2.06,.031,4.71,0x494341);
 b.tag=0;b.box(0,.355,0,1.81,.48,4.22,0x161a21);
 b.tag=1;b.post(0,0,.32,.9,1.87,4.49,0xeeeeee,1.8,4.38);
 b.tag=2;b.post(0,.067,.9,1.49,1.78,3.21,0x273136,1.49,1.68,0.,.23);
 b.tag=1;b.box(0,1.51,.3,1.53,.08,1.72,0xffffff);
 b.tag=0;
 for(let s of sides){
  b.box(s*.71,.724,2.215,.391,.22,.12,0xe01609);b.box(s*.71,.7,-2.23,.38,.2,.094,0xffedbb);
  for(let z of [-1.34,1.35])b.box(s*.82,.32,z,.256,.61,.615,0x191b1e);
 }
 const n=285,base=b.geo(),g=new T.InstancedBufferGeometry();g.setIndex(base.index);
 for(let k in base.attributes)g.setAttribute(k,base.attributes[k]);
 let p=[],colors=[],r=randomStream();
 let paints=[0xffffff,0xf5f3f4,0xf5f3ef,0xffffff,0x7891a3,0x5e6d79,0x263845,0x2c2723,0xd3c8b6,0x475363,0x263d69,0x17151a,0x787a85,0xaab2b5,0xda3a16,0xd9a753,0xca1c13,0x3c3936];
 for(let i=0;i<n;i++){
  let s=i%2?1:-1;
  let lane=Math.floor(i*3/n);
  p.push((1.73+lane*3.16)*s,((i%95)/95+r()*.014)*2830, (25.-lane*2.+(s>0?1:0))*s,r()>.82?1.35:.92+r()*.1);
  colors.push(...col(pick(paints,r)));
 }
 g.setAttribute('travel',new T.InstancedBufferAttribute(new Float32Array(p),4));
 g.setAttribute('paint',new T.InstancedBufferAttribute(new Uint8Array(colors),3,true));g.instanceCount=n;
 const car=material(baseVert+`
 attribute vec4 travel;attribute vec3 paint; uniform float time;
 void main(){
  vec3 axis=vec3(-sign(travel.z),1.,-sign(travel.z));
  vec3 p=axis*position*vec3(1.,travel.w,travel.w);
  p.x+=travel.x;p.z+=mod(travel.y+time*travel.z,2830.)-1318.;
  float a=abs(p.z);
  float h=76.95-5.5*(p.z/640.)*(p.z/640.);
  if(a>640.)h=71.45-(a-640.)*.0172;
  if(p.z< -1010.)h=65.09+.0302*(a-1010.);
  p.y+=h;
  vec4 c=finish;
  if(abs(c.w*255.-1.)<.2)c.rgb*=paint;
  if(p.z>1094.){
   float q=min(.504,(p.z-1094.)/313.);
   float f=p.z-1094.-q*313.;
   p.xz=vec2(cos(q)*p.x+(1.-cos(q))*313.+f*sin(q),1094.+sin(q)*(313.-p.x)+f*cos(q));
  }
  build(p,axis*normal,c);
 }`,baseFrag+`void main(){
 vec3 n=normalize(N);
 vec3 c=lightObject(n,linear(rgb.rgb),worldShadow(P,n),1.37,1.);
 if(rgb.w>2.5)c=vec3(.025,.021,.015);
 gl_FragColor=vec4(haze(c,P),1.);
 }`);
 let m=new T.Mesh(g,car);m.frustumCulled=false;return m;
}
export function goldenGate(){
 const group=locate(new T.Group(),gX,gZ,gRot);world.add(group);
 let b=new Parts();
 buildTower(b,-1);buildTower(b,1);deckwork(b);outworks(b);
 const dynamics=locate(new T.Group(),gX,gZ,gRot);
 scene.add(dynamics);dynamics.add(wires(b));dynamics.add(motorists());
 for(let i=0;i<b.p.length;i+=3){
  let z=b.p[i+2];if(z<=1094)continue;
  let t=Math.min(.504,(z-1094)/313),f=z-1094-313*t;
  let cos=Math.cos(t),sin=Math.sin(t),x=b.p[i];
  b.p[i]=cos*x+(1-cos)*313+f*sin;b.p[i+2]=1094+(313-x)*sin+f*cos;
  let nx=b.n[i],nz=b.n[i+2];b.n[i]=nx*cos+nz*sin;b.n[i+2]=-nx*sin+nz*cos;
 }
 b.mesh(metalwork(),group);
}
