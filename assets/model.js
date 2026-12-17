import * as T from 'three';
import {scene,world,V,TAU,material,env,common,shade} from './pipeline.js';
export const sides=[-1,1];
export function randomStream(seed=504){return function(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}}
export function pick(list,r){return list[Math.floor(r()*list.length)]}
export const col=(c,f=1)=>[((c>>>16)&255)*f,((c>>>8)&255)*f,(c&255)*f];
export class Parts{
 constructor(){this.p=[];this.n=[];this.c=[];this.i=[];this.tag=0;this.mult=1;}
 vertex(a,n,c){
  if(typeof c==='number')c=col(c);
  this.p.push(a.x,a.y,a.z);this.n.push(n.x,n.y,n.z);
  this.c.push(Math.min(255,c[0]*this.mult),Math.min(255,c[1]*this.mult),Math.min(255,c[2]*this.mult),this.tag);
 }
 quad(a,b,c,d,paint,normal=null){
  const n=normal||V().subVectors(b,a).cross(V().subVectors(c,a)).normalize();
  const start=this.p.length/3;
  this.vertex(a,n,paint);this.vertex(b,n,paint);this.vertex(c,n,paint);this.vertex(d,n,paint);
  this.i.push(start,start+1,start+2,start,start+2,start+3);
 }
 // four points on the lower rim clockwise as seen from above
 loft(a,b,c){
  let k=a.length;
  for(let i=0;i<k;i++){let j=(i+1)%k;this.quad(a[i],b[i],b[j],a[j],c);}
  if(k===4){this.quad(a[0],a[1],a[2],a[3],c);this.quad(b[0],b[3],b[2],b[1],c);}
  else{
   for(let r of [a,b]){
    let idx=this.p.length/3;
    let n=V().subVectors(r[1],r[0]).cross(V().subVectors(r[2],r[1])).normalize();
    if(r===b)n.negate();
    for(let v of r)this.vertex(v,n,c);
    for(let i=1;i<k-1;i++)this.i.push(idx,idx+(r===a?i:i+1),idx+(r===a?i+1:i));
   }
  }
 }
 post(x,z,a,b,w,l,c,W=w,L=l,dx=0,dz=0){
  const ring=(x,y,z,w,d)=>[V(x-w,y,z-d),V(x+w,y,z-d),V(x+w,y,z+d),V(x-w,y,z+d)];
  this.loft(ring(x,a,z,w*.5,l*.5),ring(x+dx,b,z+dz,W*.5,L*.5),c);
 }
 box(x,y,z,w,h,l,c){this.post(x,z,y-h*.5,y+h*.5,w,l,c);}
 beam(a,b,w,h,c,along=V(1,0,0)){
  // width along reference direction, height across
  let y=V().subVectors(b,a).normalize();
  if(Math.abs(y.dot(along))>.998)along=V(0,1,0);
  let z=V().crossVectors(along,y).normalize().multiplyScalar(h*.5),x=V().crossVectors(y,z).normalize().multiplyScalar(w*.5);
  const rim=v=>[v.clone().sub(x).sub(z),v.clone().add(x).sub(z),v.clone().add(x).add(z),v.clone().sub(x).add(z)];
  this.loft(rim(a),rim(b),c);
 }
 pipe(a,b,r,c,k=8,r2=r,cap=false){
  let y=V().subVectors(b,a).normalize(),z=V().crossVectors(Math.abs(y.x)<.95?V(1,0,0):V(0,1,0),y).normalize(),x=V().crossVectors(y,z);
  let start=this.p.length/3;
  for(let j=0;j<k;j++){
   let n=z.clone().multiplyScalar(Math.sin(TAU*j/k)).addScaledVector(x,Math.cos(TAU*j/k));
   this.vertex(a.clone().addScaledVector(n,r),n,c);this.vertex(b.clone().addScaledVector(n,r2),n,c);
   const i=start+j*2,l=start+((j+1)%k)*2;this.i.push(i,i+1,l+1,i,l+1,l);
   if(cap&&j>=2)this.i.push(start,i-2,i,start+1,i+1,i-1);
  }
 }
 cyl(x,y,z,r,h,c,k=12,r2=r){this.pipe(V(x,y-h*.5,z),V(x,y+h*.5,z),r,c,k,r2,true);}
 geo(){let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3));g.setAttribute('finish',new T.Uint8BufferAttribute(this.c,4,true));g.setIndex(this.i);return g;}
 mesh(mat=solidMaterial(),parent=world){let m=new T.Mesh(this.geo(),mat);if(parent)parent.add(m);return m;}
}
export const baseVert=`
 attribute vec4 finish;
 varying vec4 rgb;
 varying vec3 P,N,local;
 void build(vec3 pos,vec3 norm,vec4 paint){
  local=position;P=(modelMatrix*vec4(pos,1.)).xyz;N=mat3(modelMatrix)*norm;
  rgb=paint;rgb.w*=255.;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }
`;
export const baseFrag=common+shade+`
 varying vec3 P,N,local;
 varying vec4 rgb;
 vec3 lightObject(vec3 n,vec3 albedo,float shadow,float gloss,float ao){
  vec3 L=sun,E=normalize(cameraPosition-P),H=normalize(E+L);
  float ndl=sat(dot(n,L)),ndh=sat(dot(n,H)),ndv=sat(dot(n,E));
  vec3 shade=solar*clouds(P)*shadow;
  vec3 c=albedo*(ambient(n)*ao+shade*ndl);
  float sp=pow(ndh,42.)*.113+pow(ndh,256.)*.43;
  c+=(sp*shade*ndl+vec3(.28,.36,.43)*(.012+.24*pow5(1.-ndv))*ao)*gloss;
  return c;
 }
`;
let solid;
export function solidMaterial(){
 if(solid)return solid;
 solid=material(baseVert+`void main(){build(position,normal,finish);}`,baseFrag+`
 void main(){
 vec3 n=normalize(N);
 vec3 c=linear(rgb.rgb);
 float shade=worldShadow(P,n)*flyingShadow(P);
 c=lightObject(n,c,shade,.46,1.);
 gl_FragColor=vec4(haze(c,P),1.);
 }`);return solid;
}
export function locate(group,x,z,angle=0){group.position.set(x,0,z);group.rotation.y=angle;return group;}
