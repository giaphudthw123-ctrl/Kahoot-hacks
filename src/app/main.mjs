import { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, safeStorage, screen } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Bridge } from '../bridge/server.mjs';
import { AppController } from './controller.mjs';
import { createApiProvider } from '../providers/api.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
// Optional explicit profile for isolated automated checks/development.
if (process.env.KAHOOT_PROFILE_PATH) app.setPath('userData', path.resolve(process.env.KAHOOT_PROFILE_PATH));
let window, tray, bridge, controller, toastWindow, toastTimer, lastToast, quitting = false, saved = {};
const single = app.requestSingleInstanceLock();
if (!single) app.quit();
else {
  app.on('second-instance', () => { window?.show(); window?.focus(); });
  app.whenReady().then(boot).catch(error => { console.error('Application startup failed:', error.message); app.exit(1); });
}

function vaultPath() { return path.join(app.getPath('userData'), 'vault.json'); }
function availableEncryption() {
  return safeStorage.isEncryptionAvailable() &&
    (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text');
}
async function persist() {
  if (!availableEncryption()) throw new Error('Kho bí mật hệ điều hành chưa sẵn sàng. Không lưu key dạng chữ.');
  const encrypted = safeStorage.encryptString(JSON.stringify(saved)).toString('base64');
  const file = vaultPath();
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file + '.tmp', JSON.stringify({ version: 1, encrypted }), { mode: 0o600 });
  await fs.rename(file + '.tmp', file);
}
async function load() {
  try {
    const raw = JSON.parse(await fs.readFile(vaultPath(), 'utf8'));
    if (!availableEncryption()) return;
    saved = JSON.parse(safeStorage.decryptString(Buffer.from(raw.encrypted, 'base64')));
  } catch { saved = {}; }
}
function publicState() {
  return { ...controller.publicState(), config: {
    endpoint: saved.endpoint ?? 'https://100miliongrok.top/v1',
    model: saved.model ?? 'deepseek-v4.1-flash', hasKey: Boolean(saved.apiKey),
  }, pairingCode: bridge.code, pairingExpires: bridge.codeExpires,
  secureStorage: availableEncryption(), port: bridge.port };
}
function emit() {
  if (!window?.isDestroyed()) window?.webContents.send('state', publicState());
  const toast = controller.state.toast;
  if (toast && toast.id !== lastToast && toastWindow && !toastWindow.isDestroyed()) {
    lastToast = toast.id;
    toastWindow.webContents.send('state', { message: toast.message });
    toastWindow.showInactive(); clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastWindow.hide(), 4000);
  }
}
async function boot() {
  await load();
  bridge = await new Bridge({ pairing: saved.pairing, savePairing: async pairing => {
    const previous = saved; saved = { ...saved, pairing };
    try { await persist(); } catch (error) { saved = previous; throw error; }
  } }).listen();
  controller = new AppController(bridge);
  window = new BrowserWindow({ width: 1040, height: 780, minWidth: 760, minHeight: 600,
    title: 'Kahoot Assistant', backgroundColor: '#12101c',
    webPreferences: { preload: path.join(here, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.on('close', event => { if (!quitting) { event.preventDefault(); window.hide(); } });
  const area = screen.getPrimaryDisplay().workArea;
  toastWindow = new BrowserWindow({ width: 380, height: 125, x: area.x + area.width - 400, y: area.y + area.height - 145,
    show: false, frame: false, resizable: false, focusable: false, skipTaskbar: true, alwaysOnTop: true,
    webPreferences: { preload: path.join(here, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  toastWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  toastWindow.webContents.on('will-navigate', event => event.preventDefault());
  await toastWindow.loadFile(path.join(here, 'toast.html'));
  controller.on('state', emit);
  // CI has no native desktop/tray. This switch is only accepted with an isolated profile.
  if (!(process.env.KAHOOT_PROFILE_PATH && process.argv.includes('--kahoot-headless-test'))) {
    const icon = nativeImage.createFromPath(path.join(here, 'icon.png'));
    tray = new Tray(icon);
    tray.setToolTip('Kahoot Assistant');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Mở ứng dụng', click: () => { window.show(); window.focus(); } },
      { label: 'Dừng', click: () => controller.stop() },
      { type: 'separator' }, { label: 'Thoát', click: () => app.quit() },
    ]));
    tray.on('double-click', () => { window.show(); window.focus(); });
  }
  const register = (channel, fn) => ipcMain.handle(channel, async (event, data) => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) throw new Error('IPC denied');
    try { return { ok: true, value: await fn(data) }; }
    catch (error) { return { ok: false, error: ['start', 'save-config'].includes(channel) ? error.message : 'Thao tác không thành công.' }; }
  });
  register('state', () => publicState());
  register('pairing-code', () => { bridge.rotateCode(); emit(); return publicState(); });
  register('stop', () => controller.stop());
  register('save-config', async data => {
    if (controller.running) throw new Error('Dừng trước khi đổi cấu hình.');
    if (!data || typeof data.endpoint !== 'string' || data.endpoint.length > 2000 ||
        typeof data.model !== 'string' || data.model.length > 200 ||
        typeof data.apiKey !== 'string' || data.apiKey.length > 2000) throw new Error('Cấu hình không hợp lệ.');
    const next = { ...saved, endpoint: data.endpoint.trim(), model: data.model.trim(), apiKey: data.apiKey.trim() || saved.apiKey };
    createApiProvider(next); // Validate locally; no network request or key echo.
    const previous = saved; saved = next;
    try { await persist(); } catch (error) { saved = previous; throw error; }
    emit(); return publicState();
  });
  register('start', data => controller.start(saved, data ?? {}));
  register('test-api', async () => {
    if (controller.running) return { message: 'Dừng trước khi kiểm tra API.' };
    try {
      const provider = createApiProvider(saved), started = performance.now();
      const result = await provider({ sessionId: 'api-check', questionId: 'api-check', kind: 'single',
        prompt: '1 + 1 = ?', options: [{ id: 'A', text: '1' }, { id: 'B', text: '2' }, { id: 'C', text: '3' }], detectedAt: started,
      }, { signal: AbortSignal.timeout(15000) });
      return { message: `API phản hồi hợp lệ sau ${Math.round(performance.now() - started)} ms. ` +
        (result.ids[0] === 'B' ? 'Đáp án câu mẫu đúng.' : 'Đáp án câu mẫu sai; kiểm tra lại model.') };
    } catch (error) { return { message: `Kiểm tra API chưa đạt: ${error.code ?? 'request-error'}.` }; }
  });
  await window.loadFile(path.join(here, 'index.html'));
  if (!availableEncryption()) controller.log('Kho bí mật chưa sẵn sàng; cần bật kho bí mật hệ điều hành để ghép nối/lưu key.', true);
  app.on('before-quit', event => {
    if (quitting) return;
    event.preventDefault(); quitting = true;
    clearTimeout(toastTimer);
    controller.stop('Đang thoát.');
    setTimeout(() => { void bridge.close().finally(() => app.quit()); }, 250);
  });
}
