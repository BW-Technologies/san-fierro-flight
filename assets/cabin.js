const {abs}=Math;
import * as T from 'three';
import {V,TAU,PI,rad,scene,plane,material,uniform,common} from './pipeline.js';
import {Parts,sides} from './model.js';
import {flight as f,clamp} from './flight.js';
// A separate near field rig keeps the canopy sill, dash and collimator crisp.
const cockpit=new T.Group();
const black=0x111516,plastic=0x272b2c,trim=0x484d4c,rubber=0x1a1f22,bezel=0x353a3d,edge=0x959a94;

const v=`
 attribute vec4 finish;
 varying vec3 p,n,c,l;
 void main(){
 l=position;
 c=finish.rgb;
 p=(modelMatrix*vec4(position,1.)).xyz;
 n=mat3(modelMatrix)*normal;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }
`;
const fs=common+`
 varying vec3 p,n,c,l;
 void main(){
  vec3 V=normalize(cameraPosition-p);
  vec2 xy=(l.xy+l.z*vec2(.42,1.22));
  vec3 wear=texture(noiseMap,xy*.14).rgb-.5;
  vec3 micro=texture(noiseMap,xy*6.).rgb-.5;
  float grit=wear.g*.181+micro.g*.242+micro.b*.11;
  vec3 N=normalize(n+micro*.111+wear*.016);
  float shadow=mix(.08,.95,smoothstep(-.38,-.195,l.y));
  float ao=.47+.51*smoothstep(-.43,-.092,l.y);
  float edgeFalloff=1.-smoothstep(.162,.253,abs(l.x));
  ao*=1.-.36*exp(-abs(l.y+.218)*22.)*edgeFalloff;
  shadow*=1.-.63*exp(-abs(l.z+.732)*44.)*(1.-smoothstep(.19,.24,abs(l.x)));
  shadow*=smoothstep(-.34,-.05,l.y)+.26;
  ao*=1.+.18*wear.g+.22*micro.b;
  float ndl=max(.0,dot(N,sun));
  vec3 H=normalize(V+sun);
  float rim=pow5(1.-sat(dot(N,V)));
  float spec=sat(dot(N,H));
  float gloss=.066*pow(spec,22.)+.132*pow(spec,112.);
  vec3 albedo=linear(c*(1.+grit));
  float up=sat(N.y*.5+.5);
  vec3 C=albedo*(ao*ambient(N)*.77+shadow*solar*ndl);
  C+=solar*gloss*shadow*ndl;
  C+=vec3(.082,.117,.152)*up*rim*ao;
  C+=vec3(.008,.014,.017)*ao+vec3(.002,.03,.015)*exp(-length(l-vec3(0.,-.17,-.69))*11.);
  C+=vec3(.02,.016,.012)*dot(c,c)*up*(.8+.42*wear.b);
  C+=c*(.8*grit*grit-.001);
  gl_FragColor=vec4(C,1.);
 }
`;
function hardware(){
 const b=new Parts();
 function bolt(x,y,z,d=.004){
  b.pipe(V(x,y,z),V(x,y,z+.0023),d,0x191b1c,10,d*.96,true);
  b.pipe(V(x,y,z+.0024),V(x,y,z+.0035),d*.76,0x80807c,8,d*.72,true);
  b.box(x,y,z+.00358,d*1.24,d*.38,.00028,0x171818);
 }
 function knob(x,y,z,d=.012){
  b.pipe(V(x,y,z),V(x,y,z+.01),d*1.22,bezel,18,d*1.31,true);
  b.pipe(V(x,y,z+.01),V(x,y,z+.028),d,rubber,16,d*.89,true);
  b.box(x,y+d*.71,z+.0283,d*.22,d*.6,.0007,0xddddcb);
  for(let i=0;i<12;i++)b.box(x+.92*d*Math.cos(TAU*i/12),y+.92*d*Math.sin(TAU*i/12),z+.016,d*.19,d*.19,.021,bezel);
 }
 // angular anti-glare fairing, centre stack and eyebrow
 b.post(0,-.804,-.603,-.318,1.029,.377,rubber,.931,.324);
 b.post(0,-.813,-.32,-.286,.934,.382,plastic,.815,.328);
 b.post(0,-.825,-.286,-.253,.815,.356,0x303635,.682,.291);
 b.box(0,-.302,-.636,.87,.018,.055,black);
 b.box(0,-.293,-.609,.777,.016,.029,bezel);
 b.box(0,-.321,-.643,.887,.017,.036,black);
 for(let i=0;i<27;i++)b.box((i-13)*.01142,-.253,-.84,.006,.0016,.041,0x121514);
 for(let s of sides){
  // padded eyebrow, canopy seals and stepped mounting plates
  b.beam(V(.34*s,-.26,-.853),V(s*.532,-.397,-.448),.115,.161,rubber,V(0,1,0));
  b.beam(V(.426*s,-.31,-.64),V(s*.527,-.434,-.322),.066,.167,black,V(0,1,0));
  b.beam(V(.47*s,-.29,-.696),V(.498*s,-.394,-.142),.115,.107,bezel);
  b.beam(V(.555*s,-.308,.384),V(.511*s,-.27,-.71),.143,.077,0x323b40);
  b.beam(V(.605*s,-.272,.384),V(.548*s,-.233,-.71),.071,.024,trim);
  b.pipe(V(.625*s,-.242,.384),V(.562*s,-.223,-.71),.011,rubber,12);
  b.beam(V(.541*s,-.26,-.708),V(.374*s,-.217,-1.15),.103,.044,plastic);
  b.pipe(V(.562*s,-.223,-.71),V(.39*s,-.195,-1.182),.018,rubber,12);
  b.beam(V(.399*s,-.208,-1.146),V(0.,-.29,-1.48),.063,.039,trim);
  b.pipe(V(.392*s,-.195,-1.172),V(0,-.278,-1.494),.013,rubber,14);
  b.quad(V(0,-.268,-1.508),V(s*.41,-.197,-1.162),V(.461*s,-.293,-.632),V(0,-.285,-.66),plastic);
  b.box(s*.455,-.47,-.373,.153,.22,.67,rubber);
  for(let j=0;j<17;j++)b.box(s*.439,-.348,-.57+j*.033,.028,.03,.013,0x3d4243);
  for(let j=0;j<8;j++)bolt(s*(.55+j*.004),-.257,-.68+j*.092,.0053);
  b.box(s*.449,-.369,-.443,.043,.037,.077,0x9b7226);
  for(let i=-4;i<5;i++)b.box(s*.452,-.35,-.441+i*.008,.044,.002,.003,rubber);
  // collimator supports
  b.box(s*.181,-.229,-.835,.064,.048,.178,black);
  b.box(s*.179,-.195,-.781,.046,.064,.07,trim);
  for(let j=0;j<2;j++){
   let z=-.763-.082*j;
   let p=V(s*.181,-.198,z),e=V(.206*s,.107,z-.088);
   b.beam(p,e,j===1?.013:.012,.017,j?black:plastic);
   b.beam(p.clone().add(V(s*.007,0,.004)),e.clone().add(V(s*.007,0,.004)),.003,.009,trim);
   b.pipe(e,e.clone().add(V(-s*.036,.048,-.017)),.006,plastic,9);
   b.box(s*.181,-.16,z,.018,.027,.031,rubber);
   bolt(p.x,-.159,z+.016,.0045);bolt(e.x,e.y,e.z+.007,.004);
  }
  b.beam(V(s*.202,.097,-.848),V(s*.202,.097,-.93),.012,.018,rubber);
  b.box(s*.204,.108,-.858,.018,.026,.022,bezel);
  b.pipe(V(s*.204,.107,-.862),V(s*.173,.156,-.87),.004,edge,6);
  b.pipe(V(s*.173,.155,-.869),V(0,.165,-.873),.0032,0x61746c,7);
  b.box(s*.15,-.223,-.746,.097,.024,.028,bezel);
  b.box(s*.22,-.237,-.769,.048,.035,.104,black);
  for(let j=0;j<8;j++)bolt(s*(.02+j*.05),-.294,-.593,.0032);
  for(let j=-2;j<=2;j++){
   b.box(s*.324+j*.022,-.27,-.637,.019,.012,.037,rubber);
   b.box(s*.324+j*.022,-.271,-.617,.015,.008,.002,j===-1?0xaa5c21:j===2?0x659663:0x5c2421);
  }
 }
 b.post(0,-.812,-.277,-.231,.596,.217,bezel,.489,.171);
 b.box(0,-.223,-.811,.416,.028,.159,plastic);
 b.box(0,-.206,-.812,.306,.008,.098,0x102724);
 b.box(0,-.241,-.691,.485,.019,.055,rubber);
 b.box(0,-.258,-.666,.453,.039,.029,black);
 for(let i=0;i<19;i++){
  let x=(i-9)*.0212;
  b.box(x,-.254,-.65,.013,.008,.015,i%4===2?0x769281:0x273631);
 }
 // screen housings
 for(let i=-1;i<=1;i++){
  let x=.277*i;
  b.box(x,-.473,-.625,.284,.295,.045,bezel);
  b.box(x,-.476,-.601,.244,.245,.004,rubber);
  b.box(x,-.335,-.599,.28,.017,.004,black);
  for(let j=-3;j<=3;j++){
   let px=j*.033;
   b.box(x+px,-.341,-.59,.021,.012,.017,trim);
   b.box(x+px,-.342,-.581,.018,.011,.003,0x212625);
   b.box(x+px,-.342,-.579,.006,.002,.001,edge);
   for(let s of sides)b.box(x+s*.131,-.468+px,-.59,.014,.021,.013,trim);
  }
  for(let s of sides){knob(x+.127*s,-.341,-.598,.0092);bolt(x+s*.137,-.36,-.598,.003);}
 }
// Embossed rubber lip, panel edging, seal clamps and rows of recessed fixings
 for(let s of sides){
  b.beam(V(s*.202,.098,-.851),V(s*.182,-.151,-.762),.007,.005,0x747774);
  for(let j=0;j<5;j++){
   let z=-.762-.0198*j;
   bolt(s*(.182+.0047*j),-.144+j*.051,z+.011,.0039);
  }
  b.pipe(V(s*.193,-.183,-.744),V(s*.193,-.177,-.731),.006,edge,8);
  b.box(s*.18,-.201,-.748,.029,.034,.009,0x44464a);
  for(let d of sides)bolt(s*.18+d*.008,-.2,-.742,.0041);
  b.beam(V(s*.404,-.226,-1.102),V(s*.531,-.312,-.722),.03,.068,black);
  for(let j=0;j<5;j++){
   let x=.387+j*.036,y=-.203-j*.0113,z=-1.169+j*.104;
   b.pipe(V(s*(x-.013),y,z),V(s*(x+.037),y,z),.0168,bezel,8);
   b.pipe(V(s*(x-.016),y,z),V(s*(x+.014),y,z),.009,trim,8);
  }
  b.beam(V(.482*s,-.263,-.714),V(.539*s,-.297,-.137),.051,.077,0x242628);
  b.pipe(V(s*.446,-.226,-.784),V(s*.539,-.298,-.155),.008,0x797f79,7);
  b.beam(V(s*.56,-.211,-.586),V(s*.566,-.217,-.45),.04,.062,0x393837);
  b.box(s*.554,-.241,-.53,.032,.045,.123,black);
  for(let j=0;j<9;j++)b.box(s*.557,-.20,-.557+j*.01,.05,.015,.004,j%2?black:0xbf8420);
  for(let j=0;j<14;j++){
   const q=j/14;
   let y=-.22-.071*q,z=-.77+.643*q,x=.465+.093*q;
   b.pipe(V(s*x,y-.017,z),V(s*x,y-.01,z),.008,0x303436,9);b.cyl(s*x,y-.01,z,.0045,.005,trim,8);
  }
  // knurled edge about the switch rows
  b.box(.389*s,-.284,-.644,.13,.033,.067,0x242627);
  bolt(.412*s,-.284,-.608,.0066);
  for(let j=0;j<10;j++){
   b.box((.277+.0105*j)*s,-.233,-.762,.0032,.027,.098,black);
  }
  b.beam(V(s*.227,-.237,-.675),V(s*.429,-.284,-.602),.039,.031,0x323837,V(0,1,0));
  b.beam(V(s*.228,-.224,-.664),V(s*.426,-.27,-.589),.0033,.008,0x5d5e59,V(0,1,0));
  for(let j=0;j<8;j++){
   let a=j/9;
   b.box(s*(.24+.211*a),-.241-.051*a,-.657+.074*a,.007,.017,.016,black);
  }
  b.pipe(V(.363*s,-.245,-.718),V(.44*s,-.29,-.589),.013,0x262629,12);
  b.box(s*.195,-.291,-.619,.031,.021,.015,0x4c4a44);
  bolt(s*.195,-.292,-.605,.0063);
  for(let j=0;j<10;j++){
   let x=s*(.025+j*.045);
   b.box(x,-.307,-.607,.033,.008,.021,0x171a1a);
  }
 }
 b.pipe(V(-.424,-.296,-.602),V(.424,-.296,-.602),.008,trim,10);
 b.box(0,-.274,-.644,.446,.012,.009,0x242524);
 for(let s of sides){b.pipe(V(s*.184,-.206,-.746),V(s*.184,-.187,-.745),.008,black,9);}
 // Footwell, lower instrument row and side consoles visible in taller windows
 b.box(0,-1.03,-.76,1.34,.909,.301,0x111416);
 b.box(0,-.61,-.591,.875,.039,.059,bezel);
 b.box(0,-.653,-.593,.885,.027,.046,black);
 for(let i=-14;i<=14;i++){
  let x=i*.029;
  b.box(x,-.617,-.552,.019,.013,.017,0x353b3e);
  b.box(x,-.619,-.543,.009,.002,.002,trim);
 }
 for(let j=-4;j<=4;j++)bolt(j*.104,-.648,-.569,.0048);
 for(let j=-3;j<=3;j++){
  knob(j*.074,-.703,-.593,.021);
  b.box(j*.074,-.671,-.59,.052,.0019,.007,trim);
  b.box(j*.074,-.739,-.588,.042,.0062,.009,j%3===0?0xc88432:0x456454);
 }
 for(let s of sides){
  b.box(s*.568,-.738,.191,.201,.804,1.72,0x111820);
  b.box(s*.556,-.312,.242,.152,.12,1.06,rubber);
  b.box(s*.561,-.227,.322,.089,.074,.836,plastic);
  b.pipe(V(s*.596,-.242,.351),V(s*.607,.023,.897),.087,trim,14);
  b.pipe(V(s*.603,.018,.896),V(0,.386,1.243),.077,rubber,16);
  for(let i=0;i<12;i++){
   b.box(s*.403,-.557,-.45+i*.046,.073,.452,.039,plastic);
   b.box(s*.417,-.33,-.45+i*.046,.057,.021,.033,trim);
   b.box(s*.42,-.321,-.45+i*.046,.026,.009,.017,i%3===0?0x574532:bezel);
  }
 }
 let m=b.mesh(material(v,fs,{},{side:T.DoubleSide}),cockpit);m.layers.set(1);
}
const panels=[];
const glassVert=`
 varying vec2 st;
 varying vec3 P;
 void main(){
  st=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  P=(modelMatrix*vec4(position,1.)).xyz;
 }
`;
const panelFrag=common+`
 varying vec2 st;varying vec3 P;uniform sampler2D panel;
 void main(){
 vec3 info=linear(texture(panel,st).rgb);
 vec3 r=normalize(P-cameraPosition);
 vec3 n=vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z);
 float glare=pow(sat(dot(sun,n)),14.);
 gl_FragColor=vec4(info*.91+vec3(.012,.02,.019)+glare*.016,1.);
 }
`;
const displayFrag=common+`
 varying vec2 st;varying vec3 P;
 uniform sampler2D panel;
 void main(){
 float corner=smoothstep(.544,.548,max2(abs(st-.5))+.62*(max(0.,st.y-.812)+max(0.,abs(st.x-.5)-.42)));
 if(st.y>.90 && abs(st.x-.5)>.468 && corner>.6)discard;
 vec4 read=texture(panel,st);
 vec3 ln=vec3(.026,.123,.097);
 float grain=texture(noiseMap,st*.35).g-.5;
 float border=1.-smoothstep(.001,.015,min2(min(st,1.-st)));
 vec3 ray=normalize(P-cameraPosition);
 float glint=smoothstep(.70,.998,dot(ray,sun));
 vec3 c=mix(ln+grain*.084+glint*vec3(2.,1.62,1.1),vec3(.14,.565,.407),border);
 c=mix(c,read.rgb*vec3(.61,3.72,1.25),read.a);
 c+=.44*vec3(.34,.73,.46)*texture(panel,st-vec2(.0042,.0014)).a;
 gl_FragColor=vec4(c,.219+.535*read.a+.12*border);
 }
`;
function createPanel(i){
 let cv=document.createElement('canvas');cv.width=cv.height=i<3?384:768;
 let tex=new T.CanvasTexture(cv);tex.generateMipmaps=false;tex.minFilter=T.LinearFilter;tex.magFilter=T.LinearFilter;
 panels.push([cv.getContext('2d'),tex]);
 const d=i<3?.225:.387;
 let screen=new T.Mesh(new T.PlaneGeometry(d,d),material(glassVert,i<3?panelFrag:displayFrag,{panel:uniform(tex)},{transparent:i===3,depthWrite:i!==3}));
 screen.layers.set(1);
 if(i<3)screen.position.set((i-1)*.277,-.470,-.582);
 else{screen.position.set(0,-.02,-.814);screen.rotation.x=-.299;screen.renderOrder=12;}
 cockpit.add(screen);
}
const mapImage=new Image();
function panelDraw(a,b,c,d){
 const speed=Math.round(f.airspeed*1.94384),alt=Math.round(f.altitude*3.28084),deg=(f.heading%360+360)%360;
 const green='#99f5af',gold='#f8c56c',pale='#ccf6f0';
 for(let g of [a,b,c]){g.fillStyle='#071415';g.fillRect(0,0,384,384);g.textAlign='center';g.fillStyle=pale;g.font='bold 16px monospace';}
 let line=(g,x,y,z,w)=>{g.beginPath();g.moveTo(x,y);g.lineTo(z,w);g.stroke();};
 a.fillText('BAY    /    SFO     MAP     10 NM',192,24);
 if(mapImage.naturalWidth){
  a.save();a.translate(192,214);a.rotate(-f.yaw);a.drawImage(mapImage,-(36864+plane.position.x)*.016,-(36864+plane.position.z)*.016,1310.72,1310.72);a.restore();
  a.fillStyle='#0d1e22';a.fillRect(0,0,384,37);a.fillStyle='#99f5b9';a.font='bold 19px monospace';a.fillText('MAP    10 NM   •   SF BAY',192,27);
  a.fillStyle=green;a.font='bold 20px monospace';a.fillText('▲',192,214);
 }
 a.strokeStyle='#c4ddad77';a.lineWidth=2;
 for(let s of [68,148]){a.beginPath();a.arc(192,212,s,0,TAU);a.stroke();}
 b.save();b.translate(192,192);b.rotate(f.bank+f.spin*TAU*f.spinTimer/1.46);b.translate(0,244*clamp(f.pitch,-1.5,1.5));b.fillStyle='#266e94';b.fillRect(-620,-880,1240,890);b.fillStyle='#654935';b.fillRect(-620,0,1240,890);b.strokeStyle='white';b.lineWidth=3;
 for(let y=-180;y<=180;y+=30)line(b,y?-25:-390,y,y?25:390,y);
 b.restore();b.fillStyle='#09151b';b.fillRect(145,8,94,37);b.fillStyle=green;b.font='bold 25px monospace';b.fillText(Math.round(deg)+'°',192,34);
 b.fillStyle=pale;b.font='bold 17px monospace';b.fillText('IAS',55,157);b.fillText('ALT',329,157);b.font='bold 25px monospace';
 b.strokeStyle=gold;b.lineWidth=4;line(b,122,192,163,192);line(b,221,192,262,192);
 for(let [x,val] of [[55,speed],[329,alt]]){
  b.fillStyle='#0b1219';b.fillRect(x-46,176,92,32);b.fillStyle=green;b.fillText(String(val),x,199);
 }
 c.fillText('POWER   1      |      POWER   2',192,25);
 for(let x of [99,285]){
  c.strokeStyle='#57746d';c.lineWidth=15;c.beginPath();c.arc(x,127,65,.74*PI,2.21*PI);c.stroke();
  c.strokeStyle=green;c.lineWidth=11;c.beginPath();c.arc(x,127,65,.74*PI,(.74+f.thrust*1.47)*PI);c.stroke();
  c.fillStyle=pale;c.font='bold 31px monospace';c.fillText(String(Math.round(f.thrust*100)),x,139);
  c.font='bold 18px monospace';c.fillStyle=gold;c.fillText('RPM %',x,193);
  c.fillStyle=green;for(let k=0;k<16;k++){c.fillRect(x-45,242+k*6,75,3);}
 }
 d.clearRect(0,0,768,768);d.lineWidth=3.45;d.fillStyle=d.strokeStyle='#d9ffe5';d.font='bold 32px monospace';d.textAlign='center';
 d.save();d.translate(384,342);d.rotate(f.bank+f.spin*TAU*f.spinTimer/1.46);
 for(let i=-9;i<=9;i++){
  const y=1650*(f.pitch-i*5*rad);
  if(abs(y)>201)continue;
  for(let s of sides){let w=i===0?206:118;if(i<0)d.setLineDash([19,7]);else d.setLineDash([]);line(d,s*49,y,s*w,y);line(d,s*w,y,s*w,y+Math.sign(i)*12);}
 }
 d.restore();d.strokeRect(57,290,114,48);d.strokeRect(563,290,141,48);d.fillText(String(speed),114,323);d.fillText(String(alt),636,323);d.fillText(String(Math.round(deg)).padStart(3,'0'),384,105);
 for(let i=-9;i<=9;i++){
  let x=384+(i*5+Math.round(deg/5)*5-deg)*5.;
  if(abs(x-384)>44)line(d,x,102,x,102+(i%3?13:22));
 }
 d.font='bold 25px monospace';d.fillText(f.g.toFixed(1)+' G',115,521);d.fillText('AGL '+String(Math.floor(f.near*3.28)),614,521);
 d.fillText('KTS',111,278);d.fillText('FT',636,278);
 d.beginPath();d.arc(384,342,17,0,TAU);d.stroke();line(d,342,342,367,342);line(d,401,342,426,342);line(d,384,304,384,325);
 for(let [,t] of panels)t.needsUpdate=true;
}
let timer=-1;
function labels(){
 // Backlit legends on a separate film
 const art=document.createElement('canvas');art.width=2048;art.height=256;const g=art.getContext('2d');
 g.fillStyle='#121614';g.fillRect(0,0,2048,256);
 g.font='bold 32px monospace';g.fillStyle='#c9d0c9';g.textAlign='center';
 const keys=['DIM','BRT','DAY','L','R','RNG','VAR','DISP','SET','NAV','ALT','SYS','TRK','FT','UP','DN','ON','MAP','OFF'];
 for(let k=0;k<19;k++){
  const x=1024+(k-9)*101;
  g.fillStyle=k%4===2?'#90e2aa':'#c5c7bc';g.fillText(keys[k],x,51);
  g.fillStyle='#151818';g.fillRect(x-34,73,68,56);g.strokeStyle='#c1c1b6';g.lineWidth=2;g.strokeRect(x-37,70,74,62);
  g.fillStyle=k%4===2?'#75ce94':'#3d5249';g.fillRect(x-31,76,62,50);
 }
 g.fillStyle='#c7ccc2';g.fillText('◀   DISPLAY   ▶',413,202);g.fillText('NAVIGATION',1024,202);g.fillText('F-22A    //    179',1622,202);
 const t=new T.CanvasTexture(art);
 const tag=material(glassVert,`varying vec2 st;uniform sampler2D ink;void main(){vec3 a=texture(ink,st).rgb;gl_FragColor=vec4(a*a*.44+vec3(.004,.01,.018),1.);}`,{ink:uniform(t)});
 const face=new T.Mesh(new T.PlaneGeometry(.437,.046),tag);face.position.set(0,-.267,-.64);face.layers.set(1);cockpit.add(face);
}
export function setupCabin(){
 hardware();labels();for(let i=0;i<4;i++)createPanel(i);
 mapImage.src='./assets/chart.jpg';cockpit.visible=false;scene.add(cockpit);
}
export function moveCabin(){
 const pilot=f.view===1;
 if(cockpit.visible!==pilot)document.body.classList.toggle('pilot',pilot);
 cockpit.visible=pilot;
 if(!pilot)return;
 cockpit.position.set(0,.846,-6.35).applyQuaternion(plane.quaternion).add(plane.position);cockpit.quaternion.copy(plane.quaternion);
 if(timer<f.simTime){panelDraw(...panels.map(x=>x[0]));timer=f.simTime+.026;}
}
