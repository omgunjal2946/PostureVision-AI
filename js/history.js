// Local-only storage. No webcam images or video are persisted.
export const HISTORY_KEY = 'postureVision.sessions.v1';
export const MAX_SESSIONS = 500;
const count = n => Number.isFinite(n) && n >= 0 ? n : 0;
export function normalizeSession(s) {
  if (!s || typeof s.id !== 'string' || !Number.isFinite(s.endedAt)) return null;
  const goodMs = count(s.goodMs), warningMs = count(s.warningMs), badMs = count(s.badMs);
  const classified = goodMs + warningMs + badMs;
  const events=Array.isArray(s.events)?s.events.slice(0,1000).filter(e=>e&&['corrected','interrupted','open'].includes(e.outcome)).map(e=>({key:String(e.key||'unknown').slice(0,30),detectedMs:count(e.detectedMs),alertMs:count(e.alertMs),outcome:e.outcome,responseMs:Number.isFinite(e.responseMs)?count(e.responseMs):null})):[];
  const deviations=Object.fromEntries(['forward','side','neckForward','neckSide'].map(k=>[k,count(s.deviations?.[k])]));
  const segments={};for(let h=0;h<24;h++){const v=s.segments?.[h];if(v)segments[h]={goodMs:count(v.goodMs),warningMs:count(v.warningMs),badMs:count(v.badMs)};}
  return {events,deviations,segments,startedAt:Number.isFinite(s.startedAt)?s.startedAt:null,firstAlertMs:Number.isFinite(s.firstAlertMs)?count(s.firstAlertMs):null,bestStreak:count(s.bestStreak),breaks:count(s.breaks),id: s.id, endedAt: s.endedAt, monitoringMs: count(s.monitoringMs), goodMs, warningMs, badMs,
    lostMs: count(s.lostMs), uncalibratedMs:count(s.uncalibratedMs), alerts: count(s.alerts), percent: classified ? (goodMs + warningMs) / classified * 100 : null};
}
export function loadHistory(storage) {
  try { const a = JSON.parse(storage.getItem(HISTORY_KEY) || '[]'); return {ok: true, records: Array.isArray(a) ? a.map(normalizeSession).filter(Boolean).sort((a,b)=>b.endedAt-a.endedAt).slice(0,MAX_SESSIONS) : []}; }
  catch { return {ok: false, records: []}; }
}
export function writeHistory(storage, records) {
  try { storage.setItem(HISTORY_KEY, JSON.stringify(records.slice(0, MAX_SESSIONS))); return true; }
  catch { return false; }
}
export function aggregate(records) {
  const sum = records.reduce((a,s)=>({monitoringMs:a.monitoringMs+s.monitoringMs, goodMs:a.goodMs+s.goodMs, warningMs:a.warningMs+s.warningMs, badMs:a.badMs+s.badMs, alerts:a.alerts+s.alerts}),{monitoringMs:0,goodMs:0,warningMs:0,badMs:0,alerts:0});
  const total = sum.goodMs+sum.warningMs+sum.badMs;
  return {...sum, percent:total ? 100*(sum.goodMs+sum.warningMs)/total : null};
}
export function toCsv(records) {
  const header = 'Ended at (UTC),Monitoring seconds,Good seconds,Warning seconds,Incorrect seconds,Tracking lost seconds,Acceptable percentage,Alerts,Quality score';
  return [header,...records.map(s=>[new Date(s.endedAt).toISOString(),(s.monitoringMs/1000).toFixed(1),(s.goodMs/1000).toFixed(1),(s.warningMs/1000).toFixed(1),(s.badMs/1000).toFixed(1),(s.lostMs/1000).toFixed(1),s.percent==null?'':s.percent.toFixed(1),s.alerts,(s.goodMs+s.warningMs+s.badMs)?(100*(s.goodMs+.5*s.warningMs)/(s.goodMs+s.warningMs+s.badMs)).toFixed(1):''].join(','))].join('\r\n');
}
