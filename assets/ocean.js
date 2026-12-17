import * as T from 'three';
import {env,V,scene,common,shade,seaReflection,binary,material,uniform,image} from './pipeline.js';
const shared=`
uniform sampler2D chop,swell,shore,outerShore;
vec2 swellUV(vec2 p){return p/412.+vec2(-.019,.0015)*time;}
vec2 chopUV(vec2 p){return p/69.+vec2(-.042,-.018)*time;}
`;
const seaVert=common+shared+`
 varying vec3 P;
 void main(){
  // concentric radial grid around the viewer
  vec2 st=position.xz;
  vec2 xz=eye.xz+st;
  float s=length(st);
  float y=.0;
  if(s<4000.){
    y=(textureLod(swell,swellUV(xz),.0).r-.5)*2.6+(textureLod(chop,chopUV(xz),.0).r-.5)*.83;
    y*=1.-smoothstep(1200.,4000.,s);
    vec2 st0=(xz-4096.)/16384.;
    if(max2(abs(st0))<.5){float v=textureLod(shore,st0+.5,0.).r; y=mix(-.72,y,smoothstep(.001,.108,v));}
  }
  P=vec3(xz.x,y,xz.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }
`;
const seaFrag=common+shade+shared+`
 varying vec3 P;
 uniform sampler2D mirror;
 void main(){
  vec3 V=normalize(eye-P);
  float len=distance(eye,P);
  vec2 p=P.xz;
  vec2 d=(p-4096.);
  float inland=(max2(abs(d))<8120.?texture(shore,d/16384.+.5).r:texture(outerShore,d/81920.+.5).r);
  float dist=sq(inland*43.22);
  vec3 a=texture(swell,swellUV(p),-.45).rgb-.5;
  vec3 b=texture(chop,chopUV(p)+a.gb*.023,-.35).rgb-.5;
  vec3 c=texture(swell,p/18.+b.gb*.019-time*.094,-.3).rgb-.5;
  vec3 e=texture(chop,p/4.3+a.gb*.22-time*vec2(.096,.195),-.45).rgb-.5;
  vec3 ripples=texture(noiseMap,p*.000265+time*.00017).rgb;
  vec3 noise=texture(noiseMap,p*.00186-time*.00056).rgb;
  float wind=sat(ripples.r+.52*(noise.r-.5));
  float ocean=1.-smoothstep(-2000.,1450.,p.x);
  float bay=smoothstep(0.,1.,p.x*.00045+.23);
  vec3 lines=texture(noiseMap,(p*vec2(.71,1.75)+p.y*vec2(.14,.089))*.00112+a.gb*.014-time*.00068).rgb;
  float current=lines.r*.76+lines.b*.25;
  float scale=.702+wind*.515+.12*(1.-bay);
  vec2 slope=a.gb*.314+(b.gb*.337+c.gb*.32+e.gb*.29)*scale;
  vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
  vec3 R=reflect(-V,n);
  float NoV=sat(dot(V,n));
  float NoL=sat(dot(n,sun));
  float rough=mix(.069,.18,smoothstep(250.,6200.,len));
  float fr=.025+.69*pow5(1.-min(1.,max(NoV,.77*V.y)+.116*scale));
  vec3 sky=skyRadiance(vec3(R.x,abs(R.y),R.z),clamp(4.+3.*wind,4.,7.));
  vec2 st=gl_FragCoord.xy/viewport;
  st=(st-.5)*vec2(.924,-.924)+.5;
  vec3 ncam=mat3(viewMatrix)*vec3(n.x,0.,n.z);
  float shift=smoothstep(0.,210.,dist+15.)*.72+.28;
  vec2 refuv=st+vec2(ncam.x,ncam.z+ncam.y*.5)*vec2(.098,.61)*shift;
  refuv.y=min(refuv.y,.998);
  vec3 ref=texture(mirror,refuv).rgb;
  float edge=max2(abs(refuv-.5));
  sky=mix(sky,ref,(.78-.42*NoV)*(1.-smoothstep(.43,.5,edge)));
  float foam=0.;
  float shade=worldShadow(P,vec3(0.,1.,0.))*flyingShadow(P);
  float light=shade*clouds(P);
  float surf=1.-smoothstep(8.,235.,dist);
  float turb=sat(.33+ripples.r*.49+noise.g*.19+(noise.r-.5)*.28+.263*(current-.12));
  vec3 body=mix(vec3(.004,.045,.073),vec3(.036,.126,.142),turb*turb);
  body=mix(body,vec3(.032,.104,.104),.34*bay+ripples.r*.18);
  body=mix(body,vec3(.064,.156,.15),surf*turb*(.42+.37*ocean));
  body*=.88+(.24*noise.g+.12*noise.b)+a.r*.19+b.r*.23;
  body*=.22+light*(NoL*.66+.244);
  vec3 color=mix(body,sky*.616,fr);
  color*=1.09-.23*current;
  vec3 H=normalize(V+sun);
  float alpha2=sq(rough*.56);
  float h=sat(dot(n,H));
  float normD=alpha2/(3.14159*sq((alpha2-1.)*h*h+1.));
  float fg=.021+.978*pow5(1.-sat(dot(V,H)));
  float spec=normD*fg*.24/max(NoV,.125);
  color+=solar*min(23.,spec*light);
  // Foam accumulates on the crests of breaking swell, and across the shallows
  foam=smoothstep(.361,.573,c.r+b.r*.6+a.r*.156+e.r*.79)*(.21+wind*.49)*scale;
  foam*=smoothstep(.185,.81,ripples.g+noise.r*.52-.19)*(.52+noise.b);
  foam+=smoothstep(.42,.585,b.r+a.r*.28+c.r*.42)*(noise.b*noise.b)*.25;
  float spray=smoothstep(.32,.538,b.r+c.r*.46+e.r*.69);
  foam+=spray*smoothstep(.4,.86,wind*.87+.43*lines.g)*lines.b*.26;
  if(dist<155.){
   float z=dist+noise.r*36.+a.r*12.;
   float line=sin(z*.44+time*1.24);
   float wash=noise.b*.53+noise.g*.4+ripples.b*.17+a.r*.5+b.r*.56+c.r*.56;
   float beach=(1.-smoothstep(-2600.,-1025.,p.x));
   float near=(1.-smoothstep(2.,23.+beach*78.,dist));
   foam+=near*(.06+.75*smoothstep(.46,.96,wash+.19*line-dist*.002))+.28*(1.-smoothstep(0.,7.,dist));
  }
  color=mix(color,vec3(.8,.87,.9)*(.28+.68*light),sat(foam*mix(1.,.65,bay)));
  gl_FragColor=vec4(haze(color,P),1.);
 }
`;
function radial(){
 const n=384,m=220,g=new T.BufferGeometry();let pos=[],idx=[];
 for(let i=0;i<=m;i++){
  let r=i<=90?i*3:i<=150?270+(i-90)*9:810*Math.exp((i-150)*.069);
  for(let j=0;j<n;j++){
   let a=j*2*Math.PI/n;
   pos.push(Math.cos(a)*r,0,Math.sin(a)*r);
   if(i>0){let k=i*n+j,l=i*n+(j+1)%n;idx.push(k-n,l,k,l,k-n,l-n);}
  }
 }
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);return g;
}
export async function ocean(){
 const maps={mirror:uniform(seaReflection)};
 await Promise.all(['swell','chop','shore','outerShore'].map(async (n,i)=>{
  if(i<2)maps[n]=uniform(await image(n+'.png',true,4));
  else{
   const pixels=new Uint8Array(await binary(n+'d'));
   let t=new T.DataTexture(pixels,4096,4096,T.RedFormat);
   t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;
   maps[n]=uniform(t);
  }
 }));
 const sea=new T.Mesh(radial(),material(seaVert,seaFrag,maps));
 sea.frustumCulled=false;sea.layers.set(1);sea.renderOrder=10;scene.add(sea);
}
