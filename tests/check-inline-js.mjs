import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const htmlPath = path.resolve('index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const blocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
  .filter(([, attrs]) => !/\bsrc\s*=/.test(attrs));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'jornaltec-v64-'));
let failed = 0;
for (let i = 0; i < blocks.length; i++) {
  const file = path.join(temp, `inline-${String(i + 1).padStart(2, '0')}.js`);
  fs.writeFileSync(file, blocks[i][2]);
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    failed++;
    console.error(`FALHOU: bloco inline ${i + 1}\n${result.stderr || result.stdout}`);
  } else {
    console.log(`OK: bloco inline ${i + 1}`);
  }
}
fs.rmSync(temp, { recursive: true, force: true });
console.log(`\n${blocks.length - failed}/${blocks.length} blocos JavaScript válidos.`);
if (failed) process.exit(1);
