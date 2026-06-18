import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'node:path';
import started from 'electron-squirrel-startup';
import RCUController from '@/services/controller';

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (started) {
  app.quit();
}

let rcu;

const createWindow = () => {
  const mainWindow = new BrowserWindow({
    width: 800,
    height: 800,
    title: "GNT Rhythmn Glow",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`));
  }
};

app.whenReady().then(() => {
  rcu = new RCUController("192.168.2.7", 1234);
  setupIpcHandlers();
  createWindow();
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
function setupIpcHandlers() {
  ipcMain.handle('setGroup', async (event, group, value) => {
    try {
      rcu.setGroupState(group, value);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('setMultipleGroup', async (event, groupSettings) => {
    try {
      rcu.setMultipleGroupStates(groupSettings);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  })
};