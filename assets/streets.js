import * as T from 'three';
import {V,binary,image,uniform,material,scene,world} from './pipeline.js';
import {Parts,baseVert,baseFrag,sides} from './model.js';

const cars=`
 attribute vec4 trip;
 attribute vec4 tint;
 uniform float time;
 uniform sampler2D roads;
 vec3 location(int i){return texelFetch(roads,ivec2(i%1024,i/1024),0).xyz;}
 void main(){
  float k=fract(trip.w+time*tint.x);
  float f=k*trip.y;
  int index=int(trip.x+floor(f));
  vec3 a=location(index),b=location(index+1);
  vec3 axis=normalize(b-a+vec3(.0001));
  vec3 right=normalize(vec3(-axis.z,0.,axis.x));
  vec3 u=cross(right,axis);
  vec3 center=mix(a,b,fract(f))+right*trip.z+u*.08;
  vec3 dir=-sign(tint.x)*axis;
  mat3 basis=mat3(right*sign(tint.x),u,dir);
  float style=tint.y;
  vec4 paint=finish;
  float tag=floor(finish.w*255.+.5);
  if(tag==1.){
   paint.rgb=
    style<.16?vec3(.93,.94,.95):
    style<.32?vec3(.62,.65,.69):
    style<.48?vec3(.24,.27,.31):
    style<.60?vec3(.09,.10,.12):
    style<.72?vec3(.14,.24,.44):
    style<.82?vec3(.68,.14,.11):
    style<.91?vec3(.44,.38,.31):
              vec3(.88,.68,.14);
  }
  if(k<.002||k>.998 || distance(cameraPosition,center)>5600.){gl_Position=vec4(10.,10.,10.,1.);return;}
  vec3 dim=vec3(1.,.95+tint.w*.14,1.);
  if(tint.z<.14)dim=vec3(1.12,1.55,1.82);
  else if(tint.z<.34)dim=vec3(1.04,1.18,1.08);
  vec3 p=basis*(position*dim)+center;
  build(p,basis*normal,paint);
 }
`;

const carFrag=`
 void main(){
  vec3 n=normalize(N);
  float tag=floor(rgb.w+.5);
  float sh=worldShadow(P,n)*flyingShadow(P);
  vec3 c;
  if(tag==3.){
   c=vec3(3.6,3.2,2.4);
  }else if(tag==4.){
   c=vec3(3.1,.22,.08);
  }else if(tag==2.){
   vec3 E=normalize(cameraPosition-P);
   vec3 R=reflect(-E,n);
   float fr=.08+.85*pow5(1.-sat(dot(E,n)));
   c=mix(vec3(.02,.03,.045),skyRadiance(vec3(R.x,abs(R.y),R.z),2.2)*.65,fr);
  }else{
   float gloss=tag==1.?1.05:.28;
   c=lightObject(n,linear(rgb.rgb),sh,gloss,1.);
  }
  gl_FragColor=vec4(haze(c,P),1.);
 }
`;

const roadFrag=`
 uniform sampler2D asphalt;
 void main(){
  vec3 n=normalize(N);
  float tag=floor(rgb.w+.5);
  float sh=worldShadow(P,n)*flyingShadow(P);
  vec3 base=linear(rgb.rgb);
  float gloss=.22;
  if(tag==0.){
   // Textured weathered asphalt with micro-grain and subtle sheen
   vec3 tar=texture(asphalt,P.xz*.038).rgb;
   vec3 gr=texture(noiseMap,P.xz*.011).rgb;
   base=linear(mix(vec3(.24,.25,.27),vec3(.36,.37,.39),tar.r))*(.84+.30*gr.g);
   gloss=.34;
  }else if(tag==1.){
   vec3 gr=texture(noiseMap,P.xz*.04+P.y*.05).rgb;
   base*=.86+.26*gr.r;
   gloss=.18;
  }else if(tag==2.){
   gloss=.78;
  }else if(tag==3.){
   // Crisp painted lane & shoulder markings
   base=linear(rgb.rgb)*1.15;
   gloss=.28;
  }else if(tag==4.){
   gl_FragColor=vec4(haze(vec3(2.8,2.2,1.35),P),1.);
   return;
  }
  vec3 c=lightObject(n,base,sh,gloss,1.);
  gl_FragColor=vec4(haze(c,P),1.);
 }
`;

