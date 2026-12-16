import { test, section, assert, eq, near } from './harness.mjs';
import { normalizeSession, aggregate, loadHistory, writeHistory, toCsv, HISTORY_KEY } from '../js/history.js';
const fakeStore = () => {const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};};
const sample=(id='a',good=1000,warning=500,bad=500)=>normalizeSession({id,endedAt:Date.UTC(2026,11,14),goodMs:good,warningMs:warning,badMs:bad,monitoringMs:5000,lostMs:3000,alerts:2});
export async function run(){
 section('Local history and reporting');
 test('session normalization separates good, warning and bad and excludes lost time',()=>{const s=sample();eq(s.percent,75);eq(s.warningMs,500);eq(s.lostMs,3000);});
 test('no classified tracking has no percentage',()=>eq(sample('b',0,0,0).percent,null));
 test('aggregate weights sessions by actual classified time',()=>{const a=aggregate([sample(),sample('b',1000,0,7000)]);near(a.percent,25,.01);eq(a.alerts,4);});
 test('history persists and reloads',()=>{const store=fakeStore();assert(writeHistory(store,[sample()]));const result=loadHistory(store);assert(result.ok);eq(result.records.length,1);eq(result.records[0].percent,75);});
 test('storage failure is reported, not silently treated as success',()=>{const store={getItem(){throw Error('blocked')},setItem(){throw Error('full')}};eq(loadHistory(store).ok,false);eq(writeHistory(store,[sample()]),false);});
 test('corrupt history is handled safely',()=>{const store=fakeStore();store.setItem(HISTORY_KEY,'bad json');eq(loadHistory(store).ok,false);eq(loadHistory(store).records.length,0);});
 test('CSV includes UTC date and real session measures',()=>{const csv=toCsv([sample()]);assert(csv.includes('2026-12-14T00:00:00.000Z,5.0,1.0,0.5,0.5,3.0,75.0,2'));});
 test('archive retention is limited to 500 sessions',()=>{const store=fakeStore();writeHistory(store,Array.from({length:520},(_,i)=>sample(String(i))));eq(loadHistory(store).records.length,500);});
}
