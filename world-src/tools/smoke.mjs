// node tools/smoke.mjs  - bundles tools/smoke-entry.js for Node and runs it (no browser, no WebGL)
import { build } from 'esbuild';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
await build({ entryPoints: [path.join(root, 'tools/smoke-entry.js')], bundle: true, platform: 'node', format: 'esm', outfile: '/tmp/world-smoke.mjs', logLevel: 'warning',
  plugins: [{ name: 'v', setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: path.join(root, 'vendor/three.module.js') })); b.onResolve({ filter: /^three\/addons\// }, (a) => ({ path: path.join(root, 'vendor/addons', a.path.slice(13)) })); } }] });
execFileSync('node', ['/tmp/world-smoke.mjs'], { stdio: 'inherit', env: { ...process.env, DIGIMON_WORLD_TEMPLATE: path.join(root, 'template.html') } });
