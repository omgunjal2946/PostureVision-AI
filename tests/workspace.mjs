/** Integration of actual navigation and analytics logic with strict DOM IDs from index.html.
 * No rendered browser or webcam is implied by this test. */
import fs from 'node:fs';
import { initWorkspace } from '../js/workspace.js';
import { initAdvanced } from '../js/advanced.js';
import { SessionStats } from '../js/session.js';
import { BehaviorTracker } from '../js/intelligence.js';
import { test, section, assert, eq } from './harness.mjs';

export async function run(){
  section('Three-page workspace');
  test('only real pages initialize, old demo route redirects, save and analytics work',()=>{
    const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
    const nodes=new Map(),listeners=new Map(),timers=[];
    const el=()=>({textContent:'',hidden:false,disabled:false,style:{},dataset:{},children:[],
      classList:{toggle(){},remove(){},contains(c){return c==='hidden';}},
      addEventListener(event,fn){(this.handlers??={})[event]=fn;},
      click(){this.handlers?.click?.({target:this});},
      append(...n){this.children.push(...n);},replaceChildren(){this.children=[];},setAttribute(){},
    });
    for(const m of html.matchAll(/\sid="([^"]+)"/g))nodes.set(m[1],el());
    const nav=[...html.matchAll(/data-view="([^"]+)"/g)].map(m=>({...el(),dataset:{view:m[1]}}));
    const filters=[...html.matchAll(/data-days="([^"]+)"/g)].map(m=>({...el(),dataset:{days:m[1]}}));
    const memory=new Map(), location={hash:'#demo'};
    const doc={getElementById:id=>nodes.get(id)||null,createElement:el,querySelector:s=>el(),
      querySelectorAll:s=>s==='[data-days]'?filters:s.includes('[data-view]')?nav:[],documentElement:el()};
    const win={location,history:{replaceState(_a,_b,h){location.hash=h;}},scrollTo(){},requestAnimationFrame(){},
      setInterval(fn){timers.push(fn);},addEventListener(e,fn){listeners.set(e,fn);},
      localStorage:{getItem:k=>memory.get(k)||null,setItem(k,v){memory.set(k,v);}},confirm:()=>true};
    const app={state:{running:false},session:new SessionStats(),behavior:new BehaviorTracker(),dashboard:{renderSession(){}},stopCamera(){},modelView(){},modelReference(){}};
    const w=initWorkspace(app,doc,win);initAdvanced(app,w,doc,win);
    eq(location.hash,'#live');assert(!nodes.get('view-live').hidden);
    nav.find(n=>n.dataset.view==='settings').click();
    eq(nodes.get('page-title').textContent,'Settings');
    assert(nodes.get('view-live').hidden&&!nodes.get('view-settings').hidden);
    nav.find(n=>n.dataset.view==='history').click();eq(nodes.get('history-count').textContent,0);
    app.session.tick(0,'GOOD');app.session.tick(200,'GOOD');timers.forEach(fn=>fn());
    assert(!nodes.get('save-session').disabled);
    nodes.get('save-session').click();eq(w.records().length,1);eq(nodes.get('history-count').textContent,1);
    filters.find(n=>n.dataset.days==='30')?.click();eq(nodes.get('filter-label').textContent,'Last 30 days');
    nodes.get('clear-history').click();eq(w.records().length,0);
  });
}
