import * as T from 'three';
import {drive,V,scene,plane,sun,rad,env,common,shade,material,uniform,binary,image} from './pipeline.js';
export const throttle=uniform(.65),power=uniform(.48);
const shared={throttle,power};
const vert=`
 attribute vec4 paint;
 attribute vec2 surface;
 varying vec4 colorV;
 varying vec2 matV,st;
 varying vec3 P,N,objectP;
 void main(){
  colorV=paint;matV=surface;st=uv;
  P=(modelMatrix*vec4(position,1.)).xyz;
  N=mat3(modelMatrix)*normal;objectP=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }
`;
const coat=common+shade+`
 uniform sampler2D skin,seams;
 uniform float throttle,power;
 varying vec4 colorV;
 varying vec2 matV,st;
 varying vec3 P,N,objectP;
 float shadow(vec3 n){
   float ndl=max(0.,dot(n,sun));
   float nBias=mix(.14,.045,ndl);
   float zBias=mix(.000045,.000018,ndl);
   vec3 uv=shadowCoord(jetPV,P+nBias*n,zBias);
   float k=0.;
   for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
    k+=texture(jetDepth,uv+vec3(vec2(float(x),float(y))*.00085,0.));
   }
   return (k/9.)*worldShadow(P,n);
 }
 vec3 sampleReflect(vec3 r,float rough){
  vec3 bottom=vec3(.061,.085,.113);
  vec3 sky=skyRadiance(normalize(vec3(r.x,abs(r.y),r.z)),clamp(rough*11.+.65,1.,9.));
  sky=mix(sky,min(vec3(1.5),horizon(r))*.81,rough*.67);
  return mix(bottom,sky,smoothstep(-.08-rough*.49,rough*.49+.021,r.y));
 }
 // Resolve normal perturbations in the true local surface frame, including mirrored panels.
 vec3 relief(vec3 p,vec3 n,vec2 uv,vec2 slope){
  vec3 dx=dFdx(p);vec3 dy=dFdy(p);
  vec3 p1=cross(dy,n),p2=cross(n,dx);
  vec2 a=dFdx(uv),b=dFdy(uv);
  vec3 tangent=p1*a.x+p2*b.x;
  vec3 bitangent=p1*a.y+p2*b.y;
  float inv=inversesqrt(max(1.e-22,max(dot(tangent,tangent),dot(bitangent,bitangent))));
  return normalize(n+inv*(tangent*slope.x+bitangent*slope.y));
 }
 vec3 nozzle(vec2 uv,float noise){
  float r=length(uv);
  float angle=atan(uv.y,uv.x);
  float lip=smoothstep(.55,1.18,r);
  float ignition=smoothstep(.08,.97,throttle)*.51+power*1.4;
  // hot annulus in a dark shroud
  float ring=exp(-sq(r-.52)*9.7);
  float glow=1.-smoothstep(.835,1.24,r);
  float cell=.7+.23*sin(angle*15.)+.07*sin(angle*32.+.19*sin(angle));
  vec3 amber=vec3(1.6,.172,.014);
  vec3 fire=mix(amber,vec3(3.25,1.05,.16),power);
  vec3 inner=vec3(.22,.058,.018)*(.27+throttle+noise*.45);
  fire=inner+glow*(ring*(.11+1.8*ignition)*fire*cell+amber*.66*ignition);
  return fire*max(.27,1.+noise*.35-lip*.63);
 }
 float specD(vec3 n,vec3 e,float r){
  vec3 h=normalize(e+sun);
  float hN=sat(dot(h,n));
  float a2=sq(sq(r));
  float k=sq(r+1.)*.125;
  return a2/(4.*sq(sq(hN)*(a2-1.)+1.))/(k+(1.-k)*sat(dot(e,n)))/(k+(1.-k)*sat(dot(sun,n)));
 }
`;
const fs=coat+`
 void main(){
  float k=floor(matV.x+.5);
  vec3 geo=normalize(N);
  if(!gl_FrontFacing)geo=-geo;
  vec3 eyeRay=cameraPosition-P;
  vec3 E=normalize(eyeRay);
  vec3 c=colorV.rgb;
  float ao=colorV.a;
  float rough=matV.y/255.;
  vec3 n=geo;
  float metallic=.04;
  vec3 map=texture(seams,st,-.37).rgb;
  vec3 livery=texture(skin,st,-.32).rgb;
  vec3 flakes=texture(noiseMap,(objectP.zx+.5*objectP.xy)*.117).rgb-.5;
  vec3 grit=texture(noiseMap,(objectP.xy+.92*objectP.zx)*1.59).rgb-.5;
  vec3 panel=relief(P,geo,st,(map.gb-.502)*.858);
  if(k==1.){
    c=livery*.946;
    c*=.76+.48*smoothstep(.311,.761,c.r);
    n=panel;
    metallic=.34;
    rough=clamp(map.r*.852,.274,.714);
  }
  if(k==2.){metallic=.69;rough+=grit.g*.029;}
  if(k==6.){metallic=.08;rough=.74;}
  if(k==7.){metallic=.61;rough=.6;}
  n=normalize(n+flakes*.011+grit*.018);
  float NoV=sat(dot(n,E));float NoL=sat(dot(n,sun));
  float vh=sat(dot(E,normalize(E+sun)));
  vec3 R=reflect(-E,n);
  vec3 envColor=sampleReflect(R,rough);
  float sunlight=shadow(geo)*clouds(P);
  vec3 base=linear(max(vec3(.025),c*(.96+.084*flakes.g+.067*grit.r)));
  vec3 F0=mix(vec3(.037),base,metallic);
  vec3 fres=F0+(1.-F0)*pow5(1.-vh);
  vec3 indirect=F0+(max(F0,vec3(1.-rough))-F0)*pow5(1.-NoV);
  vec3 specular=solar*NoL*min(vec3(7.),specD(n,E,rough)*fres)*sunlight;
  vec3 diffuse=base*(.995-.52*metallic);
  vec3 color=diffuse*(ambient(n)*(.84+.23*NoV)*ao+solar*NoL*sunlight*(.35+.65*ao));
  color+=specular*ao+envColor*indirect*(1.-rough*.59)*ao*ao;
  color+=base*vec3(.042,.041,.047)*ao;
  if(k==4.){
   vec2 f=vec2((abs(objectP.x)-.71)/.547,(objectP.y+.255)/.53);
   color=nozzle(f,flakes.b+grit.r+.44+.19*sin(time*57.))*(1.-smoothstep(1.02,1.24,length(f)));
  }
  if(k==7. || k==2.){
   float x=abs(objectP.x);
   float q=1.-smoothstep(.7,1.9,abs(x-.7));
   float g=smoothstep(4.72,5.94,objectP.z)*(1.-smoothstep(6.22,7.1,objectP.z));
   color+=vec3(1.,.246,.035)*g*q*(.147+throttle*.32+power*.49)*(k==7.?.24:.035);
   if(k==7.)color+=vec3(1.24,.183,.023)*(.052+.34*throttle+power*.71)*(.62+.77*flakes.b)*
       (1.-smoothstep(.25,.68,abs(x-.71)))*(.77+.23*sin(52.*x))*clamp((6.42-objectP.z)*2.6,0.,1.5);
   if(objectP.z<5.47 && objectP.y>.071)color*=vec3(.67,.71,.82);
  }
  if(k==5.){
   color+=base*(1.45+1.2*max(0.,sin(time*6.28)))+vec3(3.)*pow(sat(sin(time*5.)),32.);
  }
  gl_FragColor=vec4(color,1.);
 }
`;
const glass=coat+`
 void main(){
  vec3 n=normalize(N),E=normalize(cameraPosition-P),R=reflect(-E,n);
  float fr=sat(dot(E,n));
  float h=dot(R,sun);
  float edge=1.-fr;
  vec3 sky=sampleReflect(R,.1);
  float gold=smoothstep(-.356,.73,dot(n,sun));
  vec3 tint=mix(vec3(.034,.033,.029),vec3(.373,.155,.044),edge);
  tint=mix(vec3(.037,.057,.082),tint,gold);
  tint=mix(tint,vec3(.19,.119,.096),pow5(edge));
  vec3 film=mix(vec3(.68,.739,.83),vec3(1.31,.82,.23),gold)*(.91+.11*sin(fr*12.));
  vec3 c=sky*film*(.185+.675*pow5(edge))+tint*(.18+edge*.26);
  c+=vec3(.98,.633,.246)*pow(sat(h),230.)*.557;
  c+=solar*pow(sat(h),1300.)*7.;
  c+=vec3(.224,.125,.018)*gold*pow(fr,2.)*.208;
  gl_FragColor=vec4(c,.432+.524*pow(edge,1.7));
 }
`;
const motions={};
export async function aircraft(){
 const [b,j,map,detail]=await Promise.all([binary('air'),fetch('./assets/air.json').then(r=>r.json()),image('titanium.jpg',false,8),image('seams.jpg',false,4)]);
 const n=j.vertices;
 const mesh=material(vert,fs,{...shared,skin:uniform(map),seams:uniform(detail)},{side:T.DoubleSide});
 const canopy=material(vert,glass,shared,{transparent:true,depthWrite:false});
 let i=40*n;
 for(let block of j.parts){
  let g=new T.BufferGeometry();let k=block.first,m=block.size;
  let paint=new T.InterleavedBuffer(new Uint8Array(b,n*32+8*k,m*8),8);
  g.setAttribute('paint',new T.InterleavedBufferAttribute(paint,4,0,true));
  g.setAttribute('surface',new T.InterleavedBufferAttribute(paint,2,4,false));
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(b,k*12,m*3),3));
  g.setAttribute('normal',new T.BufferAttribute(new Float32Array(b,n*12+k*12,m*3),3));
  g.setAttribute('uv',new T.BufferAttribute(new Float32Array(b,n*24+k*8,m*2),2));
  let idx=new Uint32Array(b,i,block.iSize);i+=4*block.iSize;
  for(let a=0;a<idx.length;a++)idx[a]-=k;
  g.setIndex(new T.BufferAttribute(idx,1));
  const isGlass=block.name==='canopy';
  let offset=V(...block.pivot);offset.z-=10.52;
  let p=new T.Mesh(g,isGlass?canopy:mesh);
  let pivot=new T.Group();pivot.position.copy(offset);p.position.copy(offset).negate();
  pivot.add(p);pivot.name=block.name;p.layers.set(1);p.renderOrder=isGlass?15:-3;
  plane.add(pivot); motions[block.name]={pivot,axis:V(...block.axis)};
 }
}
function pose(k,d){let b=motions[k];b.pivot.quaternion.setFromAxisAngle(b.axis,d*rad);}
export function articulate(roll,pitch,yaw,t,boost){
 throttle.value=t;power.value=boost;drive.set(t,boost,pitch);
 for(let s of [-1,1]){
  const side=s===1?'R':'L';
  pose('flap'+side,4*(1.-t)+13.*(1.-t)**3+9*s*roll-6*pitch);
  pose('ailer'+side,21*roll*s-3*pitch);
  pose('stabilator'+side,-18*pitch+7*s*roll);
  pose('slat'+side,-Math.max(0,pitch)*9-9*(1.-t));
  pose('rudder'+side,19*yaw-11.7*s*(1.-t)**2);
  pose('jawLo'+side,10*pitch+3.8*boost);
  pose('jawHi'+side,10*pitch-3.8*boost);
 }
}
