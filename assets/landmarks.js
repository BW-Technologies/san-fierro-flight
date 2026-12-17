import * as T from 'three';
import {world,V,env,TAU,material,common,shade,uniform} from './pipeline.js';
import {Parts,randomStream,baseVert,baseFrag,sides,col,solidMaterial,locate} from './model.js';
import {buildings,facades} from './city.js';
const sand=0xd9c9af,stone=0xe4e0d2,roof=0x718084,ochre=0xc7ab84,black=0x292e32,dark=0x394247,rim=0xa3a7a6,crimson=0xb23824,ivory=0xf7f2df,slate=0x687378;
function downtown(){
 const place=(b,x,z,a=0,mat)=>locate(b.mesh(mat),x,z,a);
 const special=material(baseVert+`void main(){build(position,normal,finish);}`,buildings+`
 varying vec4 rgb; varying vec3 P,N,local;
 void main(){
  vec3 n=normalize(N),V=normalize(cameraPosition-P);
  float sh=worldShadow(P,n)*flyingShadow(P)*clouds(P);
  vec3 c=linear(rgb.rgb)*(ambient(n)+solar*sh*sat(dot(n,sun)));
  if(abs(n.y)<.9 && rgb.w>.5){
   if(rgb.w>60.){
    vec3 refl=reflect(-V,n);
    float sky=smoothstep(-.28,.17,refl.y+P.y*.00052);
    vec3 e=skyRadiance(normalize(vec3(refl.x,max(.032,refl.y),refl.z)),5.);
    vec3 g=mix(vec3(.048,.084,.098),e*vec3(.46,.52,.54),sky);
    float u=atan(local.x,local.z)*.159155;
    vec2 coords=vec2(u*13.,-P.y*.0528);
    vec4 tone=texture(windows,vec3(coords,36.));
    float grain=texture(noiseMap,coords*.0215).g-.5;
    c=mix(c,(.17*tone.rgb+g)*(.65+.35*sh),.73);
    c*=.75+.21*tone.a+.18*grain;
    c+=pow(sat(dot(sun,refl)),89.)*solar*.96;
   }else c=elevation(P,V,n,sh,300.-P.y,248.,floor(rgb.w+.5),.48);
  }
  gl_FragColor=vec4(haze(c,P),1.);
 }`,facades);
 {
  // Salesforce Tower: curved, narrowing glass skin with a white louvered crown
  let b=new Parts();
  let profile=t=>29.3-5.2*t*t-4.6*Math.pow(t,9);
  const ring=(h,r)=>Array.from({length:48},(_,i)=>{
   let a=i*TAU/48,dr=r*(1.-.042*Math.cos(4*a));
   return V(Math.cos(a)*dr,h,Math.sin(a)*dr);
  });
  for(let i=0;i<81;i++){
   let a=i/81,k=(i+1)/81,y=2+329*a,Y=2+329*k,R=profile(a),S=profile(k);
   b.tag=i>=69?0:61;
   b.loft(ring(y,R),ring(Y,S),i>=69?0xb4bdc2:0x7e9daf);
   b.tag=0;
   b.loft(ring(Y-(i>67?.49:.24),S+.54),ring(Y+.17,S+.54),i>=68?0xeeeeed:0xc9ced0);
   if(i>=69)b.loft(ring(Y-2.34,S+.58),ring(Y-2.1,S+.58),0xdbe2e5);
  }
  b.cyl(0,331,0,18.7,.6,0x708088,40);b.cyl(0,332,0,9.4,1.4,slate,28);
  place(b,7101,3332,-.79,special);
 }
 {
  // Transamerica Pyramid
  let b=new Parts();
  b.tag=45;b.box(0,11,0,38,20,38,slate);
  b.tag=0;
  b.post(0,0,20,202,50.9,50.9,stone,13,13);
  for(let i=0;i<45;i++){
   let w=50.9-i*37.85/45;
   let y=20+i*4.04;
   b.tag=38;b.post(0,0,y+.74,y+2.75,w-.09,w-.09,dark,w-.47,w-.47);
   b.tag=0;b.post(0,0,y+.28,y+.83,w+.39,w+.39,ivory);
  }
  for(let i=0;i<4;i++){
   let a=i*TAU/4,c=Math.cos(a),s=Math.sin(a);
   let p=(x,y,z)=>V(x*c-z*s,y,x*s+z*c);
   for(let j=-3;j<=3;j++){
    let x=j*8.46;
    b.beam(p(x-3.53,4,26),p(x,20,24.91),1.5,1.64,stone);
    b.beam(p(x+3.53,4,26),p(x,20,24.91),1.5,1.64,stone);
   }
  }
  for(let s of sides){b.post(12.*s,0,134,199.5,5.45,10.35,0xd0c8b8,6.9,10.35);b.box(s*14,163,0,1.77,69.7,8.3,stone);}
  b.post(0,0,200,263.5,13.6,13.6,0xc3c6c6,1.83,1.83);
  for(let j=-4;j<=4;j++)for(let s of sides){
   b.beam(V(1.6*j,200,s*6.86),V(j*.21,263.5,s),.13,.13,ivory);
   b.beam(V(s*6.86,200,1.6*j),V(s,263.5,j*.21),.13,.13,ivory);
  }
  b.box(0,264,0,1.92,.95,1.92,black);
  place(b,6579,2740,.161,special);
 }
 {
  // diagonally braced 181 Fremont
  let b=new Parts();
  b.tag=61;
  b.post(0,0,2,226,34,36,0x477484,27,29);
  b.tag=0;
  for(let i=0;i<4;i++){
   let a=i*TAU/4;
   let p=(s,h)=>{let r=17.2-h*.0151;return V(s*r*Math.cos(a)-(r+1)*Math.sin(a),h,s*r*Math.sin(a)+(r+1)*Math.cos(a));};
   b.beam(p(-1,3),p(-1,223),1.58,1.4,stone);
   for(let j=0;j<5;j++){
    let y=j*44.5+2,k=(j%2)*2-1;
    b.beam(p(k,y),p(-k,y+44.5),1.59,1.48,rim);
    b.beam(p(-1,y),p(1,y),.74,1.1,rim);
   }
   b.beam(p(1,222.5),p(-1,222.5),.88,1.4,stone);
  }
  b.post(0,0,226,236,26,28,slate,24,12,-1,7);
  b.beam(V(-12,222,13),V(-10,251,13),1.74,2.,rim);b.beam(V(12,224,13),V(-10,242,13),1.4,1.1,stone);
  place(b,7231,3344,-.803,special);
 }
 // architectural details on the Financial District skyline
 let b=new Parts();
 const rng=randomStream(900);
 for(let s of sides){
  let x=6783+s*19,z=3038-s*6;
  b.box(x,184,z,11,23,23,sand);b.box(x,197,z,7,4,7,ivory);
  b.cyl(x,211,z,.52,30,stone,8);
  b.box(x-2,224,z,4,.9,.23,0xb84830);
 }
 b.box(6496,244,3084,29,2.26,31,0x4f3a2c);b.cyl(6496,249,3084,.5,9,black);
 for(let i=0;i<72;i++){
  const x=6496+(rng()-.5)*46,z=3084+(rng()-.5)*24;
  b.box(x,244.5,z,1.15+rng()*2,rng()*3,1.2+rng()*2,0x897f77);
 }
 for(let [x,y,z] of [[7070,187,3256],[7165,198,3267],[6990,168,2996],[6681,182,3337],[7075,141,2955],[6799,182,3362],[7202,158,3115],[6496,244,3084],[7055,151,2861],[7518,214,3780],[7159,158,2725],[6913,160,3186]]){
  for(let i=0;i<4;i++)b.cyl(x+(rng()-.5)*15,y+2,z+(rng()-.5)*20,.17+rng()*.13,6+rng()*9,slate,5);
 }
 place(b,0,0);
}
function civic(){
 let b=new Parts();
 // Coit Tower and Telegraph Hill
 let x=6306,z=1936;
 b.cyl(x,94,z,12.3,12,sand,24);b.cyl(x,119,z,7.95,58,stone,32,6.37);
 b.cyl(x,147,z,7.94,1.82,sand,32);
 b.cyl(x,151,z,5.97,5.9,slate,32);
 for(let i=0;i<16;i++){
  let a=i*TAU/16,dx=Math.cos(a),dz=Math.sin(a);
  b.pipe(V(x+dx*7.85,93,z+dz*7.85),V(x+dx*6.14,154,z+dz*6.14),.93,stone,6,.74);
 }
 b.cyl(x,154,z,7.16,1.84,stone,32);b.cyl(x,155,z,6.2,1.03,sand,32);
 // City Hall
 function dome(x,z,h,r,height,c){
  const rr=t=>r*Math.sqrt(1.-t*t*.94);
  for(let i=0;i<10;i++)b.cyl(x,h+height*(i+.5)/10,z,rr(i*.1),height/10,c,32,rr((i+1)*.1));
 }
 x=5143;z=4515;
 b.cyl(x,53,z,20,20,sand,28);b.cyl(x,64,z,16.7,18,0x686356,32);
 for(let i=0;i<24;i++){
  let a=i*TAU/24;
  b.cyl(x+17.6*Math.cos(a),63,z+17.6*Math.sin(a),1,19,stone,8);
 }
 b.cyl(x,72,z,19.92,2.72,stone,36);dome(x,z,73,18.3,21.6,0x66725f);b.cyl(x,98,z,3.45,7,stone);b.cyl(x,103,z,3.84,6,ochre,12,.25);
 // Palace of Fine Arts rotunda and colonnade
 x=2557;z=1907;
 b.cyl(x,3,z,26,3,stone,40);
 for(let i=0;i<8;i++){
  let a=i*TAU/8;
  for(let d of [-.045,.045])b.cyl(x+19*Math.cos(a+d),17,z+19*Math.sin(a+d),2.17,29,ochre,12);
  b.cyl(x+19*Math.cos(a),30,z+19*Math.sin(a),3.93,5,ochre,10);
 }
 b.cyl(x,32,z,22,6,0xb89572,32);b.cyl(x,36,z,22.6,2.2,ochre,32);dome(x,z,37,19,12,0x87472f);
 for(let i=-15;i<=15;i++){
  let a=2.75+i*.09;
  for(let r of [83,92]){
   let p=V(x+r*Math.cos(a),10,z+r*Math.sin(a));
   b.cyl(p.x,11,p.z,1.19,17,ochre,8);
   b.box(p.x,20,p.z,8.8,2.7,8.8,0xbe9c7b);
  }
 }
 // Ferry Building
 x=7382;z=2709;
 b.box(x,35,z,13,41,13,sand); b.box(x,50,z,15.7,3.6,15.7,stone);
 b.box(x,55,z,11.5,7,11.5,dark);
 for(let i=0;i<4;i++){
  let dx=Math.cos(i*TAU/4),dz=Math.sin(i*TAU/4);
  b.post(x+dx*5+dz*5,z+dz*5-dx*5,49.5,59,2,2,ochre);
  b.pipe(V(x+dx*6,44,z+dz*6),V(x+dx*7,44,z+dz*7),3.82,ivory,20,3.82,true);
  b.beam(V(x+dx*7.1,44,z+dz*7.1),V(x+dx*7.1,47,z+dz*7.1),.41,.25,black);
 }
 b.box(x,59,z,15,2.1,15,stone);b.post(x,z,60,72,12.4,12.4,roof,3,3);
 b.cyl(x,72,z,.59,6,stone);
 // Alcatraz water tower and lighthouse
 x=4699;z=-834;
 for(let i=0;i<6;i++){
  let a=TAU*i/6;
  b.pipe(V(x+7*Math.cos(a),17,z+7*Math.sin(a)),V(x+6*Math.cos(a),51,z+6*Math.sin(a)),.49,slate,6);
  b.pipe(V(x+7*Math.cos(a),27,z+7*Math.sin(a)),V(x+6*Math.cos(a+1.05),50,z+6*Math.sin(a+1.05)),.17,slate,4);
 }
 b.cyl(x,55,z,6.83,11,0xc2b3a5,24);b.cyl(x,61.5,z,7.01,2.21,rim,24,.51);
 x=4852;z=-695;b.cyl(x,53,z,2.91,26,ivory,10,1.99);b.cyl(x,65,z,3.1,1.76,stone,16);b.cyl(x,67,z,1.87,3,dark,10);b.cyl(x,69,z,2.6,1.41,black,10,.15);
 b.mesh();
}
function sutro(){
 let b=new Parts();
 const heights=[249,310,332,363,391,422,455,481,490,516,540,552];
 const radius=y=>y<391?23-(y-249)*.08:11.64+(y-391)*.079;
 const c=(j,y)=>V(radius(y)*Math.cos(TAU*j/3),y,radius(y)*Math.sin(TAU*j/3));
 for(let j=0;j<3;j++){
  for(let i=0;i<heights.length-1;i++){
   let h=heights[i],y=heights[i+1],a=c(j,h),d=c(j,y),col=i%2?stone:crimson;
   if(h>=490){d=a.clone();d.y=y;b.pipe(a,d,1.1,col,6,i===10?.36:.85);}
   else b.beam(a,d,3.53,3.53,col);
   if([332,391,422,455,481,490].includes(y)){
    const r=c(j+1,y);
    b.beam(d,r,2.59,2.5,col,V(0,1,0));
    b.beam(d.clone().add(V(0,-4,0)),r.clone().add(V(0,-4,0)),1.34,1.61,col,V(0,1,0));
    if(y<481)b.pipe(a,r,.19,rim,4);
    for(let k=0;k<6;k++)b.beam(d.clone().lerp(r,k/6).add(V(0,-4,0)),d.clone().lerp(r,(k+1)/6),.66,.77,col);
   }
  }
 }
 locate(b.mesh(),2199,7200,.13);
}
function stadiums(){
 const b=new Parts();
 // baseball stands framing the diamond at China Basin
 const stands=0x475953;
 const path=[[7783,4482],[7724,4525],[7681,4569],[7677,4594],[7688,4623],[7710,4644],[7761,4681]];
 let last=[];
 for(let [x,z] of path){
  let dx=x-7780,dz=z-4587,cur=[];
  for(let j=0;j<3;j++){
   let spread=.57+j*.167,h=4+j*10.3;
   let a=V(7780+dx*spread,h,4587+dz*spread),u=V(7780+dx*(spread+.197),h+8.5,4587+dz*(spread+.197));
   cur.push([a,u]);
   if(last.length){let [p,q]=last[j];b.quad(a,p,q,u,stands,V(0,1,0));b.quad(q,p,a,u,stands);b.beam(q,u,2.24,1.25,0xa7987b,V(0,1,0));}
   if(j===2){
    b.post(u.x,u.z,1,h+10,2.47,2.92,slate);
    if(last.length){let q=last[j][1];b.beam(V(q.x,15,q.z),V(u.x,15,u.z),23,3,0x91513a,V(0,1,0));b.beam(q,u,.98,10,sand,V(0,1,0));}
   }
  }
  last=cur;
 }
 b.box(7881,18,4560,7,30,47,0x25372f);
 for(const [x,z] of [[7805,4490],[7695,4571],[7725,4661],[7840,4644]]){b.cyl(x,37,z,.75,46,slate);b.box(x,58,z,3.83,7.1,23,rim);}
 b.cyl(7945,25,5742,82,48,rim,44,86);b.cyl(7945,50,5742,88,10,0xeae8df,44,80);b.cyl(7945,56,5742,77,3.35,0xb3b8b4,44,73.6);
 b.mesh();
}
export function landmarks(){downtown();civic();sutro();stadiums();}
