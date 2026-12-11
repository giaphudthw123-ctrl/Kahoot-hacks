import http from 'node:http';
import { EventEmitter } from 'node:events';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';

const extensionOrigin = /^chrome-extension:\/\/[a-p]{32}$/;
const secret = () => randomBytes(32).toString('base64url');
function equals(a, b) {
  return typeof a === 'string' && typeof b === 'string' &&
    Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

export class Bridge extends EventEmitter {
  constructor({ port = 43127, pairing = null, pairingCode = null, savePairing = async () => {}, mouseInput } = {}) {
    super();
    this.mouseInput = mouseInput; this.port = port; this.pairing = pairing; this.savePairing = savePairing;
    this.pending = new Map(); this.client = null; this.serial = 0;
    this.code = typeof pairingCode === 'string' && /^[A-Za-z0-9_-]{16,100}$/.test(pairingCode) ? pairingCode : randomBytes(12).toString('base64url');
  }
  rotateCode() {
    this.code = randomBytes(12).toString('base64url');
    this.pairing = null;
    this.client?.close(1000, 'code-changed');
    return this.code;
  }
  get connected() { return this.client?.readyState === WebSocket.OPEN; }
  async listen() {
    this.server = http.createServer((_req, res) => { res.writeHead(404); res.end(); });
    this.wss = new WebSocketServer({ noServer: true, maxPayload: 65536, perMessageDeflate: false });
    this.server.on('upgrade', (req, socket, head) => {
      if (req.url !== '/bridge' || !extensionOrigin.test(req.headers.origin ?? '')) {
        socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return;
      }
      this.wss.handleUpgrade(req, socket, head, ws => this.accept(ws, req.headers.origin));
    });
    await new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(this.port, '127.0.0.1', () => {
        this.server.off('error', reject); this.port = this.server.address().port; resolve();
      });
    });
    this.heartbeat = setInterval(() => {
      for (const ws of this.wss.clients) {
        if (Date.now() - ws.lastSeen > 90000) { ws.terminate(); continue; }
        ws.ping();
      }
    }, 20000);
    this.heartbeat.unref();
    return this;
  }
  accept(ws, origin) {
    ws.lastSeen = Date.now(); ws.authenticated = false; ws.authenticating = false;
    let windowAt = Date.now(), count = 0;
    const timeout = setTimeout(() => ws.close(1008, 'auth-timeout'), 5000);
    ws.on('pong', () => { ws.lastSeen = Date.now(); });
    ws.on('error', () => {});
    ws.on('message', async (raw, binary) => {
      ws.lastSeen = Date.now();
      if (Date.now() - windowAt > 1000) { windowAt = Date.now(); count = 0; }
      if (++count > 80 || binary) { ws.close(1008, 'invalid-message'); return; }
      let data;
      try { data = JSON.parse(raw.toString()); } catch { ws.close(1008, 'invalid-json'); return; }
      if (!data || typeof data !== 'object' || Array.isArray(data)) { ws.close(1008); return; }
      if (!ws.authenticated) {
        if (ws.authenticating) return;
        if (data.type !== 'auth') { ws.close(1008); return; }
        const paired = this.pairing?.origin === origin && equals(data.token, this.pairing?.token);
        const codeOK = equals(data.code, this.code);
        if (!paired && !codeOK) { ws.close(1008, 'auth-failed'); return; }
        ws.authenticating = true;
        try {
          const next = paired || (codeOK && this.pairing?.origin === origin) ? this.pairing : { origin, token: secret() };
          if (codeOK) {
            await this.savePairing(next); this.pairing = next;
          }
          clearTimeout(timeout);
          if (ws.readyState !== WebSocket.OPEN) return;
          this.rejectPending();
          this.client?.close(1000, 'replaced'); this.client = ws;
          ws.authenticated = true;
          ws.send(JSON.stringify({ type: 'authenticated', ...(codeOK ? { token: next.token } : {}) }));
          this.emit('connected');
        } catch { ws.close(1011, 'pairing-storage-failed'); }
        return;
      }
      if (this.client !== ws) return;
      if (data.type === 'heartbeat') {
        ws.send(JSON.stringify({ type: 'heartbeat-ack' }));
        if (data.state && typeof data.state === 'object') this.emit('event', { name: 'status', value: data.state });
      } else if (data.type === 'response' && typeof data.id === 'string') {
        const request = this.pending.get(data.id);
        if (request) {
          request.cleanup();
          if (data.ok === true) request.resolve(data.value);
          else request.reject(new Error(typeof data.error === 'string' && /^[a-z-]{1,60}$/.test(data.error) ? data.error : 'extension-command-failed'));
        }
      } else if (data.type === 'mouse-input' && typeof data.actionId === 'string') {
        const request = this.pending.get(data.id);
        if (!request?.mouse || request.mouse.signal.aborted || !this.mouseInput || request.inputPending) return;
        if (!['move', 'click', 'key', 'text'].includes(data.action?.type)) return;
        request.inputPending = true;
        let reply;
        try { reply = { ok: true, value: await this.mouseInput(data.action, request.mouse) }; }
        catch (error) { reply = { ok: false, error: /^[a-z-]{1,60}$/.test(error.message) ? error.message : 'mouse-unavailable' }; }
        finally { request.inputPending = false; }
        if (this.client === ws && this.pending.get(data.id) === request && ws.readyState === WebSocket.OPEN)
          ws.send(JSON.stringify({ type: 'mouse-result', actionId: data.actionId, ...reply }));
      } else if (data.type === 'event' && typeof data.name === 'string' &&
          ['selected', 'status', 'stopped', 'join-status', 'join-error', 'read-error', 'search-evidence', 'search-status', 'choice-target', 'question-time', 'snapshot', 'manual', 'phase', 'disconnected', 'notice'].includes(data.name)) {
        this.emit('event', { name: data.name, value: data.value });
      }
    });
    ws.on('close', () => {
      clearTimeout(timeout);
      if (this.client === ws) {
        this.client = null;
        this.rejectPending(); this.emit('disconnected');
      }
    });
  }
  request(method, params = {}, { signal, timeoutMs = 8000, allowMouse = false } = {}) {
    return new Promise((resolve, reject) => {
      if (!this.connected || signal?.aborted) { reject(new Error('bridge-unavailable')); return; }
      const id = String(++this.serial), client = this.client;
      const mouse = allowMouse && method === 'submit' ? new AbortController() : null;
      const cleanup = () => {
        mouse?.abort();
        clearTimeout(timer); signal?.removeEventListener('abort', abort); this.pending.delete(id);
      };
      const abort = () => {
        cleanup();
        if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type: 'cancel', id }));
        reject(new Error('command-cancelled'));
      };
      const timer = setTimeout(abort, timeoutMs);
      this.pending.set(id, { resolve, reject, cleanup, mouse });
      signal?.addEventListener('abort', abort, { once: true });
      try { client.send(JSON.stringify({ type: 'request', id, method, params })); }
      catch { cleanup(); reject(new Error('bridge-send-failed')); }
    });
  }
  rejectPending() {
    for (const request of [...this.pending.values()]) {
      request.cleanup(); request.reject(new Error('bridge-disconnected'));
    }
  }
  async close() {
    clearInterval(this.heartbeat); this.rejectPending();
    for (const client of this.wss?.clients ?? []) client.terminate();
    await new Promise(resolve => this.wss ? this.wss.close(resolve) : resolve());
    await new Promise(resolve => this.server?.listening ? this.server.close(resolve) : resolve());
  }
}
