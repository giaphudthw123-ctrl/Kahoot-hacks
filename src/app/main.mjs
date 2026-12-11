import { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, safeStorage, screen, clipboard } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrateProviderFields } from './config-migration.mjs';
import { normalizeHotkey } from './hotkey.mjs';
import { PlaywrightBridge } from '../browser/playwright-bridge.mjs';
import { BrowserRouter } from '../browser/router.mjs';
import { WindowsMouse } from '../browser/windows-mouse.mjs';
import { Bridge } from '../bridge/server.mjs';
import { AppController } from './controller.mjs';
import { createApiProvider, API_TIMEOUT_MS } from '../providers/api.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
// Optional explicit profile for isolated automated checks/development.
if (process.env.KAHOOT_PROFILE_PATH) app.setPath('userData', path.resolve(process.env.KAHOOT_PROFILE_PATH));
let mouse, window, tray, bridge, controller, toastWindow, toastTimer, lastToast, quitting = false, saved = {};
let persistence = Promise.resolve(), configuredHotkey = null;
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
  persistence = persistence.catch(() => {}).then(async () => {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file + '.tmp', JSON.stringify({ version: 1, encrypted }), { mode: 0o600 });
    await fs.rename(file + '.tmp', file);
  });
  await persistence;
}
async function load() {
  try {
    const raw = JSON.parse(await fs.readFile(vaultPath(), 'utf8'));
    if (!availableEncryption()) return;
    saved = JSON.parse(safeStorage.decryptString(Buffer.from(raw.encrypted, 'base64')));
  } catch { saved = {}; }
}
function publicState() {
  return { ...controller.publicState(), appVersion: app.getVersion(), connected: bridge.connected, config: {
    endpoint: saved.endpoint ?? '',
    model: saved.model ?? '', hasKey: Boolean(saved.apiKey),
    answerMode: saved.answerMode ?? 'both',
  }, hotkey: configuredHotkey, pairingCode: bridge.code, pairingPersistent: saved.pairingCode === bridge.code && availableEncryption(),
  browserMode: bridge.mode, mouseSupported: process.platform === 'win32', playwrightOpen: bridge.playwright.connected, accessibilitySnapshot: bridge.mode === 'playwright' ? bridge.playwright.snapshot.slice(0,6000) : '', secureStorage: availableEncryption(), port: bridge.port };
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
  saved = migrateProviderFields(saved);
  try { configuredHotkey = normalizeHotkey(JSON.parse(await fs.readFile(path.join(app.getPath('userData'),'hotkey.json'),'utf8'))); } catch { configuredHotkey = null; }
  mouse = new WindowsMouse(point => screen.dipToScreenPoint(point));
  bridge = new Bridge({ mouseInput: (action, options) => mouse.perform(action, options), pairing: saved.pairing, pairingCode: saved.pairingCode, savePairing: async pairing => {
    const previous = saved; saved = { ...saved, pairing };
    if (!availableEncryption()) return; // Memory-only connection; UI explicitly reports persistence unavailable.
    try { await persist(); } catch (error) { saved = previous; throw error; }
  } });
  saved.pairingCode = bridge.code;
  if (availableEncryption()) await persist();
  await bridge.listen();
  bridge = new BrowserRouter(bridge, new PlaywrightBridge({version:app.getVersion()}));
  try { const mode=JSON.parse(await fs.readFile(path.join(app.getPath('userData'),'browser-mode.json'),'utf8'));if(['playwright','mouse'].includes(mode))await bridge.switchTo(mode); }catch{}

  controller = new AppController(bridge, { extensionVersion: app.getVersion() });
  controller.configureApi(saved);
  controller.on('api-blocked', code => {
    saved.apiBlocked = code;
    if (availableEncryption()) void persist().catch(() => controller.log('Chưa lưu được trạng thái tạm ngưng API; trạng thái vẫn được giữ trong phiên này.'));
  });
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
    catch (error) { return { ok: false, error: ['start', 'save-config', 'test-api', 'save-hotkey', 'browser-mode', 'playwright-open', 'playwright-close'].includes(channel) ? readableError(error) : 'Thao tác không thành công.' }; }
  });
  register('state', () => publicState());
  register('browser-mode', async mode => {
    if(controller.running || controller.wantRunning)throw new Error('Bấm Dừng trước khi đổi chế độ trình duyệt.');
    if (mode === 'mouse' && process.platform !== 'win32') throw new Error('Chế độ chuột thật cần Windows.');
    await controller.stopping; await saveBrowserMode(mode); emit(); return publicState();
  });
  register('playwright-open', async () => {
    if(bridge.mode!=='playwright')throw new Error('Chọn chế độ Playwright trước.');
    await bridge.playwright.open(); emit(); return publicState();
  });
  register('playwright-close', async () => {controller.stop();await controller.stopping;await bridge.playwright.close();emit();return publicState();});
  register('pairing-code', async () => {
    controller.stop('Đã đổi mã. Ghép nối lại extension bằng mã mới.');
    bridge.rotateCode(); saved.pairingCode = bridge.code; delete saved.pairing;
    if (availableEncryption()) await persist(); emit(); return publicState();
  });
  register('copy-pairing-code', () => { clipboard.writeText(bridge.code); return true; });
  register('stop', () => controller.stop());
  register('save-config', async data => { await saveConfiguration(data); return publicState(); });
  register('save-hotkey', async data => {
    const hotkey = normalizeHotkey(data);
    const file = path.join(app.getPath('userData'),'hotkey.json');
    await fs.mkdir(path.dirname(file), {recursive:true});
    await fs.writeFile(file+'.tmp',JSON.stringify(hotkey), {mode:0o600});
    await fs.rename(file+'.tmp',file); configuredHotkey=hotkey;
    emit(); return publicState();
  });
  register('start', async data => {
    requireSavedConfiguration(data?.config);
    if (bridge.mode === 'mouse') {
      try { await mouse.perform({ type: 'ready' }, { signal: AbortSignal.timeout(5000) }); }
      catch { throw new Error('Chưa khởi động được Windows SendInput. Kiểm tra PowerShell trên máy.'); }
    }
    return controller.start(saved, data ?? {});
  });
  register('test-api', async data => {
    if (controller.running) return { message: 'Dừng trước khi kiểm tra API.' };
    requireSavedConfiguration(data);
    if (!saved.apiKey) throw new Error('Chưa có API key để kiểm tra. Bạn vẫn có thể Bắt đầu bằng Google.');
    try {
      const stages = { connecting: 'Đang kiểm tra API: kết nối, tối đa 15 giây.', 'waiting-content': 'Đã nhận phản hồi HTTP; đang đợi nội dung AI trong hạn 15 giây.', receiving: 'Đang nhận nội dung trả lời từ API.', complete: 'Đã nhận đáp án API hợp lệ.' };
      const provider = createApiProvider({ ...saved, onProgress: ({ phase }) => { if (stages[phase]) controller.log(stages[phase]); } }), started = performance.now();
      const result = await provider({ sessionId: 'api-check', questionId: 'api-check', kind: 'single',
        prompt: '1 + 1 = ?', options: [{ id: 'A', text: '1' }, { id: 'B', text: '2' }, { id: 'C', text: '3' }], detectedAt: started,
      }, { signal: AbortSignal.timeout(API_TIMEOUT_MS) });
      if (result.ids[0] === 'B') {
        delete saved.apiBlocked; if (availableEncryption()) await persist(); controller.configureApi(saved); emit();
      }
      return { message: `API phản hồi hợp lệ sau ${Math.round(performance.now() - started)} ms. ` +
        (result.ids[0] === 'B' ? 'Đáp án câu mẫu đúng.' : 'Đáp án câu mẫu sai; kiểm tra lại model.') };
    } catch (error) {
      const message = `Kiểm tra API chưa đạt: ${readableError(error)}`;
      controller.log(message); return { message };
    }
  });
  await window.loadFile(path.join(here, 'index.html'));
  if (!availableEncryption()) controller.log('Kho bí mật chưa sẵn sàng; cần bật kho bí mật hệ điều hành để ghép nối/lưu key.', true);
  app.on('before-quit', event => {
    if (quitting) return;
    event.preventDefault(); quitting = true;
    clearTimeout(toastTimer);
    controller.stop('Đang thoát.');
    setTimeout(() => { mouse.close(); void bridge.close().finally(() => app.quit()); }, 250);
  });
}

