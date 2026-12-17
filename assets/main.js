import {streets} from "./streets.js";
import {setupCabin,moveCabin} from "./cabin.js";
import {condensation} from "./vapor.js";
import {aircraft} from './jet.js';
import {foliage,plantShadow} from './cover.js';
import {bay} from './bay.js';
import {landmarks} from './landmarks.js';
import {city} from './city.js';
import {goldenGate} from './gate.js';
import {bake,draw,resize,loadSky,progress} from './pipeline.js';
import {ocean} from './ocean.js';
import {boats,moveShips} from './traffic.js';
import {land} from './land.js';
import {advance,elevationData,flight as f} from './flight.js';
import {ui,readInput,controls} from './hud.js';
const jobs=[aircraft(),foliage(),city(),land(),ocean(),loadSky(),elevationData(),streets()];
goldenGate();bay();landmarks();boats();setupCabin();
await Promise.all(jobs);
progress(.86);
resize();
window.addEventListener('resize',resize);
bake(plantShadow);advance(0);controls();progress(.95);
let frame=0,prev=0;
function step(t){
 const sec=t*.001;
 let dt=frame<=1?0:Math.max(0,Math.min(.085,sec-prev));prev=sec;
 readInput();advance(dt);
 moveCabin();condensation();moveShips(f.simTime+4);
 draw(f.simTime,f.warp);
 ui(sec);
 window.__SCENE_STATE__={frame:++frame,t:performance.now()*.001};
 if(frame===1){progress(1);const screen=document.getElementById('loader');screen.style.opacity='0';setTimeout(()=>screen.remove(),690);}
 requestAnimationFrame(step);
}
requestAnimationFrame(step);

