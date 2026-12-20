// Starts the static server on :4173, runs every tests/e2e/*.py suite (except screenshots.py), stops the server.
// Requires Python 3 with Playwright: pip install playwright && python -m playwright install chromium
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const port = 4173;
const baseUrl = `http://127.0.0.1:${port}/`;
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const only = process.argv.slice(2);

const suites = readdirSync(join(root, 'tests', 'e2e'))
  .filter((f) => f.endsWith('.py') && f !== 'config.py' && f !== 'screenshots.py')
  .filter((f) => !only.length || only.some((o) => f.startsWith(o)))
  .sort();

const server = spawn(process.execPath, [join(root, 'scripts', 'serve.mjs'), '--port', String(port), '--no-open'], { stdio: ['ignore', 'pipe', 'inherit'] });

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(baseUrl, { method: 'HEAD' }); if (r.ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Server did not start on ' + baseUrl);
}

let failed = 0;
try {
  await waitForServer();
  const shotsDir = mkdtempSync(join(tmpdir(), 'clinic-e2e-'));
  for (const suite of suites) {
    console.log(`\n▶ ${suite}`);
    const r = spawnSync(python, [join(root, 'tests', 'e2e', suite)], {
      stdio: 'inherit', env: { ...process.env, BASE_URL: baseUrl, SHOTS_DIR: shotsDir }
    });
    if (r.status !== 0) { failed++; console.log(`✖ ${suite} failed (exit ${r.status ?? r.error?.message})`); }
    else console.log(`✔ ${suite}`);
  }
} catch (err) {
  console.error(err.message);
  failed++;
} finally {
  server.kill();
}
console.log(`\n${suites.length - failed}/${suites.length} e2e suites passed`);
process.exit(failed ? 1 : 0);
