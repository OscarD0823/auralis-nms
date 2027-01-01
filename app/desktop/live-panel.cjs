const { app, BrowserWindow, globalShortcut, ipcMain, screen } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { readBounded, writeFileAtomically } = require('../core/files.cjs');
const { createGameControls, gameBindings, gameKey, PAD_BUTTONS } = require('./game-controls.cjs');

const panelFile = path.join(__dirname, '../ui/live.html');
const accelerator = 'Control+Shift+F10';
const padKeys = {
  quick: 'F1', view: 'F2', left: 'F3', up: 'F4', down: 'F5', right: 'F6',
  a: 'F7', b: 'F8', x: 'F9', rb: 'F11', mode: 'F12',
  'a-hold': 'Alt+F7',
};
const padAccelerator = (key) => `Control+Shift+${key}`;
const panelHeight = (input) => input === 'gamepad' ? 640 : 551;

async function createLivePanel({ owner, directory, icon, gameRoot, visible = true, controls }) {
  const gameControls = controls ?? createGameControls({ resources: process.resourcesPath, packaged: app.isPackaged });
  const bindingsFile = path.join(directory, 'live-controls.json');
  let bindings = await readBounded(bindingsFile, 32768).then((data) => gameBindings(JSON.parse(data.toString()))).catch(() => gameBindings());
  let panel;
  let loading;
  let busy = false;
  let disposed = false;
  let registered = false;
  let padShortcuts = {};

  const isPanelVisible = () => panel && !panel.isDestroyed() && panel.isVisible();

  function updatePadShortcuts() {
    if (process.platform === 'win32' && isPanelVisible() && bindings.input === 'gamepad') {
      for (const [control, key] of Object.entries(padKeys)) {
        if (padShortcuts[control]) continue;
        if (globalShortcut.register(padAccelerator(key), () => {
          if (isPanelVisible() && !busy) panel.webContents.send('auralis:live-hotkey', control);
        })) padShortcuts[control] = key;
      }
    } else {
      for (const key of Object.values(padShortcuts)) globalShortcut.unregister(padAccelerator(key));
      padShortcuts = {};
    }
  }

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
        skipTaskbar: true, alwaysOnTop: true, focusable: bindings.input !== 'gamepad', backgroundColor: '#1d1a17', icon,
        webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, devTools: !app.isPackaged, preload: path.join(__dirname, 'live-preload.cjs') },
      });
      panel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      panel.webContents.on('will-navigate', (event) => event.preventDefault());
      panel.on('closed', updatePadShortcuts);
      panel.setAlwaysOnTop(true, 'screen-saver');
      loading = panel.loadFile(panelFile).finally(() => { loading = null; });
      await loading;
    }
    if (disposed || !panel || panel.isDestroyed()) return;
    if (visible) {
      if (bindings.input === 'gamepad') {
        panel.showInactive();
        panel.moveTop();
      } else {
        panel.show();
      }
    }
    updatePadShortcuts();
    panel.webContents.send('auralis:live-refresh');
  }

  function hide() {
    if (panel && !panel.isDestroyed()) panel.hide();
    updatePadShortcuts();
  }

  async function pressPad(button, options) {
    const message = await gameControls.pressPad(await gameRoot(), button, options);
    if (visible && isPanelVisible()) panel.moveTop();
    return { message };
  }

  const commands = {
    state: async () => {
      const root = await gameRoot();
      const game = await gameControls.probe(root);
      return { bindings, shortcut: registered, game, gamepad: Boolean(root) && await gameControls.probePad(root), padShortcuts };
    },
    bindings: async (input) => {
      const next = gameBindings(input);
      await writeFileAtomically(bindingsFile, JSON.stringify(next));
      if (bindings.input === 'gamepad' && next.input !== 'gamepad') gameControls.stopPad();
      if (panel && next.input !== bindings.input) {
        panel.setFocusable(next.input !== 'gamepad');
        const { workArea } = screen.getDisplayMatching(panel.getBounds());
        panel.setContentSize(panel.getContentSize()[0], Math.min(panelHeight(next.input), workArea.height));
      }
      bindings = next;
      updatePadShortcuts();
      return { bindings, padShortcuts };
    },
    game: async ({ action }) => {
      const key = gameKey(action, bindings);
      if (bindings.input === 'gamepad') return pressPad(action === 'inventory' ? 'view' : 'down');
      const root = await gameRoot();
      const message = bindings.input === 'manual' ? await gameControls.focus(root) : await gameControls.send(root, key);
      hide();
      return { message };
    },
    pad: async ({ button, shortcut }) => {
      if (bindings.input !== 'gamepad' || !PAD_BUTTONS.has(button)) throw new Error('Comando del mando no disponible.');
      return pressPad(button, { focus: shortcut !== true });
    },
    'pad-connect': async () => {
      if (bindings.input !== 'gamepad') throw new Error('Selecciona Mando Xbox virtual.');
      return { message: await gameControls.connectPad(await gameRoot()) };
    },
    editor: ({ route }) => {
      if (!['modules', 'ships', 'corvettes', 'freighter', 'frigates', 'settlements', 'technology'].includes(route)) throw new Error('Sección desconocida.');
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
      if (isPanelVisible()) return hide();
      showPanel().catch((error) => console.error('No se pudo abrir el panel en vivo.', error));
    });
  }
  owner.once('closed', () => {
    disposed = true;
    gameControls.stopPad();
    if (registered) globalShortcut.unregister(accelerator);
    ipcMain.removeHandler('auralis:live-call');
    if (panel && !panel.isDestroyed()) panel.destroy();
    panel = null;
    updatePadShortcuts();
  });
  return { showPanel };
}

module.exports = { createLivePanel };
