const { app, BrowserWindow, shell } = require('electron');

const APP_URL = 'https://vishnu212007.github.io/kaakitham/';

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'Kaakitham Studio',
    backgroundColor: '#0f172a',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(APP_URL) || url.startsWith('blob:') || url.startsWith('data:')) {
      return { action: 'allow' };
    }
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, _errorDescription, _validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    const offlineHtml = `
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Kaakitham Studio — Offline</title>
          <style>
            body { margin: 0; font-family: "Segoe UI", sans-serif; background: #0f172a; color: #f8fafc;
              display: grid; place-items: center; height: 100vh; text-align: center; }
            .card { max-width: 420px; padding: 32px; border-radius: 16px; background: #1e293b;
              box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35); }
            h1 { margin: 0 0 12px; font-size: 22px; }
            p { margin: 0 0 24px; color: #cbd5e1; line-height: 1.5; }
            button { background: #3b82f6; color: #fff; border: 0; padding: 10px 20px; border-radius: 8px;
              font-size: 14px; font-weight: 600; cursor: pointer; }
            button:hover { background: #2563eb; }
          </style>
        </head>
        <body>
          <div class="card">
            <h1>Unable to reach Kaakitham Studio</h1>
            <p>Connect to the internet once to load Kaakitham Studio, then try again.</p>
            <button onclick="location.href='${APP_URL}'">Retry</button>
          </div>
        </body>
      </html>
    `;
    mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(offlineHtml)}`);
  });

  mainWindow.loadURL(APP_URL);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
