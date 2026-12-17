// Low rumble, broad rushing air and faint high harmonics. Nothing starts until take-over.
let ctx,volume,rumble,jet,air,core,whine,edge,wind;
export let muted=false;
export function sound(){
 if(muted)return;
 if(ctx){if(ctx.state==='suspended')ctx.resume().catch(()=>{});return;}
 if(!window.AudioContext)return;
 try{
  const a=new AudioContext();
  const gain=(value,parent)=>{let g=a.createGain();g.gain.value=value;g.connect(parent);return g;};
  volume=gain(.0001,a.destination);
  const turbulence=a.createBuffer(2,a.sampleRate*3,a.sampleRate);
  for(let j=0;j<2;j++){
   const w=turbulence.getChannelData(j);
   for(let i=0;i<w.length;i++)w[i]=Math.random()*2-1;
  }
  function noise(type,hz,q,level,offset){
   const f=a.createBiquadFilter();f.type=type;f.frequency.value=hz;f.Q.value=q;
   const src=a.createBufferSource();src.buffer=turbulence;src.loop=true;
   const g=gain(level,volume);src.connect(f);f.connect(g);src.start(0,offset);
   return {f:f.frequency,g:g.gain,rate:src.playbackRate};
  }
  rumble=noise('lowpass',125,4.3,.74,0);
  jet=noise('lowpass',470,.35,.8,1.4);
  wind=noise('bandpass',1060,.49,.24,.45);
  air=noise('bandpass',5480,.6,.08,2.15);
  function harmonic(hz,value){const s=a.createOscillator();s.frequency.value=hz;const g=gain(value,volume);s.connect(g);s.start();return s.frequency;}
  whine=harmonic(360,.0107);edge=harmonic(718,.0036);core=harmonic(48,.016);
  ctx=a;if(ctx.state==='suspended')ctx.resume().catch(()=>{});
 }catch{}
}
export function toggleSound(){
 muted=!muted;document.body.classList.toggle('muted',muted);
 if(!muted)sound();
}
export function updateSound(f){
 if(!ctx)return;
 const k=f.thrust,b=f.burn,s=f.airspeed/200,a=ctx.currentTime;
 const set=(param,value,sec=.14)=>param.setTargetAtTime(value,a,sec);
 set(volume.gain,muted||f.paused||f.crash||!f.live?0:(f.view===1?.155:.269),muted?.036:.123);
 set(rumble.f,97+43*k+36*b);set(rumble.g,.52+.26*b+Math.sin(a*8)*.028);
 set(jet.f,256+k*226+108*b);set(jet.g,.42+.461*k+b*.13);set(jet.rate,.82+.24*b);
 set(air.g,.047+.044*k+.074*b);
 set(wind.f,480+s*480+f.g*50);set(wind.g,.06+s*.11+.018*f.g);
 set(whine,231+201*k+49*b,.45);set(edge,451+422*k+95*b,.35);set(core,36+28*k,.22);
}
