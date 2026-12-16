// Deterministic, transparent behavioral analysis. All durations in milliseconds.
export const DEVIATIONS = {forward:'Torso forward',side:'Torso sideways',neckForward:'Neck forward',neckSide:'Neck sideways'};
export function quality(s) { const d=s.goodMs+s.warningMs+s.badMs; return d>0?100*(s.goodMs+.5*s.warningMs)/d:null; }
export class BehaviorTracker {
  constructor(){this.reset();}
  reset(){this.events=[];this.samples=[];this.episode=null;this.deviations={};this.last=null;this.startedAt=null;this.firstAlertMs=null;this.streak=0;this.bestStreak=0;this.breaks=0;this.segments={};}
  interrupt(){if(this.episode?.alertAt!=null)this.finish('interrupted',this.last?.t??this.episode.alertAt);this.episode=null;this.last=null;this.streak=0;}
  finish(outcome,t){const e=this.episode;if(!e)return;if(e.alertAt!=null&&this.events.length<1000)this.events.push({key:e.key,detectedMs:e.detectedMs,alertMs:e.alertMs,outcome,responseMs:outcome==='corrected'?Math.max(0,t-e.alertAt):null});this.episode=null;}
  update(t,kind,issues=[],fired=false,elapsed=0,wall=Date.now()){
    if(this.startedAt===null)this.startedAt=wall;
    const valid=['GOOD','WARNING','INCORRECT'].includes(kind),dt=this.last?Math.max(0,Math.min(250,t-this.last.t)):0;
    if(!valid){this.interrupt();return;}
    if(this.last&&t-this.last.t>1500)this.interrupt();
    if(kind==='GOOD'){this.streak+=dt;this.bestStreak=Math.max(this.bestStreak,this.streak);}else this.streak=0;
    const bucket=new Date(wall).getHours(),seg=this.segments[bucket]??={goodMs:0,warningMs:0,badMs:0};seg[kind==='GOOD'?'goodMs':kind==='WARNING'?'warningMs':'badMs']+=dt;
    if(kind==='INCORRECT'){
      for(const i of issues){if(DEVIATIONS[i.key])this.deviations[i.key]=(this.deviations[i.key]||0)+dt;}
      if(!this.episode)this.episode={key:issues[0]?.key||'unknown',detectedMs:elapsed,alertAt:null,alertMs:null};
      if(fired&&this.episode.alertAt===null){this.episode.alertAt=t;this.episode.alertMs=elapsed;this.firstAlertMs??=elapsed;}
    }else if(this.episode){this.finish('corrected',t);}
    this.last={t,kind};this.samples.push({t,kind,dt,max:Math.max(0,...issues.map(i=>Math.abs(i.delta)))});
    while(this.samples.length&&this.samples[0].t<t-60000)this.samples.shift();
  }
  snapshot(){const s={goodMs:0,warningMs:0,badMs:0};for(const x of this.samples)s[x.kind==='GOOD'?'goodMs':x.kind==='WARNING'?'warningMs':'badMs']+=x.dt;return {startedAt:this.startedAt,events:[...this.events,...(this.episode?.alertAt!=null?[{key:this.episode.key,detectedMs:this.episode.detectedMs,alertMs:this.episode.alertMs,outcome:'open',responseMs:null}]:[])],deviations:{...this.deviations},firstAlertMs:this.firstAlertMs,bestStreak:this.bestStreak,breaks:this.breaks,segments:structuredClone(this.segments),rolling:this.last?quality(s):null};}
}
export function analyze(records){
 const sums={goodMs:0,warningMs:0,badMs:0},dev={},hours={},events=[];let first=[];
 for(const r of records){for(const k in sums)sums[k]+=r[k]||0;for(const [k,v] of Object.entries(r.deviations||{}))if(DEVIATIONS[k])dev[k]=(dev[k]||0)+v;events.push(...(r.events||[]));if(Number.isFinite(r.firstAlertMs))first.push(r.firstAlertMs);for(const [h,v] of Object.entries(r.segments||{})){const s=hours[h]??={goodMs:0,warningMs:0,badMs:0};for(const k in s)s[k]+=v[k]||0;}}
 const corrected=events.filter(e=>e.outcome==='corrected'&&Number.isFinite(e.responseMs)),avg=corrected.length?corrected.reduce((s,e)=>s+e.responseMs,0)/corrected.length:null;
 first.sort((a,b)=>a-b);const median=first.length?(first[Math.floor((first.length-1)/2)]+first[Math.ceil((first.length-1)/2)])/2:null;
 const ranked=Object.entries(dev).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]);
 return {score:quality(sums),ranked,events,avg,corrected:corrected.length,success:events.length?100*corrected.length/events.length:null,firstCount:first.length,median,predictAt:first.length>=3?Math.max(0,median-120000):null,hours:Object.fromEntries(Object.entries(hours).map(([h,v])=>[h,quality(v)]))};
}
export class ArmCounter {
 constructor(){this.reset();} reset(){this.reps=0;this.phase='lower';this.since=null;}
 update(lm,t){const p=[11,12,15,16].map(i=>lm?.[i]);if(p.some(x=>!x||!Number.isFinite(x.visibility)||x.visibility<.6||x.x<0||x.x>1||x.y<0||x.y>1)){this.since=null;return 'Show shoulders and both wrists';}const [ls,rs,lw,rw]=p;const raised=lw.y<ls.y-.035&&rw.y<rs.y-.035,lowered=lw.y>ls.y+.07&&rw.y>rs.y+.07;const match=this.phase==='lower'?raised:lowered;if(!match){this.since=null;return this.phase==='lower'?'Raise both hands to a comfortable height above shoulders':'Lower both hands';}this.since??=t;if(t-this.since>=300){this.since=null;if(this.phase==='lower')this.phase='raise';else{this.phase='lower';this.reps++;}}return this.phase==='lower'?'Raise both hands':'Lower both hands';}
}
