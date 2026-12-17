import * as T from 'three';
import {V,world,scene,TAU,rad,material,uniform,common,shade} from './pipeline.js';
import {Parts,col,locate,randomStream,sides,pick} from './model.js';
const white=0xeeeae3,off=0xe1ded4,steel=0x6c777d,red=0xb54526,glass=0x324451,ivory=0xfffefa,black=0x2a292b,blue=0x175377;
const random=randomStream(212);
function hull(b,w,l,h,c){
 let top=[],rim=[],base=[];
 for(let s of sides){
  let stations=[[0,-.50],[.29,-.413],[.457,-.267],[.5,-.08],[.5,.39],[.432,.50]];
  if(s===1)stations=stations.reverse();
  for(let [x,z] of stations){
   if(!x&&s===1)continue;
   let y=h*(1.+Math.max(0.,-z-.25));
   top.push(V(x*s*w,y,z*l));
   rim.push(V(.95*x*s*w,h*.31,z*l));
   base.push(V(.776*x*s*w,-2.1,z*l*.94));
  }
 }
 rim.reverse();top.reverse();base.reverse();b.loft(rim,top,c);b.loft(base,rim,0x5a3634);
}
function sail(){
 let b=new Parts();hull(b,3.82,14,1.1,off);
 b.post(0,1,1.,1.85,2.93,4.54,white,2,3.5);b.box(0,1.6,1,2.77,.251,4.09,glass);
 b.cyl(0,11,-.82,.135,21,steel,6);
 let cw=[white,ivory,0xc6d0df];
 // curved mainsail and foresail
 for(let s of sides){
  let last;
  for(let i=0;i<=10;i++){
   let u=i*.1;
   let x=.96*Math.sin(u*2.35)-.22*u;
   let a=V(x,2.45+u*.16,-.84+u*5.57*s),h=V(.0,s>0?21.24:19.63,-.82-.09*u);
   if(last){
    let paint=col(cw[s>0?1:0],.99-.07*u);
    b.quad(a,h,last[1],last[0],paint);b.quad(last[0],last[1],h,a,paint);
    b.beam(a,last[0],.14,.19,0xf8f4e8);
   }
   last=[a,h];
  }
 }
 b.pipe(V(.0,21.24,-.82),V(0,1,6.5),.027,white,4);
 b.cyl(0,2.5,5.56,.035,3,steel,5);b.box(.2,3.83,5.56,.5,.49,.1,red);
 return b;
}
function ferry(){
 let b=new Parts();hull(b,11.4,42,3.8,0x172e43);
 b.box(0,3.68,1.5,11.79,.76,37.1,white);
 for(let j=0;j<2;j++){
  let w=10.83-j*.52,l=33.-j*8.68,z=-.45-j*1.95,h=4.27+2.86*j;
  b.box(0,h+1.,z,w,2.3,l,ivory);b.box(0,h+1.48,z,w+.11,.974,l+.18,glass);b.box(0,h+2.54,z,w+.54,.47,l+2,white);
  for(let s of sides)for(let i=-l/2;i<l/2;i+=2.11)b.box(s*w*.505,h+1,z+i,.22,2.05,.15,off);
 }
 b.post(0,-7.7,9.72,12.2,7.3,5.2,white,9,6.44);
 b.box(0,11.37,-7.7,8.91,1.09,6.39,glass);
 b.cyl(0,13.1,-5,.18,7.1,steel);b.box(0,14,-5,5,.21,.34,off);
 for(let s of sides){
  b.cyl(s*2.66,10.25,6.73,1.15,4.5,red,8);b.cyl(s*2.66,12.56,6.73,1.17,1.1,black,8);
  b.box(s*4.37,9.85,4,.66,.34,6.83,ivory);
 }
 return b;
}
function cargo(){
 let b=new Parts();hull(b,32,218,12,blue);
 b.box(0,12.35,4,29,2.12,186,red);
 for(let i=0;i<6;i++)for(let j=0;j<8;j++){
  let x=(j-3.5)*3.39,z=-72+i*22.,n=Math.floor(2+random()*4);
  for(let y=0;y<n;y++)b.box(x,14.74+y*2.7,z,3.23,2.61,20.7,pick([0xa04429,0x315577,0x7b3422,0xc8bdae,0xad6430,0x4b8078,0x4d636a],random));
 }
 b.box(0,23,68,22,22,17,white);b.box(0,35,64,33,4,9,white);
 for(let j=-10;j<=10;j++)b.box(j*1.42,35.5,64,1.1,1.8,9.14,glass);
 b.cyl(0,39,68,.47,19,off,6);b.cyl(0,21,89,4.12,19,0xd24e22,12);b.cyl(0,31.5,89,4.12,3.18,black);
 b.box(0,26.,-88,1.2,29,1.,white);b.box(0,39.,-88,9,1.2,1.,white);
 return b;
}
function cruiser(){let b=new Parts();hull(b,5.7,21,2.14,white);b.post(0,0,2.,3.79,5.254,13.3,glass,4.,7.,0,2);b.box(0,4.122,2,4.61,.77,9,white);b.cyl(0,4.8,3,.11,3.8,white);b.box(0,5.,1.,3.22,1.,4.15,white);return b;}
const flotilla=[];
const wakemat=material(`
 varying vec3 P; varying vec2 shape;
 void main(){
  P=(modelMatrix*vec4(position,1.)).xyz;
  shape=uv;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }
`,common+shade+`
 varying vec3 P;varying vec2 shape;
 void main(){
  vec2 w=shape-vec2(.5,0.);float x=abs(w.x)*2.;float y=w.y;
  vec3 n=texture(noiseMap,P.xz*.016+time*.004,-.45).rgb;
  vec3 a=texture(noiseMap,P.xz*.00127-time*.00091).rgb;
  float fluff=.33*n.g+.58*n.b+.38*a.g;
  float dx=x-(.072+.752*y)-.021*sin(y*43.+n.r*2.13);
  float f=1.-smoothstep(.07,.991,y);
  float crest=1.-smoothstep(.0,.043+.051*y,abs(dx));
  float froth=smoothstep(.0,.051,y)*pow(f,1.04);
  float wake=.74*exp(-sq(x/(.127+.21*y))*2.)*(.65+.35*sin(x*48.+y*6.));
  float right=1.-smoothstep(-.033,.054,dx);
  float opacity=sat(crest+wake+.35*right+.34*(fluff-.526))*froth;
  opacity*=smoothstep(.06,.87,fluff+n.g*.105)*(1.-smoothstep(.774,.99,x));
  float sunlight=clouds(P)*worldShadow(P,vec3(0.,1.,0.));
  vec3 c=mix(vec3(.123,.34,.42),vec3(.96,.98,.91),smoothstep(.25,.9,opacity+crest*.21));
  gl_FragColor=vec4(haze(c*(.29+.76*sunlight),P),opacity);
 }
`,{},{depthWrite:false,transparent:true,side:T.DoubleSide,forceSinglePass:true});
const specs=[[14,4,62],[42,11,381],[21,6,255],[218,32,510]];
export function boats(){
 let meshes=[sail(),ferry(),cruiser(),cargo()].map(b=>b.mesh(undefined,null));
 const place=(type,x,z,course,speed,scale=1,range=2600)=>{
  let root=new T.Group();let boat=meshes[type].clone();root.add(boat);
  if(speed>.1){let [l,w,wakeLength]=specs[type];
   let wakePlane=new T.PlaneGeometry(w+(.44*wakeLength),wakeLength);
   wakePlane.rotateX(Math.PI*.5);let m=new T.Mesh(wakePlane,wakemat);
   m.layers.set(1);m.renderOrder=4;m.position.set(0,.63,wakeLength*.5-l*.48);root.add(m);
  }
  root.scale.setScalar(scale);scene.add(root);
  flotilla.push({root,boat,x,z,course:course*rad,speed,range,type,random:random()});
 };
 // ferry service to Sausalito and tour boats
 place(1,1907,82,283,11,1.,2350);
 place(2,-355,447,263,13.1,.91,2420);
 place(2,536,-275,249,6.9,.79,1320);
 place(2,3954,-105,96,9.3,.9,4250);
 place(1,4201,437,295,11.4,1.14,2240);
 place(1,5431,-850,175,11.5,.97,1470);
 place(1,7374,901,205,10.4,1.02,2410);
 place(1,8940,3720,157,11.2,1.,4430);
 place(1,1454,-1984,310,8.,.86,2670);
 place(2,2150,-2348,32,6.8,1.12,2450);
 place(3,3376,-1210,106,5.04,1.,1600);
 place(3,9558,5200,45,.0);place(3,10401,6877,152,.0,1.3);place(3,8802,7386,14,0,.95);
 place(3,11564,2833,51,0,1.14);place(3,6759,-3358,344,1.83,.95,2300);
 place(3,-5605,-175,82,6.28,1.05,4800);
 for(let [x,z,f] of [[-510,210,.86],[-845,52,1.05],[-800,780,.78],[-400,840,1.18],[650,501,.93],[518,40,1.19],[942,-239,.9],[1241,712,.92],[2224,850,1.28],[2992,298,1.31],[1402,-1706,1.4],[110,-1488,1.21]]){
  place(0,x,z,78+random()*114,1.66+random()*2.12,f,370);
 }
 for(let j=0;j<45;j++){
  let x=random()*6400+1102,z=random()*2780-2190;
  if(z>700 && x>3910 || Math.abs(x-4800)<600 && z<0)continue;
  place(0,x,z,random()*295,1.91,.71+random()*.63,510);
 }
 for(let j=0;j<22;j++)place(0,8520+random()*722,2368+random()*5404,random()*310,2.4,.72+random()*.75,512);
}
export function moveShips(t){
 for(let o of flotilla){
  let d=(t*o.speed+o.range*.55)%o.range-o.range*.55;
  o.root.position.set(o.x+d*Math.sin(o.course),0,o.z-d*Math.cos(o.course));o.root.rotation.y=-o.course;
  o.boat.position.y=.12*Math.sin(o.random*77+t*1.4);
  o.boat.rotation.z=(o.type===0?.139:.015)*Math.sin(t*.72+o.random*97);
 }
}
