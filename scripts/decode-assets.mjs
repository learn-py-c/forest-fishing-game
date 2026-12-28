import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(root, 'assets-b64/manifest.json'), 'utf8'));
let done = 0;
for (const { path, b64, bytes } of manifest) {
  const dest = join(root, path);
  if (existsSync(dest) && statSync(dest).size === bytes) continue;
  mkdirSync(dirname(dest), { recursive: true });
  const buf = Buffer.from(readFileSync(join(root, 'assets-b64', b64), 'utf8'), 'base64');
  if (buf.length !== bytes) throw new Error(`size mismatch ${path}: ${buf.length} != ${bytes}`);
  writeFileSync(dest, buf); done++;
}
console.log(`assets decoded: ${done}/${manifest.length}`);
