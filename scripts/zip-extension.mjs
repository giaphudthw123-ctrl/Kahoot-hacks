import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { zipSync } from 'fflate';
const files = {};
async function walk(dir, prefix = '') {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const key = prefix + entry.name, path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) await walk(path, key + '/');
    else files[key] = new Uint8Array(await readFile(path));
  }
}
await walk('extension'); await mkdir('release', { recursive: true });
await writeFile('release/Kahoot-Assistant-Extension.zip', zipSync(files));
console.log('release/Kahoot-Assistant-Extension.zip');
