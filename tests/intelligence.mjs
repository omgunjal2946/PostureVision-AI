import { test, section, eq, near, assert } from './harness.mjs';
import { quality, analyze, BehaviorTracker, ArmCounter } from '../js/intelligence.js';
import { normalizeSession } from '../js/history.js';
export async function run(){
 section('Behavioral intelligence / V3');
 test('weighted quality excludes unknown time',()=>{eq(quality({goodMs:4000,warningMs:2000,badMs:2000,lostMs:99999}),62.5);eq(quality({goodMs:0,warningMs:0,badMs:0}),null);});
 test('repeat alerts form a single corrected episode',()=>{const b=new BehaviorTracker();const i=[{key:'neckForward',delta:20}];b.update(0,'GOOD');b.update(100,'INCORRECT',i,false,100);b.update(200,'INCORRECT',i,true,200);b.update(300,'INCORRECT',i,true,300);b.update(400,'GOOD',[],false,400);const s=b.snapshot();eq(s.events.length,1);eq(s.events[0].responseMs,200);eq(s.events[0].outcome,'corrected');eq(s.firstAlertMs,200);});
 test('tracking loss never counts as successful correction',()=>{const b=new BehaviorTracker();b.update(10,'INCORRECT',[{key:'side',delta:30}],true,10);b.update(100,'LOST');b.update(200,'GOOD');eq(b.snapshot().events[0].outcome,'interrupted');eq(b.snapshot().events[0].responseMs,null);});
 test('history aggregates weighted score and distinct alerts',()=>{const a=analyze([{goodMs:1000,warningMs:1000,badMs:2000,events:[{outcome:'corrected',responseMs:500},{outcome:'interrupted',responseMs:null}],deviations:{side:500,neckForward:900}}]);eq(a.score,37.5);eq(a.avg,500);eq(a.success,50);eq(a.ranked[0][0],'neckForward');});
 test('prediction requires three alerted sessions and uses median',()=>{const make=firstAlertMs=>({firstAlertMs});eq(analyze([make(200000),make(600000)]).predictAt,null);eq(analyze([make(500000),make(1000000),make(300000)]).predictAt,380000);});
 test('history normalizes event data and preserves hourly segments',()=>{const s=normalizeSession({id:'a',endedAt:10,goodMs:100,events:[{key:'side',outcome:'corrected',alertMs:5,responseMs:20}],segments:{8:{goodMs:50,warningMs:30,badMs:20}},firstAlertMs:5});eq(s.events[0].responseMs,20);eq(s.segments[8].warningMs,30);eq(s.firstAlertMs,5);});
 test('rolling score excludes tracking unavailable',()=>{const b=new BehaviorTracker();b.update(0,'GOOD');b.update(100,'GOOD');b.update(200,'WARNING');eq(b.snapshot().rolling,75);b.update(300,'LOST');eq(b.snapshot().rolling,null);});
 test('arm counter requires stable raised and lowered states',()=>{const c=new ArmCounter();const pose=y=>{const l=Array.from({length:33},()=>({x:.5,y:.5,visibility:1}));l[15].y=l[16].y=y;return l;};c.update(pose(.3),0);c.update(pose(.3),300);eq(c.reps,0);c.update(pose(.7),400);c.update(pose(.7),700);eq(c.reps,1);c.update(pose(.7),1000);eq(c.reps,1);});
 test('occluded wrists reset hold timer',()=>{const c=new ArmCounter();const l=Array.from({length:33},()=>({x:.5,y:.5,visibility:1}));l[15].y=l[16].y=.3;c.update(l,0);c.update(null,200);c.update(l,400);eq(c.phase,'lower');c.update(l,700);eq(c.phase,'raise');});
}
