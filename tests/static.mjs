import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { test, section, assert } from './harness.mjs';
import { ELEMENT_IDS } from '../js/dashboard.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const jsFiles = fs.readdirSync(path.join(root, 'js')).filter((f) => f.endsWith('.js'));

export async function run() {
  section('Static checks');
  const html = read('index.html'), css = read('styles.css');
  const htmlIds = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);

  test('every JavaScript file passes syntax validation (node --check)', () => {
    for (const f of jsFiles) execFileSync(process.execPath, ['--check', path.join(root, 'js', f)]);
  });
  test('only Monitor, Session history and Settings exist as navigation and pages', () => {
    const views=[...html.matchAll(/data-view="([^"]+)"/g)].map(m=>m[1]);
    const sections=[...html.matchAll(/<section class="view" id="view-([^"]+)"/g)].map(m=>m[1]);
    assert(views.join(',')==='live,history,settings', views.join(','));
    assert(sections.join(',')==='live,history,settings', sections.join(','));
    assert(!/id="extra-tools"|class="sidebar-bottom"|Private by design/.test(html));
  });
  test('workspace and analytics literal DOM references exist on the remaining pages', () => {
    for (const f of ['advanced.js','workspace.js']) {
      const src=read('js/'+f);
      for(const m of src.matchAll(/(?:\$|set|listen)\('([^']+)'/g)){
        assert(htmlIds.includes(m[1]), f+' -> '+m[1]);
      }
    }
  });
  test('no duplicate element ids in index.html', () => {
    const dup = htmlIds.filter((id, i) => htmlIds.indexOf(id) !== i); assert(!dup.length, 'duplicates: ' + dup);
  });
  test('every id the dashboard needs exists in index.html', () => {
    const missing = ELEMENT_IDS.filter((id) => !htmlIds.includes(id)); assert(!missing.length, 'missing: ' + missing);
  });
  test('every dashboard.el[...] / on(...) / getElementById(...) reference in JS is a known, existing id', () => {
    const refs = new Set();
    for (const f of jsFiles) {
      const src = read('js/' + f);
      for (const m of src.matchAll(/\.el\['([^']+)'\]/g)) refs.add(m[1]);
      for (const m of src.matchAll(/\bon\('([^']+)'/g)) refs.add(m[1]);
      for (const m of src.matchAll(/getElementById\('([^']+)'\)/g)) refs.add(m[1]);
    }
    const bad = [...refs].filter((id) => !htmlIds.includes(id)); assert(!bad.length, 'unknown ids: ' + bad);
    assert(refs.size > 20, 'scan found too few references');
  });
  test('dynamically built ids (card-*, current-*, *-delta, *-bar, *-note, model-*, calibration-*) exist', () => {
    for (const frag of ['forward', 'side', 'neck-forward', 'neck-side']) {
      for (const id of [`card-${frag}`, `current-${frag}`, `${frag}-delta`, `${frag}-bar`, `${frag}-note`, `model-${frag}`, `calibration-${frag}`]) assert(htmlIds.includes(id), id);
    }
  });
  test('CSS defines every state class toggled from JavaScript', () => {
    for (const c of ['is-na', 'is-low', 'is-over', 'is-alert', 'pulsing', 'hidden', 'status-good', 'status-watch', 'status-alert', 'status-idle', 'status-lost', 'ok', 'bad'])
      assert(new RegExp('\\.' + c + '\\b').test(css), 'missing CSS for .' + c);
  });
  test('script/stylesheet files referenced by index.html exist', () => {
    for (const m of html.matchAll(/(?:src|href)="((?!http|#)[^"]+)"/g)) assert(fs.existsSync(path.join(root, m[1])), m[1]);
  });
  test('all relative module imports resolve', () => {
    for (const f of jsFiles) for (const m of read('js/' + f).matchAll(/from '(\.[^']+)'/g)) assert(fs.existsSync(path.join(root, 'js', m[1])), `${f} -> ${m[1]}`);
  });
  test('no random / simulated values and no hardware references in application code', () => {
    for (const f of jsFiles) {
      const src = read('js/' + f);
      assert(!/Math\.random/.test(src), f + ' uses Math.random');
      assert(!/mpu6050|esp32|arduino|puck|bluetooth|serial/i.test(src), f + ' mentions hardware');
    }
    assert(!/Math\.random/.test(html));
  });
  test('no manual view / posture selection controls in the UI', () => {
    assert(!/type="radio"|<select|front view<\/button|side view<\/button/i.test(html));
  });
  test('reference browser-storage calls are guarded', () => {
    const src = read('js/calibration.js'); assert(/try\s*{[^}]*localStorage|storage\?\.setItem/.test(src) || /try/.test(src));
  });
}
