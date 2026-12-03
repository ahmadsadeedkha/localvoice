// Regroups backend/src/billing into wallet/ invoices/ pricing/ and gathers all
// Retell code (billing's inbound controller + events processor, webhooks/retell)
// into backend/src/retell. Rewrites every relative import.
// Run from the repo root AFTER the dead-code cleanup and entity move:
//   node regroup-billing-retell.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const backend = path.resolve('backend');
const src = path.join(backend, 'src');

const groups = [
  ['billing', 'billing/wallet', ['wallet.service.ts', 'wallet.service.spec.ts', 'billing-settings.service.ts', 'ledger.dto.ts', 'admin-billing.controller.ts']],
  ['billing', 'billing/invoices', ['invoices.service.ts', 'invoices.service.spec.ts', 'admin-invoices.controller.ts', 'admin-invoices.controller.spec.ts', 'billing-jobs.processor.ts', 'billing-scheduler.service.ts', 'billing-scheduler.service.spec.ts']],
  ['billing', 'billing/pricing', ['pricing.service.ts', 'admin-pricing.controller.ts', 'call-pricing.ts', 'call-pricing.spec.ts', 'telnyx-cost.service.ts']],
  ['billing', 'retell', ['retell-inbound.controller.ts', 'retell-inbound.controller.spec.ts', 'retell-events.processor.ts']],
  ['webhooks/retell', 'retell', ['retell-signature.ts', 'retell-webhook.controller.ts', 'retell-webhook.service.ts', 'retell-webhook.service.spec.ts']],
];

const moves = new Map();
for (const [from, to, names] of groups)
  for (const n of names) {
    const o = path.join(src, from, n);
    if (!existsSync(o)) throw new Error(`Missing ${path.relative(backend, o)} - run the cleanup and entity move first`);
    moves.set(o, path.join(src, to, n));
  }

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : walk(p);
    return p.endsWith('.ts') ? [p] : [];
  });
const files = [...walk(src), ...(existsSync(path.join(backend, 'test')) ? walk(path.join(backend, 'test')) : [])];

const noExt = (p) => p.replace(/\.(ts|js)$/, '');
const moved = new Map([...moves].map(([o, n]) => [noExt(o), noExt(n)]));
const re = /(from\s+|import\s*\(\s*|require\(\s*|jest\.mock\(\s*)(['"])(\.{1,2}\/[^'"]*|\.)\2/g;

const results = files.map((f) => {
  const newFile = moves.get(f) ?? f;
  const text = readFileSync(f, 'utf8');
  const updated = text.replace(re, (_m, pre, q, spec) => {
    const target = path.normalize(path.join(path.dirname(f), spec));
    let rel = path.relative(path.dirname(newFile), moved.get(target) ?? target).split(path.sep).join('/');
    if (!rel.startsWith('.')) rel = './' + rel;
    return `${pre}${q}${rel}${q}`;
  });
  return { newFile, text, updated };
});

for (const [o, n] of moves) {
  mkdirSync(path.dirname(n), { recursive: true });
  execFileSync('git', ['mv', o, n], { stdio: 'inherit' });
}
let rewritten = 0;
for (const r of results) if (r.updated !== r.text) { writeFileSync(r.newFile, r.updated); rewritten++; }
const emptyDir = path.join(src, 'webhooks', 'retell');
if (existsSync(emptyDir) && readdirSync(emptyDir).length === 0) rmSync(emptyDir, { recursive: true });
console.log(`Moved ${moves.size} files, rewrote imports in ${rewritten} files.`);
console.log('Next: replace billing.module.ts and webhooks.module.ts, add retell/retell.module.ts, register RetellModule in app.module.ts');
