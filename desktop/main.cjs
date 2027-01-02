const { app, BrowserWindow, dialog, ipcMain, Menu, Notification, session, shell, Tray } = require('electron');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');

const port = app.isPackaged ? 2243 : Number(process.env.RUANG_KAWAN_DESKTOP_PORT || 2242);
const appUrl = `http://127.0.0.1:${port}`;
const startUrl = `${appUrl}/ruang-kawan/`;
// Backend Ruang Kawan hanya mengizinkan origin situs resmi. Shell desktop adalah klien resmi kedua,
// jadi balasan dari fungsi backend milik sendiri diberi izin untuk origin lokal aplikasi ini saja.
const backendFunctions = 'https://lxwqhtuhlddgwfxjtlas.supabase.co/functions/*';
let mainWindow;
let nextServer;
let tray;
let quitting = false;
// Dibuka otomatis saat login: berjalan di latar belakang supaya notifikasi tetap masuk tanpa jendela.
const startHidden = process.argv.includes('--latar') || (process.platform === 'darwin' && app.getLoginItemSettings().wasOpenedAsHidden);

function waitForServer(timeout = 30000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tryConnection = () => {
      const socket = net.connect(port, '127.0.0.1');
      socket.once('connect', () => { socket.destroy(); resolve(); });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() - started > timeout) reject(new Error('Server aplikasi tidak dapat dijalankan.'));
        else setTimeout(tryConnection, 250);
      });
    };
    tryConnection();
  });
}

function startProductionServer() {
  const serverPath = path.join(process.resourcesPath, 'standalone', 'server.js');
  nextServer = spawn(process.execPath, [serverPath], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', HOSTNAME: '127.0.0.1', PORT: String(port) },
    stdio: 'ignore',
  });
}

function createWindow(show = true) {
  mainWindow = new BrowserWindow({
    width: 1440, height: 920, minWidth: 1080, minHeight: 680, title: 'Ruang Kawan', backgroundColor: '#04326a', autoHideMenuBar: true, show,
    ...(process.platform === 'darwin' ? {} : { icon: path.join(__dirname, 'icons', process.platform === 'win32' ? 'icon.ico' : 'icon.png') }),
    // backgroundThrottling dimatikan agar sambungan notifikasi tetap hidup saat jendela disembunyikan.
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, preload: path.join(__dirname, 'preload.cjs') },
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => { void shell.openExternal(url); return { action: 'deny' }; });
  // Menutup jendela hanya menyembunyikannya; aplikasi tetap berjalan untuk notifikasi.
  mainWindow.on('close', (event) => { if (quitting) return; event.preventDefault(); mainWindow.hide(); });
  // Layar pembuka lokal tampil seketika; aplikasi dimuat setelah server siap (lihat openApp).
  void mainWindow.loadFile(path.join(__dirname, 'splash.html'));
}
function openApp() { if (mainWindow) void mainWindow.loadURL(startUrl); }
function showWindow(target) {
  if (!mainWindow) return;
  if (typeof target === 'string' && target.startsWith('/ruang-kawan')) void mainWindow.loadURL(appUrl + target);
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show(); mainWindow.focus();
}
function loginEnabled() { return app.getLoginItemSettings({ args: ['--latar'] }).openAtLogin; }
function setLogin(enabled) { app.setLoginItemSettings({ openAtLogin: enabled, openAsHidden: true, args: ['--latar'] }); }
function trayMenu() {
  return Menu.buildFromTemplate([
    { label: 'Buka Ruang Kawan', click: () => showWindow() },
    { label: 'Jalankan saat komputer menyala', type: 'checkbox', checked: loginEnabled(), click: (item) => setLogin(item.checked) },
    { type: 'separator' },
    { label: 'Keluar dari Ruang Kawan', click: () => { quitting = true; app.quit(); } },
  ]);
}
function createTray() {
  if (process.platform === 'darwin') { app.dock?.setMenu(Menu.buildFromTemplate([{ label: 'Jalankan saat Mac menyala', type: 'checkbox', checked: loginEnabled(), click: (item) => setLogin(item.checked) }])); return; }
  tray = new Tray(path.join(__dirname, 'icons', process.platform === 'win32' ? 'icon.ico' : 'icon.png'));
  tray.setToolTip('Ruang Kawan'); tray.setContextMenu(trayMenu());
  tray.on('click', () => showWindow());
}

