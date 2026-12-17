const rays=`
uniform mat4 lens;
uniform sampler2D bufferZ;
vec3 ray(vec2 uv){return vec3((2.*uv-1.+lens[2].xy)/vec2(lens[0].x,lens[1].y),-1.);}
float rangeAt(vec2 uv){
 float d=texture(bufferZ,uv).r;
 #ifndef USE_REVERSED_DEPTH_BUFFER
 d=2.*d-1.;
 #endif
 return lens[3].z/(d+lens[2].z);
}
vec3 pixel(vec2 uv){return ray(uv)*rangeAt(uv);}
float sat(float v){return clamp(v,0.,1.);}
float sq(float v){return v*v;}
float hash(vec2 p){return fract(52.982*fract(.06711056*p.x+.00583715*p.y));}
`;
// Estimate local occlusion on both the airframe and the city. This works in view space
// so it can resolve joins smaller than a texel on the large landscape maps.
export const ambientPass=rays+`
vec3 grad(vec3 P,vec2 o){
 vec3 a=pixel(q+o)-P,b=P-pixel(q-o);
 return abs(a.z)<abs(b.z)?a:b;
}
void main(){
 vec3 P=pixel(q);float depth=-P.z;
 if(depth>7100.){gl_FragColor=vec4(0.,min(62000.,depth),0.,1.);return;}
 vec3 n=normalize(cross(grad(P,vec2(1./viewport.x,0.)),grad(P,vec2(0.,1./viewport.y))));
 float h=hash(gl_FragCoord.xy);
 float width=(.35+min(30.,depth*.028));
 float scale=clamp(width*viewport.y*.63*lens[1][1]/depth,4.,102.);
 float r=6.283*h;
 vec2 a=vec2(cos(r),sin(r));
 float occ=0.;
 for(int i=0;i<15;i++){
   float f=(float(i)+.54+.42*h)/15.;
   vec2 st=q+round(a*max(1.,scale*f*f))/viewport;
   vec3 v=pixel(st)-P;
   float d=length(v);
   float facing=dot(n,v)/max(d,.001);
   occ+=max(.0,facing-.055)*(1.-smoothstep(.2,1.55,d/width));
   a=mat2(-.737,.676,-.676,-.737)*a;
 }
 float fade=1.-smoothstep(600.,6500.,depth);
 gl_FragColor=vec4(min(.57,occ*.093)*fade,depth,0.,1.);
}
`;
export const resolvePass=rays+`
uniform mat4 camShip;
uniform vec3 drive;
uniform float loadG;
uniform sampler2D raw,occlusion,noiseMap,mistColor;
vec3 exhaust(vec3 direction,float z, out float heat){
 heat=0.;
 vec3 pos=camShip[3].xyz;
 vec3 v=mat3(camShip)*direction;
 vec3 t0=(vec3(-2.,-1.83,5.71)-pos)/v;
 vec3 t1=(vec3(2.,1.35,19.14)-pos)/v;
 vec3 enter=min(t0,t1),exit=max(t0,t1);
 float begin=max(max(enter.x,enter.y),max(.0,enter.z));
 float end=min(min(exit.x,exit.y),min(z,exit.z));
 if(end<=begin || drive.z< -2.)return vec3(0.);
 float high=drive.y;
 float fuel=drive.x;

 float stepSize=(end-begin)/22.;
 float d=begin+stepSize*(.44+.12*hash(gl_FragCoord.xy));
 vec3 fire=vec3(0.);
 for(int i=0;i<22;i++){
   vec3 p=pos+d*v;
   float t=p.z-6.02;
   p.x=abs(p.x)-.71;p.y+=.25+drive.z*(t+.55)*.16;
   vec2 q=vec2(p.x,p.y)/vec2(.538,.344+.022*high);
   float radius=length(q)/(1.+.094*t);
   float f=.5+.5*cos(4.174*t-radius*1.928);
   vec2 uv=vec2(.075*t-time*(1.303+high),.64+.15*p.y+.16*p.x+.025*time);
   vec2 noise=textureLod(noiseMap,uv,1.).gb-.5;
   float height=radius+.29*noise.x+.22*noise.y-.039*sin(t*16.-time*45.);
   float w=sat(.42+t*1.91)*(1.-smoothstep(.23,1.09,height));
   float b=exp(-max(0.,t)*(2.35-.82*high))*fuel;
   float diamond=f*exp(-1.25*radius*radius);
   vec3 color=vec3(4.325,.976,.219)*(b+.44*high*exp(-1.23*t));
   color+=mix(vec3(.117,.037,.16),vec3(1.14,.498,.48),f)*high*(.27+1.12*diamond)*exp(-.34*t);
   color+=vec3(1.,.79,.47)*b*diamond;
   fire+=color*w*(.953+.74*noise.y);
   heat+=(1.-smoothstep(.23,1.85,height))*(1.-smoothstep(2.,13.,t))*smoothstep(-.19,.43,t);
   d+=stepSize;
 }
 heat*=stepSize*(.61+.59*high)*(.51+.67*fuel);
 return fire*stepSize*length(v)*(.296+.736*fuel+.022*sin(time*51.));
}

float vapor(vec3 rayDir,float z){
 if(loadG<.01)return 0.;
 vec3 p0=camShip[3].xyz;
 vec3 v=mat3(camShip)*rayDir;
 vec3 a=(vec3(-6.63,-.34,-3.25)-p0)/v;
 vec3 b=(vec3(6.63,1.51,6.4)-p0)/v;
 vec3 enter=min(a,b),exit=max(a,b);
 float t0=max(0.,max(enter.x,max(enter.y,enter.z)));
 float t1=min(z,min(exit.x,min(exit.y,exit.z)));
 if(t0>=t1)return 0.;
 float ds=(t1-t0)/15.;
 float t=t0+ds*hash(gl_FragCoord.xy);
 float amount=0.;
 for(int i=0;i<15;i++){
   vec3 p=p0+t*v;
   vec3 tex=textureLod(noiseMap,p.xz*.161-p.y*.08-vec2(.0,time*5.39),1.6).rgb-.5;
   float u=abs(p.x);
   float d=p.z-(-4.05+u*.88);
   float x=smoothstep(.86,2.37,u)*(1.-smoothstep(3.6,6.22,u));
   float y=p.y+.069*p.z+.035*u-.47-.124*tex.r;
   float cond=exp(-sq(y/(.36+.33*loadG)));
   float layer=smoothstep(.03,1.61,d)*(1.-smoothstep(1.4,6.39,d));
   float factor=sat(x*layer*cond+tex.r*.204-.064);
   amount+=factor*(.88+.39*tex.b+tex.g*.43);
   t+=ds;
 }
 return sat(1.-exp(-amount*ds*loadG*.873));
}
void main(){
 float heat;float z=rangeAt(q);
 vec3 flame=exhaust(ray(q),z,heat);
 vec2 st=q;
 if(heat>.0001){
  vec2 a=textureLod(noiseMap,q*.82-vec2(.06,.87)*time,.2).gb-.5;
  vec2 b=textureLod(noiseMap,q*2.36+time*.873,1.).gb-.5;
  vec2 distortion=(a*.8+.53*b)*.0041*min(1.92,heat);
  st+=distortion;
 }
 vec3 source=texture(raw,st).rgb;
 if(z<7110.){
  float weight=0.; float a=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
   vec2 v=texture(occlusion,q+vec2(i,j)*1.35/viewport).rg;
   float k=float((2-abs(i))*(2-abs(j)))/(1.+sq((v.y/z-1.)*58.));
   a+=v.x*k;weight+=k;
  }
  float o=a/max(.0001,weight);
  source*=1.-vec3(1.112,1.078,1.035)*o;
 }
 if(z>48.){
  vec4 air=texture(mistColor,q);
  source+=smoothstep(48.,184.,z)*(air.rgb-source*air.a);
 }
 float cloud=vapor(ray(q),z);
 source=mix(source,vec3(.795,.839,.873),cloud);
 gl_FragColor=vec4(source+flame,1.);
}
`;
// Reproject the independently moving jet and world. Restrict colour history to this
// frame's support, especially on fine moving foreground edges and the sea.
export const temporalPass=rays+`
 uniform sampler2D current,last;
 uniform mat4 camShip,previousView,previousLocal;
 uniform float history;
 vec3 encode(vec3 v){return sqrt(max(v,vec3(0.)));}
 void main(){
  float z=rangeAt(q);
  vec4 p=vec4(z*ray(q),1.);
  vec3 obj=(camShip*p).xyz;
  bool jet=all(lessThan(abs(obj+vec3(0.,-1.,1.)),vec3(7.4,2.8,10.2)));
  vec4 h=jet?previousLocal*p:previousView*p;
  vec2 prev=h.xy/max(.0001,h.w)*.5+.5;
  vec2 delta=(prev-q)*viewport;
  float motion=length(delta);
  vec3 lo=vec3(1.e5),hi=vec3(.0),sum=vec3(0.),sqsum=vec3(0.);
  vec3 center=encode(texture(current,q).rgb);
  vec2 px=1./viewport;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    vec3 s=encode(texture(current,q+px*vec2(i,j)).rgb);
    hi=max(hi,s);lo=min(lo,s);sum+=s;sqsum+=s*s;
  }
  vec3 mean=sum/9.;vec3 sigma=sqrt(max(vec3(.0),sqsum/9.-mean*mean));
  vec4 past=texture(last,prev);
  float trustworthy=sat((.5-max(abs(prev.x-.5),abs(prev.y-.5)))*250.)*history;
  float diff=(past.a-min(54000.,h.w))/max(h.w,.5);
  trustworthy*=mix(.44,1.,exp(-12.*abs(diff)));
  vec3 bounds=1.49*sigma+.008;
  vec3 c=clamp(encode(past.rgb),max(lo-.005,mean-bounds),min(hi+.005,mean+bounds));
  vec3 rgb=mix(center,c,trustworthy*(.766-.14*smoothstep(0.,9.,motion)));
  // retain the grain and engraving of the airframe
  rgb=max(.0*vec3(1.),rgb+(center-mean)*(jet?.192:.204));
  gl_FragColor=vec4(rgb*rgb,min(z,54000.));
 }
`;
export const shutter=`
 uniform mat4 lens,camShip,previousView;
 uniform float exposure;
 uniform vec3 sun;
 uniform mat4 pose;
 uniform sampler2D bufferZ;
 vec3 lensEffects(vec3 c,vec2 uv){
  vec3 axis=mat3(pose)*vec3(0.,0.,-1.);
  float direct=max(0.,dot(axis,sun));
  if(direct<.23)return c;
  vec3 s=vec3(vec4(sun,0.)*pose);
  vec3 v=normalize(vec3((uv*2.-1.)/vec2(lens[0][0],lens[1][1]),-1.));
  float brightness=smoothstep(.51,.991,direct);
  c*=1.-brightness*.32;
  vec4 clip=lens*vec4(s,0.);
  vec2 pos=.5*clip.xy/max(.004,clip.w)+.5;
  vec2 V=uv-.5,U=pos-.5;
  float cone=1.-smoothstep(.44,.71,max(abs(U.x),abs(U.y)));
  float visibility=1.;
  if(cone>.0){
   float z=texture(bufferZ,pos).r;
   #ifdef USE_REVERSED_DEPTH_BUFFER
   visibility=1.-smoothstep(.000003,.00007,z);
   #else
   visibility=smoothstep(.999,.99997,z);
   #endif
  }
  float flare=max(0.,dot(v,s));
  float k=smoothstep(.23,.642,direct)*visibility;
  c+=vec3(.88,.69,.5)*(.096*pow(flare,11.)+.017*pow(flare,3.))*k;
  V.x*=viewport.x/viewport.y;U.x*=viewport.x/viewport.y;
  if(cone>0.){
   float glow=exp(-29.*dot(V-U,V-U));
   float strip=exp(-abs(V.y-U.y)*186.-abs(V.x-U.x)*3.4);
   float g1=length(V+U*.724);
   float g2=length(V-U*.448);
   float g3=length(V+U*.327);
   float halo=length(V+U*.88);
   vec3 ghosts=vec3(.276,.54,.483)*exp(-g1*g1*133.)+vec3(.24,.29,.28)*(1.-smoothstep(.012,.015,g3));
   ghosts+=vec3(.61,.35,.25)*exp(-abs(g2-.036)*97.);
   ghosts+=vec3(.49,.197,.21)*exp(-abs(halo-.154)*52.);
   c+=k*cone*(vec3(.95,.812,.741)*(glow*.154+strip*.031)+ghosts*.072);
  }
  return c;
 }
 vec3 filmPixel(vec2 q,sampler2D current){
  vec4 c=texture(current,q);
  float z=c.a;
  vec4 p=vec4(vec3((q*2.-1.+lens[2].xy)/vec2(lens[0][0],lens[1][1]),-1.)*z,1.);
  vec4 h=previousView*p;
  vec2 move=(h.xy/max(.001,h.w)*.5+.5-q)*exposure;
  float speed=length(move*viewport);
  vec3 cl=(camShip*p).xyz;
  bool body=all(lessThan(abs(cl+vec3(0.,-1.,1.)),vec3(7.6,3.0,10.5)));
  if(exposure<=0.||speed<=.9||body)return c.rgb;
  float size=min(speed,11.);
  vec2 shift=move*size/speed;
  vec3 total=c.rgb;
  float weight=1.;
  for(int i=-3;i<=3;i++){
   vec4 next=texture(current,q+shift*(float(i)/6.4));
   float w=smoothstep(.2,.63,next.a/z);
   total+=next.rgb*w;weight+=w;
  }
  return mix(c.rgb,total/weight,smoothstep(.88,2.75,speed));
 }
`;
// View-dependent single scattering from scraps of stratus carried in off the Pacific.
export const mistPass=rays+`
 uniform sampler2D noiseMap;
 uniform highp sampler3D field;
 uniform vec3 eye,sun;
 uniform mat4 pose;
 void main(){
  vec3 v=(pose*vec4(ray(q),0.)).xyz;
  float end=rangeAt(q)*length(v);
  v=normalize(v);
  float k=1./(abs(v.y)<.0001?.0001:v.y);
  float start=max(0.,min(k*(575.-eye.y),k*(1.-eye.y)));
  end=min(end,min(22200.,max(k*(575.-eye.y),k*(1.-eye.y))));
  if(end<start+2.){gl_FragColor=vec4(0.);return;}
  float n=clamp((end-start)/133.,8.,48.);
  float stepL=(end-start)/n;
  float d=start+stepL*(.17+.66*hash(gl_FragCoord.xy));
  float trans=1.;
  float s=sat(dot(v,sun));
  vec3 col=vec3(0.);
  vec3 horizon=mix(vec3(.51,.687,.88),vec3(1.12,1.16,1.01),s*s);
  for(int i=0;i<48;i++){
   if(float(i)>=n||trans<.024)break;
   vec3 p=eye+v*d;
   float motion=sin(time*.024)*320.;p.x-=motion;
   vec3 q=vec3((p.xz+12720.)/32768.,p.y/576.);
   vec2 ext=textureLod(field,q,0.).rg;
   if(ext.x>.003){
    vec3 r=textureLod(noiseMap,(p.xz+vec2(p.y,-p.y))*.000486+time*.00078,1.).rgb;
    vec3 tc=q+vec3((r.gg-.5)*.0019,(r.b-.5)*.064);
    ext=ext*.6+.4*textureLod(field,tc,0.).rg;
    float density=ext.r*smoothstep(.13,.54,r.b*.33+r.g*.54+r.r*.14+.51*ext.r);
    float a=1.-exp(-density*.0096*stepL);
    vec3 ambient=vec3(.287,.349,.465);
    vec3 lit=vec3(1.08,1.061,1.016)+vec3(.37,.32,.252)*s*s;
    vec3 cloud=mix(ambient,lit,clamp(.23+.65*ext.g+.293*(r.r-.5),0.,1.));
    cloud=mix(cloud,horizon,.86*smoothstep(4500.,22600.,d));
    a*=1.-smoothstep(16300.,22100.,d);
    col+=a*trans*cloud;trans*=1.-a;
   }
   d+=stepL;
  }
  gl_FragColor=vec4(col,1.-trans);
 }
`;