export async function streets(){
 const [data,tarTex]=await Promise.all([binary('boulevards'),image('tar.jpg',true,4)]);
 const [rows,n,links]=new Float32Array(data,0,3);
 let table=new T.DataTexture(new Float32Array(data,16,4096*rows),1024,rows,T.RGBAFormat,T.FloatType);
 table.needsUpdate=true;
 let v=new T.InstancedInterleavedBuffer(new Float32Array(data,16+16384*rows,n*8),8);
 let path=new Float32Array(data,16+16384*rows+n*32);

 // Upgraded vehicle mesh: chassis, glossy body, tinted cabin glass, headlights & taillights
 let b=new Parts();
 b.tag=0; b.box(0,.18,0,2.0,.28,4.85,0x252629);
 b.tag=1; b.box(0,.62,0,1.98,.72,4.68,0xffffff);
 b.tag=2; b.post(0,0,.95,1.54,1.88,3.26,0x1d2b36,1.62,2.04,0,.34);
 b.tag=1; b.box(0,1.56,.34,1.66,.08,2.08,0xffffff);
 // Front headlights (tag 3) & rear taillights (tag 4)
 for(const s of sides){
  b.tag=3; b.box(s*.72,.66,-2.35,.38,.18,.08,0xfff6dd);
  b.tag=4; b.box(s*.72,.68,2.35,.42,.18,.08,0xff2418);
 }
 const source=b.geo();
 let g=new T.InstancedBufferGeometry();
 g.attributes={...source.attributes}; g.setIndex(source.index);
 g.setAttribute('trip',new T.InterleavedBufferAttribute(v,4,0));
 g.setAttribute('tint',new T.InterleavedBufferAttribute(v,4,4));
 g.instanceCount=n;
 const carMat=material(baseVert+cars,baseFrag+carFrag,{roads:uniform(table)});
 let fleet=new T.Mesh(g,carMat); fleet.frustumCulled=false; fleet.layers.set(1); scene.add(fleet);

 // Upgraded elevated freeways & viaducts with asphalt decks, lane markings, Jersey barriers & streetlights
 b=new Parts();
 let i=0;
 const y=V(0,1,0);
 for(let j=0;j<links;j++){
  let count=path[i++], w=path[i++];
  let a=V(path[i],path[i+1],path[i+2]); i+=3;
  for(let k=1;k<count;k++){
   let e=V(path[i],path[i+1],path[i+2]); i+=3;
   let segLen=a.distanceTo(e);
   let f=e.clone().sub(a).normalize(), right=V(-f.z,0,f.x).normalize();
   let p=a.clone().addScaledVector(f,-.63), q=e.clone().addScaledVector(f,.63);

   // Asphalt deck surface (tag 0) + concrete deck underside (tag 1)
   b.tag=0;
   b.beam(p.clone().addScaledVector(y,-.12),q.clone().addScaledVector(y,-.12),w,.32,0x34363a,right);
   b.tag=1;
   b.beam(p.clone().addScaledVector(y,-1.02),q.clone().addScaledVector(y,-1.02),w*.94,1.52,0x8d8b85,right);

   // Concrete Jersey barriers (tag 1) + dark steel top guardrails (tag 2) + continuous white shoulder lines (tag 3)
   for(const side of sides){
    b.tag=1;
    b.beam(p.clone().addScaledVector(right,w*.485*side).addScaledVector(y,.28),q.clone().addScaledVector(right,w*.485*side).addScaledVector(y,.28),.44,.95,0xb3b0a8,right);
    b.tag=2;
    b.beam(p.clone().addScaledVector(right,w*.49*side).addScaledVector(y,.86),q.clone().addScaledVector(right,w*.49*side).addScaledVector(y,.86),.12,.14,0x494d52,right);
    b.tag=3;
    b.beam(p.clone().addScaledVector(right,w*.435*side).addScaledVector(y,.055),q.clone().addScaledVector(right,w*.435*side).addScaledVector(y,.055),.16,.02,0xdad9d2,right);
   }

   // Viaduct cylindrical concrete columns + flared pier cap + curved streetlights with glowing LED heads
   if(k%5===1){
    b.tag=1;
    b.cyl(a.x,(a.y-1.45)*.5-.5,a.z,1.15,Math.max(2,a.y-.5),0x8f8d87,10,1.05);
    b.post(a.x,a.z,a.y-2.1,a.y-1.15,2.4,2.8,0x999790,Math.min(w*.82,5.6),3.6);
    // Streetlight pole + cantilever arm + warm LED lamp
    let marker=V().copy(a).addScaledVector(right,.465*w);
    b.tag=2;
    b.cyl(marker.x,marker.y+4.5,marker.z,.11,9.0,0x555a60,6,.08);
    let armEnd=marker.clone().addScaledVector(right,-1.85).addScaledVector(y,8.85);
    b.beam(marker.clone().addScaledVector(y,8.7),armEnd,.1,.1,0x555a60,f);
    b.tag=4;
    b.box(armEnd.x,armEnd.y-.08,armEnd.z,.45,.12,.22,0xffe8b0);
   }

   // Double yellow center line on wide decks (w > 13.5m)
   if(w>13.5){
    b.tag=3;
    for(const s of sides){
     b.beam(p.clone().addScaledVector(right,s*.19).addScaledVector(y,.058),q.clone().addScaledVector(right,s*.19).addScaledVector(y,.058),.13,.02,0xe6b635,right);
    }
   }

   // Crisp dashed white lane dividers on multi-lane decks
   if(w>8.5 && segLen>2){
    b.tag=3;
    const lanes=w>13.5?[-3.6,3.6]:[-3.4,0,3.4];
    for(const off of lanes){
     if(Math.abs(off)<w*.40){
      b.beam(a.clone().lerp(e,.12).addScaledVector(right,off).addScaledVector(y,.056),a.clone().lerp(e,.52).addScaledVector(right,off).addScaledVector(y,.056),.14,.02,0xdad9d2,right);
     }
    }
   }
   a=e;
  }
 }
 const roadMat=material(baseVert+`void main(){build(position,normal,finish);}`,baseFrag+roadFrag,{asphalt:uniform(tarTex)});
 b.mesh(roadMat).layers.set(1);
}
