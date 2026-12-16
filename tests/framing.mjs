import { assessFraming, FramingTracker } from '../js/framing.js';
import { test, section, eq, assert } from './harness.mjs';
import { makeBody } from './synth.mjs';

const frame=()=>makeBody({hipsVisible:false}).norm;
const patch=(lm,i,changes)=>{lm[i]={...lm[i],...changes};};
export async function run(){
  section('Camera positioning guide');
  test('normal upper-body frame succeeds even when hips are hidden',()=>{
    const r=assessFraming(frame());eq(r.code,'READY');assert(r.head&&r.shoulders&&r.centered);
  });
  test('no person and malformed landmark arrays never produce green status',()=>{
    eq(assessFraming(null).code,'NO_PERSON');eq(assessFraming([]).code,'NO_PERSON');
  });
  test('missing or out-of-frame shoulders request repositioning',()=>{
    const lm=frame();patch(lm,11,{x:-.01,visibility:1});
    const r=assessFraming(lm);eq(r.code,'SHOULDERS');eq(r.shoulders,false);
  });
  test('unreliable ears and nose request clearer head visibility',()=>{
    const lm=frame();for(const i of [0,7,8])patch(lm,i,{visibility:0.1});
    eq(assessFraming(lm).code,'HEAD');
  });
  test('a valid diagonal view with one visible ear is allowed',()=>{
    const lm=makeBody({yaw:50,hipsVisible:false,earVis:[.9,.1]}).norm;
    eq(assessFraming(lm).code,'READY');
  });
  test('head near top boundary and shoulders near bottom have different guidance',()=>{
    let lm=frame();for(const i of [0,7,8])patch(lm,i,{y:.08});eq(assessFraming(lm).code,'HIGH');
    lm=frame();for(const i of [11,12])patch(lm,i,{y:.93});eq(assessFraming(lm).code,'LOW');
  });
  test('tight shoulder framing and off-center framing are distinguished',()=>{
    let lm=frame();patch(lm,11,{x:.95});eq(assessFraming(lm).code,'TIGHT');
    lm=frame();for(const i of [0,7,8,11,12])patch(lm,i,{x:lm[i].x*.6+.4});
    eq(assessFraming(lm).code,'CENTER');
  });
  test('small apparent upper body prompts closer framing, not a distance claim',()=>{
    const lm=frame();for(const i of [0,7,8,11,12])patch(lm,i,{x:.5+(lm[i].x-.5)*.3,y:.5+(lm[i].y-.5)*.3});
    eq(assessFraming(lm).code,'SMALL');
  });
  test('debounce suppresses transient landmark flicker and reset clears stale checks',()=>{
    const g=new FramingTracker(350),good=frame();
    eq(g.update(good,0).code,'CHECKING');
    eq(g.update(good,350).code,'READY');
    eq(g.update(null,400).code,'READY');
    eq(g.update(good,500).code,'READY');
    eq(g.update(null,600).code,'READY');
    eq(g.update(null,1000).code,'NO_PERSON');
    const r=g.reset('OFF');eq(r.code,'OFF');eq(r.head,null);
  });
}
