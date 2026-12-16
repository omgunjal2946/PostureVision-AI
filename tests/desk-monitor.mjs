/** Dependency-free integration check: core app + real dashboard with minimal DOM stubs.
 * Synthetic 33 point landmarks, no real webcam or rendered browser.
 */
import { createApp } from '../js/app.js';
import { ELEMENT_IDS } from '../js/dashboard.js';
import { makeBody } from './synth.mjs';
import { testAsync, section, assert, eq } from './harness.mjs';

export async function run(){
  section('Desk-camera monitoring');
  await testAsync('calibrate in view, correct forward head, recover, and never classify hidden hips', async()=>{
    const nodes=new Map();
    function element(id){
      if(nodes.has(id))return nodes.get(id);
      const callbacks={};
      const classes=new Set();
      const el={id,disabled:false,textContent:'',style:{},dataset:{},hidden:false,
        classList:{add(...s){s.forEach(x=>classes.add(x));},remove(...s){s.forEach(x=>classes.delete(x));},toggle(s,b){b?classes.add(s):classes.delete(s);},contains:s=>classes.has(s)},
        addEventListener(e,fn){(callbacks[e]??=[]).push(fn);},
        click(){if(!this.disabled)for(const fn of callbacks.click||[])fn({target:this});},
        closest(){return this;}
      };
      nodes.set(id,el);return el;
    }
    for(const id of ELEMENT_IDS)element(id);
    const doc={getElementById:element,title:'PostureVision',addEventListener(){}};
    let t=1000,reference=null;
    const detector={ready:false,async init(){this.ready=true;},detect(){return null;},close(){}};
    const audio={state:'running',unlock(){},installAutoUnlock(){},async playAlert(){return {ok:true};}};
    const model={initModel(){},resetView(){},setPosture(p){this.pose=p;}};
    const app=createApp({doc,win:{addEventListener(){}},now:()=>t,detector,audio,
      camera:{async start(){},stop(){}},overlay:{draw(){},clear(){}},requestFrame:()=>1,cancelFrame(){},
      store:{load:()=>null,save:r=>{reference=r;},clear(){}},loadModel:async()=>model});
    await app.init();
    await app.startCamera();
    function feed(ms,options={}){
      const body=makeBody({yaw:0,hipsVisible:false,...options});
      for(let i=0;i<ms;i+=33){t+=33;app.processFrame({landmarks:body.norm,worldLandmarks:body.world},t);}
    }
    feed(400);eq(element('status-title').textContent,'CALIBRATION NEEDED');
    eq(element('framing-title').textContent,'Framing looks good');
    eq(element('framing-guide').dataset.tone,'good');
    assert(!element('live-calibrate').disabled);
    element('live-calibrate').click();feed(1700);
    assert(reference,'reference saved from desk camera');
    eq(element('status-title').textContent,'GOOD POSTURE');
    eq(element('current-forward').textContent,'N/A');
    feed(2200,{neckForward:30});
    eq(element('status-title').textContent,'INCORRECT POSTURE');
    assert(element('status-suggestion').textContent.includes('bring your head back'));
    eq(model.pose.forward,null);
    feed(2200,{shoulderRoll:24});
    assert(element('status-description').textContent.includes('shoulders are uneven'));
    assert(element('status-suggestion').textContent.includes('level position'));
    feed(2500);
    eq(element('status-title').textContent,'GOOD POSTURE');
    // The framing helper must recognize loss of tracking without inventing measurements.
    for(let i=0;i<18;i++){t+=33;app.processFrame(null,t);}
    eq(element('framing-title').textContent,'No person detected');
    feed(600);eq(element('framing-title').textContent,'Framing looks good');
    app.stopCamera();
    eq(element('framing-title').textContent,'Camera positioning guide');
    eq(element('framing-head').dataset.check,'pending');
    eq(element('status-title').textContent,'CAMERA STOPPED');
    assert(element('live-calibrate').disabled);
  });
}
