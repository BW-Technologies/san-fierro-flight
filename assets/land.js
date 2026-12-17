import * as T from 'three';
import {V,env,uniform,scene,world,binary,image,material,common,shade} from './pipeline.js';
export const albedo={};
for(let i of ['lands0','lands1','lands2','lands3','rim','coast'])albedo[i]=uniform(null);
export const photos=`
uniform sampler2D lands0,lands1,lands2,lands3,rim,coast;
vec3 fromAerial(vec2 p){
 vec2 xy=p-vec2(4096.);
 vec2 st=xy/8256.;float border=.5-4096./8256.;
 vec3 a;
 if(p.y<4096.){
   if(p.x<4096.) a=texture(lands0,st+1.-border).rgb;
   else a=texture(lands1,st+vec2(border,1.-border)).rgb;
 }else{
   if(p.x<4096.) a=texture(lands2,st+vec2(1.-border,border)).rgb;
   else a=texture(lands3,st+border).rgb;
 }
 return a;
}
`;
const landFrag=common+shade+photos+`
 uniform sampler2D grass,grassN,bluff,bluffN;
 varying vec3 P,N;
 void main(){
  vec3 n=normalize(N);
  vec2 xz=P.xz-4096.;
  float ring=max2(abs(xz));
  vec3 c=vec3(0.);
  if(ring<8192.) c=fromAerial(P.xz);
  if(ring>7750.)c=mix(c,texture(rim,xz/49152.+.5).rgb,smoothstep(7750.,8180.,ring));
  if(ring>22500.)c=mix(c,texture(coast,xz/81920.+.5).rgb,smoothstep(22500.,24500.,ring));
  float len=distance(cameraPosition,P);
  vec3 snow=texture(noiseMap,P.xz*.0008).rgb;
  vec3 slopeN=n;
  float near=1.-smoothstep(1120.,3900.,len);
  if(near>.0){
   float head=(1.-smoothstep(-.0,250.,P.z))*smoothstep(-380.,-800.+1170.,-P.x);
   float cover=smoothstep(.005,.106,c.g-c.b+.034)+(1.-n.y)*2.;
   float urban=(1.-head)*smoothstep(.967,.999,n.y);
   vec2 st=(P.xz+vec2(P.y*.145,P.y*.281))*.0126;
   vec3 a=texture(grass,st,-.47).rgb;
   vec3 na=texture(grassN,st).rgb;
   vec2 p1=(vec2(P.x*.71+P.z*.68,-P.y+P.z*.21-P.x*.16))*.015;
   vec2 p2=vec2(P.x+P.z*-.6,P.y*.96+P.x*.372)*.007;
   vec3 r=texture(bluff,p1,-.42).rgb;
   vec3 nr=texture(bluffN,p1).rgb;
   vec3 r2=texture(bluff,p2,-.1).rgb;
   float rock=sat(.84-n.y+snow.g*.29+.45*(a.r-.4));
   rock=smoothstep(.045,.39,rock);
   vec3 g=mix(c,mix(vec3(.31,.294,.203),vec3(.73,.622,.414),snow.r),.19*head);
   vec3 earth=g*(.60+1.246*a.r)+.12*(a-vec3(.38,.31,.16));
   earth*=mix(.94,1.05,snow.g);
   vec3 stone=(r*vec3(1.,1.03,1.21)*.79+(c+vec3(.05,.035,.02))*.21)*(.43+1.13*r2.r);
   float opacity=sat(cover*1.08+head)*(1.-urban*.84);
   vec3 mixed=mix(earth,stone,rock);
   c=mix(c,mixed,near*max(opacity,rock));
   float occ=1.-.55*(1.-smoothstep(.02,.32,nr.z));
   c*=occ;
   vec2 bump=mix(na.rg-vec2(.478,.49),nr.rg-vec2(.497),rock);
   vec3 delta=vec3(bump.x,bump.y*.55,bump.y);
   n=normalize(n+delta*1.45*near*max(opacity,rock));
   vec3 w=texture(noiseMap,(P.xz+P.y*vec2(.3,.65))*.017, -.6).rgb;
   c*=(1.+.44*(w.g-.5)*near*(1.+rock));
  }
  c=linear(max((c-.073)*1.033,vec3(.09)));
  c=hue(c,1.04)*.79;
  c=max(vec3(.01),c);
  float sh=1.;
  if(!reflection){sh=worldShadow(P,slopeN)*flyingShadow(P);}
  c*=ambient(n)+solar*(.15+.85*max(dot(n,sun),0.))*clouds(P)*sh;
  if(len<7200.)c*=mix(contact(P),1.,smoothstep(4800.,7200.,len));
  c=mix(c,vec3(.036,.042,.046),.5*(1.-smoothstep(-1.,.85,P.y)));
  gl_FragColor=vec4(haze(c,P),1.);
 }
`;
export async function land(){
 const geo=binary('topo');
 let detail={};
 let rock=Promise.all(['grass','bluff','grassN','bluffN'].map(async k=>detail[k]=uniform(await image(k+'.jpg',true,4))));
 await Promise.all(Object.keys(albedo).map(async n=>albedo[n].value=await image(n+'.jpg',false,n.startsWith('lands')?6:2)));
 const data=await geo;await rock;
 const mat=material(`varying vec3 P,N;
 void main(){P=position;N=normal;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,landFrag,{...albedo,...detail});
 let offset=0;
 while(offset<data.byteLength){
  const [n,j]=new Uint32Array(data,offset,2);offset+=8;
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(data,offset,n*3),3));offset+=12*n;
  const raw=new T.InterleavedBuffer(new Int8Array(data,offset,n*4),4);
  g.setAttribute('normal',new T.InterleavedBufferAttribute(raw,3,0,true));offset+=4*n;
  g.setIndex(new T.BufferAttribute(new Uint32Array(data,offset,j),1));offset+=4*j;
  let m=new T.Mesh(g,mat);g.computeBoundingSphere();
  let size=g.boundingSphere;
  if(Math.hypot(size.center.x-3000,size.center.z-3000)-size.radius>8500)m.layers.set(1);
  world.add(m);
 }
}
