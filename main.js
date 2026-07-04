const { app, BrowserWindow } = require('electron');
const path = require('path');
const { autoUpdater } = require('electron-updater');

// Configure autoUpdater logger
autoUpdater.logger = console;


function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    title: "PDF Editor Pro — Developed by Mahendra K. Hota",
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  // Remove menu bar
  win.setMenuBarVisibility(false);

  win.loadFile('index.html');

  // Open the DevTools to debug script/resource errors
  // win.webContents.openDevTools();

  // Redirect console messages to terminal stdout
  win.webContents.on('console-message', (event, level, message, line, sourceId) => {
    console.log(`[Renderer Console] ${message} (Line ${line} of ${path.basename(sourceId)})`);
  });
}

app.whenReady().then(() => {
  createWindow();

  // Check for updates and notify the user
  autoUpdater.checkForUpdatesAndNotify().catch((err) => {
    console.error("Failed to check for updates:", err);
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
