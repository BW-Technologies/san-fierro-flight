import * as T from 'three';
import {world,V,env,binary,image,common,shade,material,uniform} from './pipeline.js';
import {photos,albedo} from './land.js';
const vertex=`
 attribute vec4 facade;
 varying vec3 P;
 varying vec4 data;
 void main(){
  P=position;
  data=facade;
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
 }
`;
export const buildings=common+shade+`
 uniform highp sampler2DArray windows;
 vec3 glazing(vec3 pos,vec3 v, vec3 n,float seed,float height,float shade){
  vec3 R=reflect(-v,n);
  float a=smoothstep(-.21,.16,R.y+height*.00066);
  float sunSide=.5+.5*dot(R,sun);
  vec3 df=mix(vec3(.057,.071,.09),vec3(.35,.465,.553),a);
  df*=vec3(.81,.86,.95)*(.78+.42*sunSide)*(.67+.79*seed);
  if(!reflection&&max2(abs(pos.xz-4096.))<7850.&&distance(cameraPosition,pos)<3950.){
   // reflected structure silhouettes and the band of lighter sky above them
   float dis=11.;
   for(int j=0;j<13;j++){
    vec3 hit=pos+R*dis+n*3.9;
    float roof=buildingHeight(hit.xz,.04);
    float dy=roof-hit.y;
    if(dy>-.5){
     vec3 a=textureLod(noiseMap,hit.xz*.0061+hit.y*.0013,2.).rgb;
     vec3 city=mix(vec3(.061,.074,.074),vec3(.267,.284,.316),a.r);
     city*=.51+smoothstep(3.,80.,hit.y)*.59;
     city*=.82+a.b*.37;
     df=mix(df,city,smoothstep(-.54,2.3,dy));
     break;
    }
    dis*=1.356;
   }
   if(R.y>.03)df=mix(df,min(skyRadiance(R,5.),vec3(1.27)),smoothstep(.06,.36,R.y)*.38);
  }
  return df*(.59+.41*shade);
 }
 vec3 elevation(vec3 P,vec3 V,vec3 n,float sh,float top,float height,float kind,float seed){
  float X=abs(n.z)>.53?P.x:P.z;
  X*=1.08;
  float high=smoothstep(21.,52.,height);
  float modern=step(27.8,kind);
  float W=mix(3.1,2.4,modern)*(.89+.27*fract(seed*137.));
  float Y=mix(3.,3.76,high);
  vec2 st=vec2(X/W,(top-.4)/Y)*.25;
  vec4 a=texture(windows,vec3(st,kind),-.4);
  vec2 cell=floor(st*4.);
  vec3 details=texture(noiseMap,P.xz*.0043+P.y*.002).rgb;
  float gran=fract(dot(cell,vec2(.63,.357)));
  float fr=pow5(sat(1.-dot(V,n)));
  vec3 base=linear(a.rgb);
  base*=.66+.37*fract(seed*7.)+.19*(details.b-.5);
  float direct=max(0.,dot(n,sun));
  float amb=.61+.39*smoothstep(0.,min(height*.51,48.),P.y-4.);
  amb*=1.-.43*smoothstep(.65,.96,top/height);
  vec3 c=base*(ambient(n)*amb+solar*direct*sh*(1.-a.a*.76));
  if(a.a>.01){
   vec3 g=glazing(P,V,n,seed,P.y,sh);
   float reflectance=mix(.136,.678,modern)*(.55+.57*seed+.32*fr);
   g*=reflectance*(1.0+.334*(gran-.5))*(.86+.2*details.g);
   g*=vec3(1.-.14*seed,1.,.98+.06*fract(seed*24.));
   c+=g*a.a;
   float spec=dot(normalize(sun+V),n);
   c+=solar*sh*a.a*pow(sat(spec),270.)*1.7;
  }
  if(kind>49.){
   c=(.21+.32*seed)*(ambient(n)+solar*direct*sh)*.62;
   c*=.75+.25*step(.25,fract(X+P.y*3.));
  }
  return c;
 }
`;
const fragment=buildings+photos+`
 uniform sampler2D tar;
 varying vec3 P;
 varying vec4 data;
 void main(){
  vec3 N=safeUnit(cross(dFdx(P),dFdy(P)));
  vec3 V=normalize(cameraPosition-P);
  float kind=floor(data.x+.5),seed=floor(data.y+.5)/255.;
  float height=data.z,top=height*(data.w/255.);
  float sh=worldShadow(P,N)*clouds(P)*flyingShadow(P);
  vec3 c;
  if(N.y>.5){
   vec3 satRoof=fromAerial(P.xz);
   if(max2(abs(P.xz-4096.))>8150.)satRoof=texture(rim,(P.xz-4096.)/49152.+.5).rgb;
   vec3 color=mix(vec3(.53,.525,.505),vec3(.855,.84,.824),seed);
   vec3 wear=texture(noiseMap,P.xz*.058).rgb;
   color*=.945+.21*(wear.g-.5);
   float mixin=kind>48.?.17:(1.-smoothstep(19.,70.,height))*.78;
   if(kind>48.)color*=.76;
   color=mix(color,satRoof*.937,mixin);
   vec2 align=(P.z<.975*P.x-3710. ? mat2(.988,.155,-.155,.988) : mat2(.709,-.705,.705,.709))*P.xz;
   float repairs=texture(tar,align/203.+seed,-.54).r/.71;
   color*=mix(1.,repairs,kind>48.?.52:.62+.24*smoothstep(10.,40.,height));
   color*=1.-.18*fract(seed*7.6);
   if(kind==53.)color*=.53;
   color*=.97+.035*(step(.067,fract(P.x*.258))+step(.067,fract(P.z*.258))-1.);
   c=linear(color)*(skyLight+solar*sun.y*sh);
   if(distance(P,cameraPosition)<7200.)c*=contact(P);
  }else c=elevation(P,V,N,sh,top,height,kind,seed);
  gl_FragColor=vec4(haze(c,P),1.);
 }
`;
export const facades={windows:uniform(null)};
export async function city(){
 let [data0,atlas,outer,hvac,tar]=await Promise.all([binary('blocks'),binary('elevations'),binary('shoreline'),binary('roofs'),image('tar.jpg',true,4)]);
 const t=new T.DataArrayTexture(new Uint8Array(atlas),256,256,48);
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.wrapS=T.RepeatWrapping;t.wrapT=T.RepeatWrapping;t.anisotropy=4;t.needsUpdate=true;
 facades.windows.value=t;
 const mat=material(vertex,fragment,{...albedo,...facades,tar:uniform(tar)});
 for(let data of [data0,outer,hvac]){
 let offset=0;
 while(offset<data.byteLength){
  let [n,j,l]=new Uint32Array(data,offset,3);offset+=12;
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(data,offset,3*n),3));offset+=12*n;
  g.setAttribute('facade',new T.BufferAttribute(new Uint8Array(data,offset,n*4),4));offset+=4*n;
  g.setIndex(new T.BufferAttribute(new Uint32Array(data,offset,j),1));offset+=4*j;
  let m=new T.Mesh(g,mat);m.layers.set(l);world.add(m);
 }
 }
}
