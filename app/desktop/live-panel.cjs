const { app, BrowserWindow, globalShortcut, ipcMain, screen } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { readBounded, writeFileAtomically } = require('../core/files.cjs');
const { createGameControls, gameBindings, gameKey, PAD_BUTTONS } = require('./game-controls.cjs');

const panelFile = path.join(__dirname, '../ui/live.html');
const accelerator = 'Control+Shift+F10';
const panelHeight = (input) => input === 'gamepad' ? 609 : 520;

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
    if (loading) return loading;
    if (!panel || panel.isDestroyed()) {
      const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
      const width = Math.min(404, workArea.width);
      const height = Math.min(panelHeight(bindings.input), workArea.height);
      panel = new BrowserWindow({
        title: 'Auralis NMS · En vivo', width, height, x: workArea.x + Math.max(0, workArea.width - width - 24),
        y: workArea.y + Math.min(68, workArea.height - height),
        show: false, frame: false, resizable: false, maximizable: false,
        skipTaskbar: true, alwaysOnTop: true, backgroundColor: '#1d1a17', icon,
        webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, devTools: !app.isPackaged, preload: path.join(__dirname, 'live-preload.cjs') },
      });
      panel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      panel.webContents.on('will-navigate', (event) => event.preventDefault());
      panel.setAlwaysOnTop(true, 'screen-saver');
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

  async function pressPad(button) {
    const message = await gameControls.pressPad(await gameRoot(), button);
    if (visible && panel?.isVisible()) panel.moveTop();
    return { message };
  }

  const commands = {
    state: async () => {
      const root = await gameRoot();
      const game = await gameControls.probe(root);
      return { bindings, shortcut: registered, game, gamepad: Boolean(root) && await gameControls.probePad(root) };
    },
    bindings: async (input) => {
      const next = gameBindings(input);
      await writeFileAtomically(bindingsFile, JSON.stringify(next));
      if (bindings.input === 'gamepad' && next.input !== 'gamepad') gameControls.stopPad();
      if (panel && next.input !== bindings.input) {
        const { workArea } = screen.getDisplayMatching(panel.getBounds());
        panel.setContentSize(panel.getContentSize()[0], Math.min(panelHeight(next.input), workArea.height));
      }
      bindings = next;
      return { bindings };
    },
    game: async ({ action }) => {
      const key = gameKey(action, bindings);
      if (bindings.input === 'gamepad') return pressPad(action === 'inventory' ? 'view' : 'down');
      const root = await gameRoot();
      const message = bindings.input === 'manual' ? await gameControls.focus(root) : await gameControls.send(root, key);
      hide();
      return { message };
    },
    pad: async ({ button }) => {
      if (bindings.input !== 'gamepad' || !PAD_BUTTONS.has(button)) throw new Error('Comando del mando no disponible.');
      return pressPad(button);
    },
    'pad-connect': async () => {
      if (bindings.input !== 'gamepad') throw new Error('Selecciona Mando Xbox virtual.');
      return { message: await gameControls.connectPad(await gameRoot()) };
    },
    editor: ({ route }) => {
      if (!['modules', 'ships', 'corvettes', 'freighter'].includes(route)) throw new Error('Sección desconocida.');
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
      if (panel?.isVisible()) return hide();
      showPanel().catch((error) => console.error('No se pudo abrir el panel en vivo.', error));
    });
  }
  owner.once('closed', () => {
    disposed = true;
    gameControls.stopPad();
    if (registered) globalShortcut.unregister(accelerator);
    ipcMain.removeHandler('auralis:live-call');
    if (panel && !panel.isDestroyed()) panel.destroy();
  });
  return { showPanel };
}

module.exports = { createLivePanel };