function readableError(error) {
  const messages = {
    'invalid-endpoint': 'Endpoint không hợp lệ. Nhập URL HTTPS đầy đủ của nhà cung cấp.',
    'invalid-config': 'Chưa có model hoặc API key AI hợp lệ. Kiểm tra hai ô này.',
    'http-401': 'Dịch vụ từ chối xác thực (401). Kiểm tra key trên trang nhà cung cấp.',
    'http-403': 'Dịch vụ từ chối truy cập (403). Đây là lỗi truy cập dịch vụ, chưa đủ để kết luận key sai.',
    'http-403-html': 'Máy chủ trả trang HTML lỗi 403, không phải dữ liệu chat/completions. Kiểm tra quyền truy cập dịch vụ với nhà cung cấp; chưa đủ để kết luận key sai.',
    'model-access-denied': 'Nhà cung cấp báo model không tồn tại hoặc key chưa có quyền dùng model này. Kiểm tra model/quyền trên dashboard.',
    'http-402': 'Dịch vụ báo thiếu số dư hoặc hạn mức (402). App tiếp tục bằng Google.',
    'http-429': 'Dịch vụ đang giới hạn lượt gọi hoặc hết hạn mức (429).',
    'cancelled': 'Request đã được hủy.',
    'request-timeout': 'API chưa hoàn tất trong 15 giây. Key vẫn có thể hợp lệ; dùng chế độ Cả hai để có Google dự phòng.',
    'connection-error': 'Không kết nối được API hoặc kết nối bị gián đoạn. Kiểm tra mạng, endpoint và proxy/VPN nếu có.',
    'service-busy': 'Nhà cung cấp báo upstream đang bận. Thử lại sau; app không coi lỗi này là key sai.',
    'http-503': 'Máy chủ API tạm không sẵn sàng (503). Thử lại sau.',
    'request-or-format-error': 'Không kết nối được dịch vụ hoặc phản hồi không đúng định dạng JSON yêu cầu.',
    'invalid-response': 'Dịch vụ chưa trả response chat/completions hợp lệ.',
    'invalid-answer': 'AI trả đáp án sai định dạng hoặc ngoài các lựa chọn.',
    'quota-exceeded': 'Nhà cung cấp báo hết hạn mức. App tiếp tục bằng Google.',
    'invalid-api-key': 'Nhà cung cấp báo key không hợp lệ. App tiếp tục bằng Google.',
  };
  return messages[error.code] ?? error.message ?? 'Thao tác không thành công.';
}

