import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { readFileSync } from 'node:fs';

const encodedScript = Buffer.from(readFileSync(new URL('./windows-mouse.ps1', import.meta.url), 'utf8'), 'utf16le').toString('base64');

export class WindowsMouse {
  constructor(toPhysicalPoint) { this.toPhysicalPoint = toPhysicalPoint; }

  open() {
    if (process.platform !== 'win32') throw new Error('mouse-windows-only');
    if (this.child) return;
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodedScript],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    this.child = child;
    createInterface({ input: child.stdout }).on('line', line => {
      if (child !== this.child) return;
      let reply;
      try { reply = JSON.parse(line); } catch { return; }
      this.job?.finish(reply.ok ? null : new Error('mouse-target-unavailable'), reply.value);
    });
    const fail = () => { if (child === this.child) this.close(); };
    child.on('error', fail);
    child.on('exit', fail);
    child.stdin.on('error', fail);
  }

  async perform(action, { signal }) {
    signal.throwIfAborted();
    const { type, window, text, key } = action ?? {};
    if (!['move', 'click', 'key', 'text', 'ready'].includes(type) ||
        (!['move', 'ready'].includes(type) && !/^\d{1,20}$/.test(window ?? '')) ||
        (type === 'key' && !['ArrowUp', 'SelectAll'].includes(key)) ||
        (type === 'text' && (typeof text !== 'string' || !text.length || text.length > 2000)) ||
        (type === 'move' && (![action.x, action.y].every(Number.isInteger) ||
          Math.max(Math.abs(action.x), Math.abs(action.y)) > 50000))) throw new Error('invalid-mouse-action');
    return this.send(action, signal);
  }

  async send(action, signal) {
    const { type, window, text, key } = action;
    if (this.job) throw new Error('mouse-busy');
    this.open();
    const point = type === 'move' ? this.toPhysicalPoint({ x: action.x, y: action.y }) : null;
    return new Promise((resolve, reject) => {
      const abort = () => this.close();
      const timer = setTimeout(abort, 5000);
      const finish = (error, value) => {
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
        this.job = null;
        if (error) reject(error); else resolve(value);
      };
      this.job = { finish };
      signal.addEventListener('abort', abort, { once: true });
      this.child.stdin.write(JSON.stringify({ type, window, key, text, point }) + '\n');
    });
  }

  close() {
    const child = this.child;
    this.child = null;
    child?.kill();
    this.job?.finish(new Error('mouse-unavailable'));
  }
}