ipcMain.handle('desktop:choose-file', async () => {
  const result = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'], title: 'Pilih berkas' });
  return result.canceled ? null : result.filePaths[0];
});
ipcMain.handle('desktop:reveal-file', async (_event, filePath) => {
  if (typeof filePath !== 'string' || !path.isAbsolute(filePath)) return false;
  shell.showItemInFolder(filePath); return true;
});
ipcMain.handle('desktop:open-external', async (_event, rawUrl) => {
  try { const url = new URL(rawUrl); if (!['https:', 'http:', 'mailto:'].includes(url.protocol)) return false; await shell.openExternal(url.toString()); return true; } catch { return false; }
});
ipcMain.handle('desktop:notify', (_event, { title, body, url }) => {
  if (typeof title !== 'string') return false;
  if (!Notification.isSupported()) return false;
  const notice = new Notification({ title: title.slice(0, 120), body: typeof body === 'string' ? body.slice(0, 280) : '' });
  notice.on('click', () => showWindow(typeof url === 'string' ? url : undefined));
  notice.show();
  return true;
});
ipcMain.handle('desktop:badge', (_event, count) => { app.setBadgeCount(Math.max(0, Math.min(999, Number(count) || 0))); return true; });
// Membuka Inventory Campus Innovate: aplikasi Mac-nya bila terpasang, selain itu versi web di browser.
ipcMain.handle('desktop:open-inventory', async (_event, target) => {
  const web = 'https://inventory-campus-innovate.vercel.app' + (typeof target === 'string' && /^\/[a-z0-9\/-]*$/i.test(target) ? target : '/');
  if (process.platform === 'darwin') {
    const opened = await new Promise((resolve) => require('node:child_process').execFile('/usr/bin/open', ['-b', 'id.campusinnovate.inventory'], (error) => resolve(!error)));
    if (opened) return true;
  }
  await shell.openExternal(web); return true;
});
// Membuka aplikasi Kawan AI lewat tautan kawaninovasi://. Hanya dua bentuk tautan yang diterima.
ipcMain.handle('desktop:open-kawan-ai', async (_event, key) => {
  if (!app.getApplicationNameForProtocol('kawaninovasi://buka')) return 'missing';
  const target = typeof key === 'string' && /^rk_[0-9a-f]{64}$/.test(key) ? `kawaninovasi://hubungkan?kunci=${key}` : 'kawaninovasi://buka';
  try { await shell.openExternal(target); return 'opened'; } catch { return 'missing'; }
});

function allowDesktopOrigin() {
  session.defaultSession.webRequest.onHeadersReceived({ urls: [backendFunctions] }, (details, callback) => {
    const headers = { ...details.responseHeaders };
    for (const key of Object.keys(headers)) if (key.toLowerCase() === 'access-control-allow-origin') delete headers[key];
    headers['Access-Control-Allow-Origin'] = [appUrl];
    callback({ responseHeaders: headers });
  });
}

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', (_event, argv) => { if (!argv.includes('--latar')) showWindow(); });
if (process.platform === 'win32') app.setAppUserModelId('com.campusinnovate.ruangkawan');

app.whenReady().then(async () => {
  allowDesktopOrigin();
  if (app.isPackaged) startProductionServer();
  // Pemasangan pertama: aktifkan jalan otomatis saat login supaya notifikasi masuk tanpa membuka aplikasi.
  const marker = path.join(app.getPath('userData'), 'login-item-set');
  if (app.isPackaged && !require('node:fs').existsSync(marker)) { setLogin(true); require('node:fs').writeFileSync(marker, '1'); }
  createWindow(!startHidden); createTray();
  try { await waitForServer(); openApp(); }
  catch (error) { dialog.showErrorBox('Ruang Kawan', error.message); app.quit(); }
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) { createWindow(); openApp(); } else showWindow(); });
});
app.on('window-all-closed', () => { /* tetap berjalan di latar belakang */ });
app.on('before-quit', () => { quitting = true; if (nextServer) nextServer.kill(); });
