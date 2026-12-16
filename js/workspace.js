import { quality } from './intelligence.js';
import { fmtDuration } from './dashboard.js';
import { loadHistory, writeHistory, normalizeSession, aggregate, toCsv } from './history.js';

export function initWorkspace(app, doc = document, win = window) {
  const $ = id => doc.getElementById(id);
  const listen = (id, event, fn) => $(id).addEventListener(event, fn);
  const set = (id, value) => { $(id).textContent = value; };
  const labels = {live:'Live monitor',history:'Analytics',coach:'Posture coach',settings:'Settings',overview:'Overview',assessment:'Ergonomics',exercise:'Exercise studio',demo:'Examiner demo',technical:'System diagnostics'};
  let view = 'live';
  function navigate(next, updateHash = true) {
    if (!Object.hasOwn(labels, next)) next = 'live';
    view = next;
    for (const key of Object.keys(labels)) $(`view-${key}`).hidden = key !== next;
    for (const b of doc.querySelectorAll('[data-view]')) { const active = b.dataset.view===next; b.classList.toggle('active',active); b.setAttribute('aria-current',active?'page':'false'); }
    set('page-title',labels[next]);
    if (updateHash && win.location.hash !== `#${next}`) { try { win.history.replaceState(null,'',`#${next}`); } catch { /* navigation works even with restricted history */ } }
    win.scrollTo(0,0);
    if (next==='history') renderHistory();
    if (next==='coach') refresh();
    win.requestAnimationFrame(()=>win.dispatchEvent(new Event('resize')));
  }
  let storage;
  try {storage=win.localStorage;} catch {storage=null;}
  const loaded=loadHistory(storage);
  let records=loaded.records;
  const persist = next => { if (!writeHistory(storage,next)) {set('storage-status','Browser storage is unavailable or full. No changes were saved.');return false;} records=next;set('storage-status','Stored in this browser only. Up to 500 completed sessions are retained.');return true; };
  const pct = n => n == null ? '—' : `${Math.round(n)}%`;
  function node(tag, content, cls) {const e=doc.createElement(tag);if(content!==undefined)e.textContent=content;if(cls)e.className=cls;return e;}
  function renderHistory(){
    const total=aggregate(records);set('history-count',records.length);set('history-time',fmtDuration(total.monitoringMs));set('history-score',pct(quality(total)));set('history-alerts',total.alerts);
    $('history-table').hidden=!records.length;$('history-empty').hidden=!!records.length;
    for (const id of ['download-csv','print-report','clear-history']) $(id).disabled=!records.length;
    const body=$('history-body');body.replaceChildren();
    for(const r of records){const row=node('tr');for(const v of [new Date(r.endedAt).toLocaleString(),fmtDuration(r.monitoringMs),fmtDuration(r.goodMs),fmtDuration(r.warningMs),fmtDuration(r.badMs),pct(quality(r)),r.alerts])row.append(node('td',v));
      const td=node('td'),details=node('button','Details','button button-quiet'),button=node('button','Delete','button button-quiet');details.type='button';details.addEventListener('click',()=>{const dialog=$('session-detail');$('session-detail-title').textContent=`Session · ${new Date(r.endedAt).toLocaleString()}`;const list=$('session-detail-body');list.replaceChildren();for(const text of [`Quality: ${pct(quality(r))}`,`Tracking lost: ${fmtDuration(r.lostMs)}`,`Uncalibrated: ${fmtDuration(r.uncalibratedMs)}`,`Best good streak: ${fmtDuration(r.bestStreak)}`,`Completed movement breaks: ${r.breaks||0}`,...(r.events||[]).map(e=>`${fmtDuration(e.alertMs)} · ${e.key} · ${e.outcome}${e.responseMs==null?'':` · ${(e.responseMs/1000).toFixed(1)} s`}`)])list.append(node('p',text,'event-row'));dialog.showModal();});td.append(details);button.type='button';button.setAttribute('aria-label',`Delete session from ${new Date(r.endedAt).toLocaleString()}`);button.addEventListener('click',()=>{if(win.confirm('Delete this saved session?')&&persist(records.filter(x=>x.id!==r.id)))renderHistory();});td.append(button);row.append(td);body.append(row);}
    const chart=$('trend-chart');chart.replaceChildren();
    if(!records.length){chart.append(node('div','Your chart will appear here after your first saved session.','empty-state'));return;}
    for(const r of records.slice(0,7).reverse()){const col=node('div',undefined,'trend-col'),wrap=node('div',undefined,'trend-bar-wrap'),bar=node('div',undefined,'trend-bar');bar.style.height=`${quality(r)??0}%`;wrap.append(bar);col.append(node('strong',pct(quality(r))),wrap,node('span',new Date(r.endedAt).toLocaleDateString(undefined,{month:'short',day:'numeric'})));col.title=`${new Date(r.endedAt).toLocaleString()}: ${pct(quality(r))}`;chart.append(col);}
  }
  if(!loaded.ok)set('storage-status','Browser storage could not be read.');
  listen('save-session','click',()=>{
    const snap=app.session.snapshot();if(snap.monitoringMs<=0){set('save-message','Start monitoring before saving a session.');return;}
    app.behavior.interrupt();
    const r=normalizeSession({...snap,...app.behavior.snapshot(),id:win.crypto?.randomUUID?.()||`${Date.now()}-${performance.now()}`,endedAt:Date.now()});
    if(!persist([r,...records].slice(0,500))){set('save-message','Could not save. Your current session has been kept.');return;}
    app.stopCamera();app.session.reset();app.behavior.reset();app.dashboard.renderSession(app.session.snapshot());set('save-message','Session saved successfully.');renderHistory();
  });
  listen('quick-stop','click',()=>app.stopCamera());
  $('reset-session').addEventListener('click',e=>{if(app.session.snapshot().monitoringMs>0&&!win.confirm('Discard the current unsaved session?')){e.stopImmediatePropagation();e.preventDefault();}},true);
  listen('reset-session','click',()=>set('save-message','Session reset. Unsaved measurements were discarded.'));
  listen('session-detail-close','click',()=>$('session-detail').close());
  listen('clear-history','click',()=>{if(win.confirm('Delete all saved sessions from this browser?')&&persist([]))renderHistory();});
  listen('download-csv','click',()=>{const url=URL.createObjectURL(new Blob([toCsv(records)],{type:'text/csv;charset=utf-8'}));const a=node('a');a.href=url;a.download='posturevision-sessions.csv';doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);});
  listen('print-report','click',()=>win.print());
  for(const b of doc.querySelectorAll('[data-view], [data-go]')) b.addEventListener('click',()=>navigate(b.dataset.view||b.dataset.go));
  listen('hero-start','click',()=>{navigate('live'); $('start-camera').click();});
  doc.querySelector('.brand').addEventListener('click',e=>{e.preventDefault();navigate('live');});
  win.addEventListener('hashchange',()=>navigate(win.location.hash.slice(1),false));
  function getPref(k){try{return storage.getItem(`postureVision.pref.${k}`);}catch{return null;}}
  function putPref(k,v){try{storage.setItem(`postureVision.pref.${k}`,v);}catch{}}
  function applyTheme(dark){doc.documentElement.classList.toggle('dark',dark);set('theme-switch',dark?'Light mode':'Dark mode');}
  applyTheme(getPref('dark')!=='0');listen('theme-switch','click',()=>{const dark=!doc.documentElement.classList.contains('dark');applyTheme(dark);putPref('dark',dark?'1':'0');});
  for(const id of ['threshold','alert-delay']){const pref=getPref(id);if(pref!==null && Number.isFinite(Number(pref))){$(id).value=pref;$(id).dispatchEvent(new Event('input'));}listen(id,'input',()=>putPref(id,$(id).value));}
  const speech=win.speechSynthesis;
  $('voice-toggle').checked=getPref('voice')==='1';if(!speech){$('voice-toggle').checked=false;$('voice-toggle').disabled=true;}
  listen('voice-toggle','change',()=>{putPref('voice',$('voice-toggle').checked?'1':'0');if(!$('voice-toggle').checked)speech?.cancel();});
  let lastAlerts=0;
  function speak(text){if(speech&&$('voice-toggle').checked&&typeof win.SpeechSynthesisUtterance==='function'){speech.cancel();speech.speak(new win.SpeechSynthesisUtterance(text));}}
  let deadline=0,remaining=25*60*1000,breakDue=false;
  listen('break-complete','click',()=>{if(!breakDue){set('break-message','Start a reminder first; completion is available when the timer ends.');return;}breakDue=false;app.behavior.breaks++;$('break-complete').disabled=true;set('break-message','Movement break marked complete (self-reported).');});
  function timerDuration(){return Math.min(120,Math.max(1,Number($('break-minutes').value)||25))*60000;}
  function renderTimer(){set('break-clock',fmtDuration(Math.ceil(remaining/1000)*1000));}
  listen('break-minutes','change',()=>{const ms=timerDuration();$('break-minutes').value=ms/60000;if(!deadline){remaining=ms;renderTimer();}});
  listen('break-start','click',()=>{if(deadline){remaining=Math.max(0,deadline-Date.now());deadline=0;set('break-start','Resume timer');set('break-message','Timer paused.');}else{if(remaining<=0)remaining=timerDuration();deadline=Date.now()+remaining;set('break-start','Pause timer');set('break-message','Reminder running. Keep this page open.');}renderTimer();});
  listen('break-reset','click',()=>{deadline=0;remaining=timerDuration();set('break-start','Start timer');set('break-message','Timer reset.');renderTimer();});
  function refresh(){
    const s=app.session.snapshot();$('save-session').disabled=s.monitoringMs<=0; $('quick-stop').hidden=!app.state.running; $('hero-start').hidden=app.state.running; $('hero-start').disabled=app.state.starting;
    const title=$('status-title').textContent,detail=$('status-suggestion').textContent||$('status-description').textContent;
    set('coach-title',title);set('coach-detail',detail);
    if(s.alerts>lastAlerts)speak($('status-suggestion').textContent||'Check your sitting posture.');lastAlerts=s.alerts;
    if(deadline){remaining=Math.max(0,deadline-Date.now());renderTimer();if(!remaining){deadline=0;set('break-start','Start timer');breakDue=true;$('break-complete').disabled=false;set('break-message','Time for a movement break. Stand or change position if comfortable.');speak('Time for a movement break.');app.audio.testBeep().catch(()=>{});}}
  }
  renderHistory();navigate(win.location.hash.slice(1)||'overview',false);refresh();win.setInterval(refresh,500);
  return {navigate,records:()=>records,refresh:renderHistory};
}
