const { app, BrowserWindow, globalShortcut, ipcMain, screen } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { readBounded, writeFileAtomically } = require('../core/files.cjs');
const { createGameControls, gameBindings, gameKey } = require('./game-controls.cjs');

const panelFile = path.join(__dirname, '../ui/live.html');
const accelerator = 'Control+Shift+F10';

async function createLivePanel({ owner, directory, icon, gameRoot, visible = true, controls }) {
  const gameControls = controls ?? createGameControls({ resources: process.resourcesPath, packaged: app.isPackaged });
  const bindingsFile = path.join(directory, 'live-controls.json');
  let bindings = await readBounded(bindingsFile, 32768).then((data) => gameBindings(JSON.parse(data.toString()))).catch(() => gameBindings());
  let panel;
  let loading;
  let busy = false;
  let disposed = false;
  let registered = false;

  async function showPanel() {
    if (disposed) return;
    if (panel?.isVisible()) {
      panel.hide();
      return;
    }
    if (loading) return loading;
    if (!panel || panel.isDestroyed()) {
      const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
      const width = Math.min(390, workArea.width);
      const height = Math.min(450, workArea.height);
      panel = new BrowserWindow({
        title: 'Auralis NMS · En vivo', width, height, x: workArea.x + Math.max(0, workArea.width - width - 24),
        y: workArea.y + Math.min(68, workArea.height - height),
        show: false, frame: false, resizable: false, maximizable: false,
        skipTaskbar: true, alwaysOnTop: true, backgroundColor: '#1d1a17', icon,
        webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, devTools: !app.isPackaged, preload: path.join(__dirname, 'live-preload.cjs') },
      });
      panel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      panel.webContents.on('will-navigate', (event) => event.preventDefault());
      loading = panel.loadFile(panelFile).finally(() => { loading = null; });
      await loading;
    }
    if (disposed || !panel || panel.isDestroyed()) return;
    if (visible) panel.show();
    panel.webContents.send('auralis:live-refresh');
  }

  function hide() {
    if (panel && !panel.isDestroyed()) panel.hide();
  }

  const commands = {
    state: async () => ({ bindings, shortcut: registered, game: await gameControls.probe(await gameRoot()) }),
    bindings: async (input) => {
      const next = gameBindings(input);
      await writeFileAtomically(bindingsFile, JSON.stringify(next));
      bindings = next;
      return { bindings };
    },
    game: async ({ action }) => {
      const message = await gameControls.send(await gameRoot(), gameKey(action, bindings));
      hide();
      return { message };
    },
    editor: ({ route }) => {
      if (route !== 'modules' && route !== 'ships') throw new Error('Sección desconocida.');
      hide();
      if (visible) {
        if (owner.isMinimized()) owner.restore();
        owner.show();
      }
      owner.webContents.send('auralis:route', route);
      return {};
    },
    close: () => { hide(); return {}; },
  };

  ipcMain.handle('auralis:live-call', async (event, command, data) => {
    if (!panel || event.sender !== panel.webContents || event.senderFrame?.url !== pathToFileURL(panelFile).href || !Object.hasOwn(commands, command)) {
      return { error: 'Operación no disponible.' };
    }
    if (busy) return { error: 'Hay una operación en curso.' };
    busy = true;
    try {
      return await commands[command](data ?? {});
    } catch (error) {
      return { error: error.message || 'No se pudo completar la operación.' };
    } finally {
      busy = false;
    }
  });

  if (visible) {
    registered = globalShortcut.register(accelerator, () => {
      showPanel().catch((error) => console.error('No se pudo abrir el panel en vivo.', error));
    });
  }
  owner.once('closed', () => {
    disposed = true;
    if (registered) globalShortcut.unregister(accelerator);
    ipcMain.removeHandler('auralis:live-call');
    if (panel && !panel.isDestroyed()) panel.destroy();
  });
  return { showPanel };
}

module.exports = { createLivePanel };
