// Tiny test harness (no framework needed).
let passed = 0, failed = 0;
const failures = [];
export function test(name, fn) {
  try { const r = fn(); if (r instanceof Promise) throw new Error('use testAsync for async tests'); passed++; console.log(`  ✓ ${name}`); }
  catch (e) { failed++; failures.push(name); console.log(`  ✗ ${name}\n      ${e.message}`); }
}
export async function testAsync(name, fn) {
  try { await fn(); passed++; console.log(`  ✓ ${name}`); }
  catch (e) { failed++; failures.push(name); console.log(`  ✗ ${name}\n      ${e.message}`); }
}
export const section = (t) => console.log(`\n${t}`);
export function assert(c, msg = 'assertion failed') { if (!c) throw new Error(msg); }
export function near(a, b, tol, msg = '') { if (!(Math.abs(a - b) <= tol)) throw new Error(`${msg} expected ${b} ±${tol}, got ${a}`); }
export function eq(a, b, msg = '') { if (a !== b) throw new Error(`${msg} expected ${b}, got ${a}`); }
export function summary() {
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) { console.log('FAILED:', failures.join(' | ')); process.exit(1); }
}