async function saveConfiguration(data) {
  if (controller.running || controller.wantRunning) throw new Error('Bấm Dừng trước khi đổi cấu hình API.');
  if (!data || typeof data.endpoint !== 'string' || data.endpoint.length > 2000 ||
      typeof data.model !== 'string' || data.model.length > 200 ||
      typeof data.apiKey !== 'string' || data.apiKey.length > 2000) throw new Error('Cấu hình không hợp lệ.');
  const mode = data.answerMode ?? saved.answerMode ?? 'both';
  if (!['google','api','both'].includes(mode)) throw new Error('Chế độ nguồn đáp án không hợp lệ.');
  const next = { ...saved, endpoint: data.endpoint.trim(), model: data.model.trim(), apiKey: data.apiKey.trim() || saved.apiKey, answerMode: mode };
  if (saved.apiKey && next.endpoint !== (saved.endpoint ?? '') && !data.apiKey.trim()) throw new Error('Endpoint đã đổi. Nhập key cho endpoint mới; app không tự gửi key đã lưu sang endpoint khác.');
  if (next.apiKey && mode !== 'google') createApiProvider(next);
  if (next.apiKey !== saved.apiKey) delete next.apiBlocked;
  // Do not require another write when the user presses Start with unchanged saved configuration.
  if (next.endpoint === saved.endpoint && next.model === saved.model && next.apiKey === saved.apiKey && next.answerMode === saved.answerMode) return;
  const previous = saved; saved = next;
  try { if (availableEncryption()) await persist(); else if (next.apiKey) await persist(); }
  catch (error) { saved = previous; throw error; }
  controller.configureApi(saved);
  controller.log(`Đã lưu chế độ ${mode === 'google' ? 'Chỉ Google' : mode === 'api' ? 'Chỉ API' : 'API + Google'}.`); emit();
}

function requireSavedConfiguration(data) {
  if (!data) return;
  if (typeof data.endpoint !== 'string' || typeof data.model !== 'string' || typeof data.apiKey !== 'string' ||
      data.endpoint.trim() !== (saved.endpoint ?? '') || data.model.trim() !== (saved.model ?? '') ||
      data.apiKey.trim() || (data.answerMode ?? 'both') !== (saved.answerMode ?? 'both')) {
    throw new Error('Cấu hình đã thay đổi. Bấm Lưu cấu hình trước khi Bắt đầu hoặc Kiểm tra API.');
  }
}

async function saveBrowserMode(mode) {
  await bridge.switchTo(mode);
  const file=path.join(app.getPath('userData'),'browser-mode.json');
  await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file+'.tmp',JSON.stringify(mode),{mode:0o600});await fs.rename(file+'.tmp',file);
}
