import * as T from 'three';
import {scene,binary,env,common,shade,material,uniform} from './pipeline.js';
const v=`
 attribute vec3 root;
 attribute vec2 info;
 varying vec3 P;
 varying vec2 st;
 varying vec4 leaf;
 float rand(vec2 q){vec3 a=fract(q.xyx*.13659);a+=dot(a,a.yzx+19.19);return fract((a.x+a.y)*a.z);}
 void main(){
  float h=info.x,k=info.y;
  vec3 v=normalize(cameraPosition-root);
  vec3 right=normalize(vec3(v.z,0.,-v.x));
  vec3 up=normalize(mix(vec3(0.,1.,0.),cross(v,right),smoothstep(.18,.93,v.y)));
  float hash=rand(root.xz);
  float w=h*mix(.69,.97,hash);
  float id=k;
  if(k==2.)w=h*1.4;
  if(k==1.){id=hash<.14?0.:(hash<.7?1.:3.);w*=1.11;}
  vec3 p=root+vec3(0.,h*.53,0.)+up*(position.y*h)+right*(position.x*w);
  P=p;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  st=vec2(uv.x,1.-uv.y);
  float slice=floor(3.*rand(root.zx));
  leaf=vec4(id+4.*slice,hash,k,1.0-smoothstep(6000.,9200.,distance(cameraPosition,p)));
 }
`;
const vary=`
 varying vec3 P;
 varying vec2 st;varying vec4 leaf;
 uniform highp sampler2DArray canopy;
`;
const frag=common+shade+vary+`
 void main(){
  vec4 c=texture(canopy,vec3(st,leaf.x),-.25);
  float m=c.a*leaf.w;
  if(m<.14)discard;
  vec3 d=normalize(cameraPosition-P);
  vec3 right=normalize(vec3(d.z,0.,-d.x));vec3 up=cross(d,right);
  c.rgb=vec3(.5,.5,.0)+(c.rgb-vec3(.5,.5,.0))/max(.32,c.a);
  vec2 xy=c.rg*2.-1.;
  vec3 n=normalize(xy.x*right+xy.y*up+d*(1.-.67*length(xy))+vec3(0.,.34,0.));
  vec3 paint=mix(vec3(.055,.09,.04),vec3(.175,.206,.102),fract(leaf.y*8.));
  if(leaf.z==1.)paint*=vec3(.79,.849,1.12);
  if(leaf.z==2.)paint*=vec3(1.09,1.,1.);
  vec3 base=paint*(c.b*.89+.105)*(1.-.55*st.y*st.y)*(.83+.41*fract(leaf.y*35.));
  float sh=worldShadow(P,n)*flyingShadow(P);
  vec3 l=ambient(n)+solar*(.06+.94*max(.0,dot(n,sun)))*clouds(P)*sh;
  vec3 color=haze(base*l,P);
  gl_FragColor=vec4(color,smoothstep(.14,.42,m));
 }
`;
export const forest=new T.Group();
let leafShadow;
export function plantShadow(render,cam){
 if(!leafShadow)return;
 for(let c of forest.children){c.userData.live=c.material;c.material=leafShadow;}
 render.render(forest,cam);
 for(let c of forest.children)c.material=c.userData.live;
}
export async function foliage(){
 const [data,pics]=await Promise.all([binary('foliage'),binary('canopy')]);
 const canopy=new T.DataArrayTexture(new Uint8Array(pics),256,256,12);
 canopy.magFilter=T.LinearFilter;canopy.minFilter=T.LinearMipmapLinearFilter;canopy.generateMipmaps=true;canopy.needsUpdate=true;
 const face=material(v,frag,{canopy:uniform(canopy)},{alphaToCoverage:true});
 leafShadow=material(v,vary+`void main(){if(texture(canopy,vec3(st,leaf.x)).a<.36)discard;gl_FragColor=vec4(1.);}`,{canopy:uniform(canopy)},{colorWrite:false});
 let base=new T.PlaneGeometry(1,1);const trees=new Float32Array(data);
 for(let i=0;i<trees.length;){
  let count=Math.min(4600,(trees.length-i)/5);
  const g=new T.InstancedBufferGeometry();g.index=base.index;g.attributes={...base.attributes};
  let buf=new T.InstancedInterleavedBuffer(new Float32Array(data,i*4,count*5),5);
  g.setAttribute('root',new T.InterleavedBufferAttribute(buf,3,0));g.setAttribute('info',new T.InterleavedBufferAttribute(buf,2,3));g.instanceCount=count;
  g.boundingSphere=new T.Box3().setFromBufferAttribute(g.attributes.root).getBoundingSphere(new T.Sphere());g.boundingSphere.radius+=40;
  i+=5*count;
  let m=new T.Mesh(g,face);m.layers.set(1);m.renderOrder=2;forest.add(m);
 }
 scene.add(forest);
}
