let plantShadow=null;
import {mistPass,ambientPass,resolvePass,temporalPass,shutter} from "./optics.js";
import * as T from 'three';
export const V=(...a)=>new T.Vector3(...a), PI=Math.PI, TAU=PI*2, rad=PI/180;
export const canvas=document.getElementById('view');
export const renderer=new T.WebGLRenderer({canvas,alpha:false,stencil:false,antialias:false,reversedDepthBuffer:true,powerPreference:'high-performance'});
renderer.autoClear=false;
renderer.info.autoReset=false;
// Keep high-frequency coverage and the precision of the near field on small GPUs,
// reducing the distant scenery footprint and the size of the off-screen passes.
const compact=renderer.capabilities.maxTextureSize<8192 || matchMedia('(pointer:coarse)').matches || (navigator.deviceMemory||8)<4;
export const scene=new T.Scene(),sun=V();
export const world=new T.Group(); scene.add(world);
export const plane=new T.Group(); scene.add(plane);
const reversed=renderer.capabilities.reversedDepthBuffer;
function setCamera(c){c._reversedDepth=reversed;c.updateProjectionMatrix();return c;}
export const camera=setCamera(new T.PerspectiveCamera(45,1,.65,80000)), mirror=setCamera(new T.PerspectiveCamera(45,1,2,80000));
export const uniform=value=>({value});
const tex=uniform, mat=()=>uniform(new T.Matrix4());
const azimuth=222*rad,elevation=30*rad;
sun.set(Math.sin(azimuth)*Math.cos(elevation),Math.sin(elevation),-Math.cos(azimuth)*Math.cos(elevation));
export const env={
 time:uniform(0),profile:tex(null),loadG:uniform(0), skyMap:tex(null), noiseMap:tex(null), sun:uniform(sun),
 eye:uniform(V()), viewport:uniform(new T.Vector2()), reflection:uniform(false),
 sunPV:mat(), jetPV:mat(),ggPV:mat(),ggDepth:tex(null),sunDepth:tex(null),jetDepth:tex(null),
 skyOffset:uniform(azimuth),
};
export function material(v,f,inputs={},args={}){
 return new T.ShaderMaterial({uniforms:{...env,...inputs}, vertexShader:v, fragmentShader:f,...args});
}
let loaded=0;
export function progress(q){
 const bar=document.querySelector('#line i');
 if(!bar)return;
 bar.style.transform=`scaleX(${q})`;
 document.getElementById('percent').textContent=String(Math.round(q*100)).padStart(2,'0')+'%';
}
async function bytes(name){
 let r=await fetch('./assets/'+name);if(!r.ok)throw Error(name);
 loaded+=+r.headers.get('Content-Length');progress(Math.min(.76,.035+loaded/215000000));return r;
}
export async function binary(name,zip=true){let r=await bytes(name+'.bin');return (zip?new Response(r.body.pipeThrough(new DecompressionStream('gzip'))):r).arrayBuffer()}
export async function image(name,repeat=false,aniso=1){
 const r=await bytes(name);
 const opts={premultiplyAlpha:'none',colorSpaceConversion:'none'};
 if(compact){
  let max=name.startsWith('lands')?3072:name==='rim.jpg'||name==='coast.jpg'?2048:name==='sky.jpg'?4096:name==='titanium.jpg'||name==='seams.jpg'?2560:null;
  if(max)Object.assign(opts,{resizeWidth:max,resizeHeight:name==='sky.jpg'?max/4:max,resizeQuality:'high'});
 }
 const im=await createImageBitmap(await r.blob(),opts);
 let t=new T.Texture(im);t.flipY=false;
 if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping;
 t.anisotropy=aniso;t.needsUpdate=true;
 return t;
}
export const common=`
uniform highp sampler2D skyMap, noiseMap;
uniform vec3 sun,eye;
uniform vec2 viewport;
uniform float time,skyOffset;
uniform bool reflection;
float sat(float f){return clamp(f,0.,1.);}
vec3 sat(vec3 v){return clamp(v,vec3(0.),vec3(1.));}
float sq(float f){return f*f;}
float pow5(float f){return sq(sq(f))*f;}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 hue(vec3 c,float a){return mix(vec3(lum(c)),c,a);}
float max2(vec2 a){return max(a.x,a.y);}
float min2(vec2 a){return min(a.x,a.y);}
vec3 linear(vec3 c){return c*c;}
vec3 safeUnit(vec3 v){return v*inversesqrt(max(.0000001,dot(v,v)));}
const vec3 solar=vec3(1.63,1.39,1.12);
const vec3 skyLight=vec3(.251,.337,.46);
const vec3 groundLight=vec3(.082,.107,.137);
vec3 ambient(vec3 n){return mix(groundLight,skyLight,n.y*.5+.5);}
vec3 horizon(vec3 d){float k=sat(dot(d,sun)*.69+.47);return mix(vec3(.559,.731,.926),vec3(1.22,1.18,1.13),k*k*k);}
vec3 skyRadiance(vec3 d,float blur){
 float s=dot(d,sun);
 // Compress the cloud deck toward the sea horizon
 float u=atan(d.x,-d.z)-skyOffset;
 float h=asin(clamp(d.y,-1.,1.));
 float v=h+sin(min(3.14159,h*2.))*.359;
 vec2 coords=vec2(.5+u*.159154943,clamp(1.-v*.63661977,.001,.999));
 vec3 a=textureLod(skyMap,coords,blur).rgb;
 vec3 c=(exp2(a*7.56676)-1.)*.044;
 c.rg+=c.br*vec2(-.047,.179);c.b*=.99;
 c=mix(c,vec3(1.13,1.03,.925)*max(.05,lum(c)),smoothstep(.57,1.4,c.r)*.72);
 c=mix(horizon(d),c,smoothstep(-.012,.103,d.y)*.97);
 float angle2=max(0.,2.-2.*s);
 c+=vec3(1.,.895,.77)*(.00125/(.00025+angle2)+6.*exp(-angle2*1200.)+32.*(1.-smoothstep(.000022,.00005,angle2)));
 return c;
}
// Daylight and aerial perspective in metres. Integrate air density along each view ray.
vec3 haze(vec3 color,vec3 p){
 vec3 delta=p-cameraPosition;
 float L=max(.001,length(delta));vec3 d=delta/L;
 float v=max(.0,cameraPosition.y);
 float air=exp(-.00042*(p.y+v));
 float density=.000011+.000061*air;
 float tau=max(0.,L-76.)*density;
 float ds=sat(dot(d,sun));
 float attenuation=exp(-tau);
 float farAir=smoothstep(9300.,38000.,L);
 vec3 hazeColor=mix(vec3(.224,.352,.495),horizon(d),.14+.86*farAir);
 hazeColor+=vec3(.39,.335,.264)*ds*ds*(1.-farAir);
 vec3 c=mix(hazeColor,color,attenuation);
 return mix(c,horizon(d),smoothstep(28000.,40300.,L));
}
uniform sampler2D profile;
float buildingHeight(vec2 xy,float lod){
 vec2 t=xy/16384.+.2501221;
 return sq(textureLod(profile,t,lod).r*18.889);
}
float contact(vec3 p){
 if(max2(abs(p.xz-4096.))>8140.)return 1.;
 vec2 d=vec2(8.,0.);
 float near=0.;
 for(int i=0;i<6;i++){
  near+=smoothstep(.0,13.,buildingHeight(p.xz+d,.6)-p.y);
  d=mat2(.5,.866,-.866,.50)*d;
 }
 return 1.-near*.084;
}
float clouds(vec3 p){
 vec2 coord=p.xz-p.y*sun.xz/sun.y;
 vec3 w=texture(noiseMap,coord*.000025+vec2(-time*.000155,.615)).rgb;
 return mix(1.,.54,smoothstep(.615,.859,w.r+.085*(w.g-.5)));
}
`;
export const shade=`
uniform mat4 sunPV,jetPV,ggPV;
uniform highp sampler2DShadow sunDepth,jetDepth,ggDepth;
vec3 shadowCoord(mat4 pv,vec3 p,float bias){
 vec3 v=(pv*vec4(p,1.)).xyz;v.xy=v.xy*.5+.5;
 #ifdef USE_REVERSED_DEPTH_BUFFER
 v.z+=bias;
 #else
 v.z=v.z*.5+.5-bias;
 #endif
 return v;
}
float shadowBounds(vec3 v){return max2(abs(v.xy-.5));}
float worldShadow(vec3 p,vec3 n){
 vec3 h=shadowCoord(ggPV,p+n*.49,.000102);
 if(shadowBounds(h)<.493 && abs(h.z-.5)<.495)return texture(ggDepth,h);
 vec3 v=shadowCoord(sunPV,p+n*1.62,.000064);
 float k=smoothstep(.46,.495,shadowBounds(v));
 if(k>=1.)return 1.;
 return mix(texture(sunDepth,v),1.,k);
}
float flyingShadow(vec3 p){
 vec3 v=shadowCoord(jetPV,p,.00005);
 if(shadowBounds(v)>.496)return 1.;
 float r=clamp(distance(eye,p)*.000056,.002,.1);
 if(r>.082)return 1.;
 float ao=0.;
 vec2 d=vec2(1.,.2)*r;
 for(int i=0;i<7;i++){
  ao+=texture(jetDepth,vec3(v.xy+d*(.35+.085*float(i)),v.z));
  d=mat2(-.737,.676,-.676,-.737)*d;
 }
 return mix(ao/7.,1.,smoothstep(.04,.082,r));
}
`;
const depthMat=new T.ShaderMaterial({vertexShader:`void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`void main(){gl_FragColor=vec4(1.);}`,colorWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:2,polygonOffsetUnits:2});
function shadow(w,h,width,height,far,sm,pv){
 let cam=setCamera(new T.OrthographicCamera(-width/2,width/2,height/2,-height/2,1,far));
 cam.layers.enableAll();
 if(compact&&w>4096){w/=2;h/=2;}
 let depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);
 depthTexture.compareFunction=reversed?T.GreaterEqualCompare:T.LessEqualCompare;
 depthTexture.magFilter=T.LinearFilter;depthTexture.minFilter=T.LinearFilter;
 let rt=new T.WebGLRenderTarget(w,h,{format:T.RedFormat,depthTexture});
 sm.value=depthTexture;
 return (root,o,offset)=>{
  cam.position.copy(o).addScaledVector(sun,offset);cam.lookAt(o);cam.updateMatrixWorld(true);
  renderer.setRenderTarget(rt);renderer.clear(false,true,false);
  scene.overrideMaterial=depthMat;
  const hide=[];
  scene.children.forEach(c=>{if(c!==root && c.visible){c.visible=false;hide.push(c)}});
  renderer.render(scene,cam);
  for(const c of hide)c.visible=true;
  scene.overrideMaterial=null;pv.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
  if(root===world && plantShadow)plantShadow(renderer,cam);
  renderer.setRenderTarget(null);
 };
}
const bakeShadow=shadow(8192,6144,17400,9300,25500,env.sunDepth,env.sunPV);
const detailShadow=shadow(3072,3072,2420,1500,3400,env.ggDepth,env.ggPV);
const updateShadow=shadow(1536,1536,26,26,3072,env.jetDepth,env.jetPV);
export function bake(plant){plantShadow=plant;detailShadow(world,V(-106,80,55),1700);bakeShadow(world,V(3800,100,4180),12500);}

// Full frame passes
const card=new T.PlaneGeometry(2,2);
const fullscreen=`varying vec2 q;void main(){gl_Position=vec4(position.xy,0.,1.);q=uv;}`;
export async function loadSky(){
 [env.skyMap.value,env.noiseMap.value]=await Promise.all([image('sky.jpg'),image('noise.png',true)]);
 env.skyMap.value.wrapS=T.RepeatWrapping;
 const fog=await binary('marine');
 let bytes=new Uint8Array(fog),width=512;
 if(renderer.getContext().getParameter(renderer.getContext().MAX_3D_TEXTURE_SIZE)<512){
  width=256;let small=new Uint8Array(width*width*48*2);
  for(let j=0;j<256*48;j++)for(let i=0;i<256;i++){
   let v=(1024*j+2*i)*2,q=2*(256*j+i);small[q]=bytes[v];small[q+1]=bytes[v+1];
  }
  bytes=small;
 }
 let volume=new T.Data3DTexture(bytes,width,width,48);volume.format=T.RGFormat;
 volume.minFilter=T.LinearFilter;volume.magFilter=T.LinearFilter;volume.needsUpdate=true;field.value=volume;
 const sky=new T.Mesh(card,material(`varying vec3 ray;
 void main(){
 vec4 dir=vec4((position.xy+projectionMatrix[2].xy)/vec2(projectionMatrix[0][0],projectionMatrix[1][1]),-1.,0.);
 ray=(dir*viewMatrix).xyz;
 #ifdef USE_REVERSED_DEPTH_BUFFER
 gl_Position=vec4(position.xy,0.,1.);
 #else
 gl_Position=vec4(position.xy,1.,1.);
 #endif
 }`,common+`varying vec3 ray;void main(){gl_FragColor=vec4(skyRadiance(normalize(ray),0.),1.);}`,{},{depthWrite:false}));
 sky.renderOrder=80;sky.frustumCulled=false;scene.add(sky);
}
const mirrorTarget=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:true});
export const seaReflection=mirrorTarget.texture;
const hdrTarget=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:compact?2:4,depthTexture:new T.DepthTexture(1,1,T.FloatType)});
const postCam=setCamera(new T.OrthographicCamera(-1,1,1,-1,0,1));
function pass(code,uniforms){
 let m=material(fullscreen,`varying vec2 q; uniform vec2 viewport;uniform float time;${code}`,uniforms,{depthTest:false,depthWrite:false});
 let p=new T.Mesh(card,m);p.frustumCulled=false;
 return rt=>{renderer.setRenderTarget(rt);renderer.render(p,postCam);};
}
const ambientTarget=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,format:T.RGFormat,depthBuffer:false});
const resolveTarget=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
export const drive=V(.65,.67,0);
const camShip=new T.Matrix4();
const postState={lens:uniform(camera.projectionMatrix),bufferZ:uniform(hdrTarget.depthTexture),camShip:uniform(camShip),drive:uniform(drive),raw:uniform(hdrTarget.texture),occlusion:uniform(ambientTarget.texture)};
const field=uniform(null);
const mistTarget=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
const mist=pass(mistPass,{...postState,field,pose:uniform(camera.matrixWorld)});
postState.mistColor=uniform(mistTarget.texture);
const ambient=pass(ambientPass,postState);
const resolve=pass(resolvePass,postState);
const historyBuffers=[0,1].map(()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false}));
const previousMatrix=new T.Matrix4(),prevSubject=new T.Matrix4(),previousView=new T.Matrix4(),previousLocal=new T.Matrix4();
const last=uniform(null),image0=uniform(null),exposure=uniform(.0),history=uniform(0);
const filterState={...postState,pose:uniform(camera.matrixWorld),current:uniform(resolveTarget.texture),previousView:uniform(previousView),previousLocal:uniform(previousLocal),exposure,last,history};
const temporal=pass(temporalPass,filterState);
let j=0,warp,first=true,lastTime;
const offsets=[[.0625,-.1667],[-.1875,.1667],[.3125,-.388],[-.3125,-.056],[.1875,.278],[-.0625,-.277],[.4375,.055],[-.4375,.389]];
const glow=[];let previous=resolveTarget;
for(let i=0;i<5;i++){
 const t=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
 const blur=pass(`uniform sampler2D im;
 void main(){
 vec3 v=vec3(0.);vec2 pixel=1./vec2(textureSize(im,0));
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
 vec3 c=texture(im,q+vec2(i,j)*pixel*1.24).rgb;
 ${i===0?`c*=smoothstep(.53,1.3,dot(c,vec3(.26,.56,.18)));`:''}
 v+=min(c,vec3(9.))*float((2-abs(i))*(2-abs(j)));
 }
 gl_FragColor=vec4(v/16.,1.);
 }`,{im:uniform(previous.texture)});
 glow.push({t,blur});previous=t;
}
const tone=pass(shutter+`
 uniform sampler2D image0,b1,b2,b3,b4,b5;
 float rand(vec2 p){return fract(52.982*fract(.06711056*p.x+.00583715*p.y));}
 vec3 mapFilmic(vec3 x){
 x=max(vec3(.0),x-.004);
 vec3 a=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);
 return pow(max(vec3(0.),mix(a,1.-exp(-x*1.31),.33)),vec3(.454545));
 }
 void main(){
 vec2 r=q*2.-1.; vec2 st=q;
 vec3 source=filmPixel(st,image0);
 vec3 flare=texture(b1,q).rgb*.24+texture(b2,q).rgb*.19+texture(b3,q).rgb*.2+texture(b4,q).rgb*.19+texture(b5,q).rgb*.18;
 source+=flare*.226;
 source=lensEffects(source,q);
 float v=dot(r,r)*.5;
 source*=.941*(1.-v*.177-v*v*.143);
 vec3 color=mapFilmic(source);
 color=(color-.33)*1.087+.33+vec3(.02,.026,.038)-color*vec3(.023,.03,.039);
 float l=dot(color,vec3(.299,.587,.114));
 color=mix(vec3(l),color,1.117);
 float grain=rand(gl_FragCoord.xy+mod(time*17.,19.));
 gl_FragColor=vec4(color+(grain-.5)*.014,1.);
 }`,{...filterState,image0,...Object.fromEntries(glow.map(({t},i)=>['b'+(i+1),uniform(t.texture)]))});
export function resize(){
 let w=Math.max(1,window.innerWidth),h=Math.max(1,window.innerHeight),scale=Math.min(devicePixelRatio||1,1.6,Math.sqrt((compact?1320000:2900000)/(w*h)));
 camera.aspect=w/h; camera.updateProjectionMatrix();
 w=Math.round(w*scale);h=Math.round(h*scale);renderer.setSize(w,h,false);
 mistTarget.setSize(Math.ceil(w/2),Math.ceil(h/2));for(const t of historyBuffers)t.setSize(w,h);first=true;
 env.viewport.value.set(w,h);hdrTarget.setSize(w,h);ambientTarget.setSize(w,h);resolveTarget.setSize(w,h); mirrorTarget.setSize(Math.ceil(w*.48),Math.ceil(h*.48));
 glow.forEach(({t},i)=>t.setSize(Math.max(w>>(i+1),1),Math.max(h>>(i+1),1)));
}
export function draw(t,warpID=0){
 renderer.info.reset();env.time.value=t;
 env.eye.value.copy(camera.position);
 let jetVisible=plane.visible;plane.visible=true;
 updateShadow(plane,plane.position,27);
 plane.visible=jetVisible;
 camera.updateMatrixWorld(true);
 // mirrored view in the tangent plane at mean sea level
 mirror.copy(camera);mirror.position.y*=-1;mirror.quaternion.x*=-1;mirror.quaternion.z*=-1;
 mirror.near=1.25;mirror.fov*=1.07;mirror.updateProjectionMatrix();
 mirror.layers.set(0);
 env.reflection.value=true;
 renderer.setRenderTarget(mirrorTarget);renderer.clear();renderer.render(scene,mirror);
 env.reflection.value=false;
 camera.layers.enableAll();
 let lens=camera.projectionMatrix.elements;
 let delta=t-lastTime || .0167;lastTime=t;
 let px=env.viewport.value;
 lens[8]=1.62*offsets[j%8][0]/px.x;lens[9]=1.62*offsets[j%8][1]/px.y;
 renderer.setRenderTarget(hdrTarget);renderer.clear();renderer.render(scene,camera);
 camShip.copy(plane.matrixWorld).invert().multiply(camera.matrixWorld);
 mist(mistTarget);ambient(ambientTarget);resolve(resolveTarget);
 previousView.multiplyMatrices(previousMatrix,camera.matrixWorld);
 previousLocal.multiplyMatrices(prevSubject,camShip);
 history.value=first||warpID!==warp?0:1;
 warp=warpID;first=false;
 exposure.value=Math.min(.77,.0062/Math.max(.001,delta))*history.value;
 last.value=historyBuffers[1-(j%2)].texture;
 temporal(historyBuffers[j%2]);
 image0.value=historyBuffers[j%2].texture;
 for(let i=0;i<glow.length;i++)glow[i].blur(glow[i].t);
 tone(null);
 previousMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
 prevSubject.multiplyMatrices(previousMatrix,plane.matrixWorld);
 lens[8]=lens[9]=0;j++;

}
