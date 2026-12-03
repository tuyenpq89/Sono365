const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const Store = require('electron-store');

const store = new Store();
let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100, height: 700,
    minWidth: 900, minHeight: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    icon: path.join(__dirname, 'assets', 'icon.png'),
    title: 'GSM Lite',
    backgroundColor: '#0f0f1a',
  });
  mainWindow.loadFile('src/renderer/index.html');
  mainWindow.setMenuBarVisibility(false);
  // Dev tools in dev mode
  if (process.env.NODE_ENV === 'dev') mainWindow.webContents.openDevTools();
}

app.whenReady().then(() => {
  createWindow();
  require('./src/main/ipcHandlers')(ipcMain, store, mainWindow);
});

app.on('window-all-closed', () => {
  require('./src/main/connection/connectionManager').disconnect().catch(() => {});
  app.quit();
});
