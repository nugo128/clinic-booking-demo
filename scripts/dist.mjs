// Copies exactly the files a static host needs into dist/: index.html, styles/, src/, LICENSE.
import { rmSync, mkdirSync, cpSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const out = join(root, 'dist');
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const entry of ['index.html', 'styles', 'src', 'LICENSE']) cpSync(join(root, entry), join(out, entry), { recursive: true });

let files = 0, bytes = 0;
(function count(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    const st = statSync(p);
    if (st.isDirectory()) count(p); else { files++; bytes += st.size; }
  }
})(out);
console.log(`dist/ ready: ${files} files, ${(bytes / 1024).toFixed(1)} KB (unminified). Preview: node scripts/serve.mjs --root dist`);
