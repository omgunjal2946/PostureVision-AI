import { run as framing } from './framing.mjs';
import { run as workspace } from './workspace.mjs';
import { run as intelligence } from './intelligence.mjs';
import { summary } from './harness.mjs';
import { run as unit } from './unit.mjs';
import { run as integration } from './integration.mjs';
import { run as static_ } from './static.mjs';
import { run as history } from './history.mjs';
import { run as model } from './model.mjs';

// Capture console errors/warnings: only the ones the tests deliberately provoke are allowed.
const EXPECTED = [/NotAllowedError/, /Audio alert failed/, /Audio unlock failed/];
const unexpected = [];
for (const level of ['error', 'warn']) {
  console[level] = (...args) => { const text = args.map((a) => a?.stack || String(a)).join(' '); if (!EXPECTED.some((r) => r.test(text))) unexpected.push(text.split('\n')[0]); };
}
console.log('PostureVision test-suite');
await unit();
await static_();
await history();
await intelligence();
await framing();
await workspace();
await integration();
await model();
console.log(`\nUnexpected console errors/warnings from the app: ${unexpected.length}`);
unexpected.forEach((u) => console.log('   !', u));
if (unexpected.length) process.exitCode = 1;
summary();
