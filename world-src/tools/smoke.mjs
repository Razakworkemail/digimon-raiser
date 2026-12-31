// node tools/smoke.mjs  - bundles tools/smoke-entry.js for Node and runs it (no browser, no WebGL)
import { build } from 'esbuild';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
for (const entry of ['smoke-entry', 'smoke-models']) {
const outfile='/tmp/world-'+entry+'.mjs';
await build({ entryPoints: [path.join(root, 'tools',entry+'.js')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'warning',
  plugins: [{ name: 'v', setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: path.join(root, 'vendor/three.module.js') })); b.onResolve({ filter: /^three\/addons\// }, (a) => ({ path: path.join(root, 'vendor/addons', a.path.slice(13)) })); } }] });
execFileSync('node', [outfile], { stdio: 'inherit', env: { ...process.env, DIGIMON_WORLD_TEMPLATE: path.join(root, 'template.html') } });
}
