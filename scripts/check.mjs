import { readdir, readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
let count = 0;
async function scan(directory) {
  for (const file of await readdir(directory, { withFileTypes: true })) {
    const name = `${directory}/${file.name}`;
    if (file.isDirectory()) { await scan(name); continue; }
    if (/\.(mjs|cjs|js)$/.test(name)) {
      const result = spawnSync(process.execPath, ['--check', name], { encoding: 'utf8' });
      if (result.status !== 0) throw new Error(`${name}: ${result.stderr}`);
      count++;
    }
    if (/\.json$/.test(name)) JSON.parse(await readFile(name, 'utf8'));
  }
}
for (const dir of ['src', 'extension', 'scripts', 'test', 'test-browser']) await scan(dir);
console.log(`Syntax OK: ${count} JavaScript files; JSON valid.`);
