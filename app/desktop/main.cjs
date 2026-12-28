const { app, BrowserWindow, dialog, ipcMain, Menu, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { openDocument, exportDocument, applyDocument, read, integer } = require('../core/save.cjs');
const { loadCatalog, normaliseCatalog, unlockRewards, rewardStatus, GROUPS } = require('../core/catalog.cjs');
const fleet = require('../core/fleet.cjs');
const mods = require('../core/mods.cjs');
const { readBounded, writeFileAtomically, publishCopy } = require('../core/files.cjs');
const { demo } = require('../core/demo.cjs');
const { detectProfiles, profileFiles, detectGame, requireClosedGame } = require('../core/discover.cjs');
const builtin = normaliseCatalog(require('../catalog/default.json'));

const index = path.join(__dirname, '../ui/index.html');
const icon = path.join(__dirname, '../ui/assets/auralis.ico');
const { version } = require('../../package.json');
const resources = {
  patches: 'https://www.nomanssky.com/release-log/',
  voyagers: 'https://www.nomanssky.com/voyagers-update/',
  seeds: 'https://www.nmseeds.club/Seeds/Search/ship.html',
};

async function createDesktop({ show = true } = {}) {
  await app.whenReady();
  const directory = app.getPath('userData');
  const gameConfig = path.join(directory, 'installation.json');
  const catalogFile = path.join(directory, 'catalog.json');
  const stored = await readBounded(gameConfig, 65536).then((bytes) => JSON.parse(bytes.toString())).catch(() => null);
  const state = {
    account: null, slot: null, context: 'base', found: [],
    catalog: await loadCatalog(catalogFile, builtin).catch(() => builtin),
    modView: typeof stored?.game === 'string' ? await mods.listMods(stored.game).catch(() => null) : null,
  };
  let busy = false;

  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    title: 'Auralis NMS · OscarD0823', width: 1400, height: 935, minWidth: 920, minHeight: 670,
    show: false, backgroundColor: '#131313', autoHideMenuBar: true, icon,
    ...(process.platform === 'win32' ? { titleBarStyle: 'hidden', titleBarOverlay: { color: '#171717', symbolColor: '#ddd4c9', height: 48 } } : {}),
    webPreferences: {
      sandbox: true, contextIsolation: true, nodeIntegration: false, devTools: !app.isPackaged,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.on('page-title-updated', (event) => event.preventDefault());
  win.webContents.session.setPermissionCheckHandler(() => false);
  win.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));

  function summary(document) {
    if (!document) return null;
    return {
      filename: document.filename, format: document.format, dirty: document.dirty, demo: Boolean(document.demo),
      writable: Boolean(document.writable), pendingApply: Boolean(document.pendingApply), savedAs: document.savedAs || '', version: integer(read(document.root, 'Version')),
    };
  }

  function snapshot() {
    const player = state.slot?.contexts.find((entry) => entry.id === state.context)?.player;
    return {
      appVersion: version, catalog: state.catalog,
      account: summary(state.account), slot: summary(state.slot),
      context: state.context,
      contexts: state.slot?.contexts.map(({ id, label }) => ({ id, label })) ?? [],
      unlocked: Object.fromEntries(Object.keys(GROUPS).map((kind) => [kind, [...rewardStatus(state.account, kind)]])),
      rewardLists: Object.fromEntries(Object.entries(GROUPS).map(([kind, key]) => [kind, Array.isArray(read(state.account?.settings, key))])),
      ships: player ? fleet.describeShips(player, state.catalog) : [],
      corvettes: player ? fleet.describeCorvettes(player) : [],
      frigates: player ? fleet.describeFrigates(player) : [],
      mods: state.modView,
      found: state.found.map(({ name, profile, label, modified }, id) => ({ id, name, profile, label, modified })),
    };
  }

  async function chooseFile(title, extensions) {
    const choice = await dialog.showOpenDialog(win, { title, properties: ['openFile'], filters: [{ name: title, extensions }] });
    return choice.canceled ? null : choice.filePaths[0];
  }

  async function chooseFolder(title) {
    const choice = await dialog.showOpenDialog(win, { title, properties: ['openDirectory'] });
    return choice.canceled ? null : choice.filePaths[0];
  }

  async function chooseOutput(filename, title) {
    const result = await dialog.showSaveDialog(win, {
      title, defaultPath: path.join(app.getPath('documents'), filename),
      filters: [{ name: 'Archivo JSON', extensions: ['json'] }], properties: ['showOverwriteConfirmation'],
    });
    return result.canceled ? null : result.filePath;
  }

  async function confirm(message, detail, button) {
    const { response } = await dialog.showMessageBox(win, {
      type: 'question', message, detail, buttons: ['Cancelar', button], defaultId: 0, cancelId: 0, noLink: true,
    });
    return response === 1;
  }

  async function load(file, purpose) {
    if (!file) return;
    const document = await openDocument(file);
    if (purpose && document.kind !== purpose) throw new Error(purpose === 'account' ? 'Elige el archivo de cuenta, normalmente accountdata.hg.' : 'Elige un archivo de partida.');
    const existing = state[document.kind];
    if (existing?.dirty && !await confirm('¿Abrir otro archivo?', `${existing.filename} tiene cambios pendientes.`, 'Descartar borrador')) return;
    if (document.kind === 'slot') state.context = document.contexts[0].id;
    state[document.kind] = document;
    return `Se abrió ${document.filename}.`;
  }

  function documentFor(kind) {
    const selected = kind === 'account' ? state.account : kind === 'slot' ? state.slot : null;
    if (!selected) throw new Error('Abre el archivo que quieres editar.');
    return selected;
  }

  function gameFolder() {
    if (!state.modView?.root) throw new Error('Selecciona primero la instalación de No Man’s Sky.');
    return state.modView.root;
  }

  async function selectGame(directoryName) {
    if (!directoryName) return;
    const next = await mods.listMods(directoryName);
    await writeFileAtomically(gameConfig, JSON.stringify({ game: next.root }));
    state.modView = next;
    return 'Instalación conectada.';
  }

  const commands = {
    state: () => {},
    'discover:local': async () => {
      state.found = await detectProfiles();
      return state.found.length ? 'Se encontraron archivos de guardado.' : 'No hay perfiles en la carpeta habitual de Steam o GOG.';
    },
    'discover:folder': async () => {
      const folder = await chooseFolder('Seleccionar carpeta de guardados');
      if (!folder) return;
      state.found = await profileFiles(folder);
      if (!state.found.length) return 'Esta carpeta no contiene partidas HG ni copias JSON.';
    },
    'open:found': ({ id }) => load(Number.isInteger(id) ? state.found[id]?.file : null),
    'open:file': async ({ purpose }) => load(await chooseFile('Guardado de No Man’s Sky', ['hg', 'json']), purpose),
    'open:demo': async () => {
      if ((state.account?.dirty || state.slot?.dirty) && !await confirm('¿Abrir la demostración?', 'Hay borradores pendientes en el espacio de trabajo.', 'Descartar borradores')) return;
      Object.assign(state, demo(builtin), { context: 'base' });
      return 'Demostración cargada.';
    },
    'context:select': ({ id }) => {
      if (!state.slot?.contexts.some((entry) => entry.id === id)) throw new Error('Ese contexto no está disponible.');
      state.context = id;
    },
    'save:copy': async ({ kind }) => {
      const document = documentFor(kind);
      const name = path.parse(document.filename).name;
      const output = await chooseOutput(`${name}-auralis.json`, 'Guardar una copia JSON');
      if (!output) return;
      await exportDocument(document, output);
      return `Copia creada en ${path.basename(output)}.`;
    },
    'save:apply': async ({ kind }) => {
      const document = documentFor(kind);
      await requireClosedGame();
      if (!document.writable || (!document.dirty && !document.pendingApply)) return;
      if (!await confirm('¿Aplicar cambios al archivo?', `${document.filename}\nSe creará un respaldo antes de escribir.`, 'Aplicar cambios')) return;
      await applyDocument(document, path.join(directory, 'backups'));
      return 'Cambios aplicados y respaldo creado.';
    },
    'save:backups': async () => {
      const backups = path.join(directory, 'backups');
      await fs.mkdir(backups, { recursive: true });
      const error = await shell.openPath(backups);
      if (error) throw new Error(error);
    },
    'reward:unlock': (payload) => {
      const count = unlockRewards(state.account, state.catalog, payload);
      return count ? `${count} ${count === 1 ? 'recompensa añadida' : 'recompensas añadidas'} al borrador de cuenta.` : 'Esas recompensas ya están desbloqueadas.';
    },
    'ship:update': (payload) => fleet.updateShip(state.slot, state.catalog, { ...payload, context: state.context }) ? 'Nave actualizada en el borrador.' : 'La nave ya tiene esos valores.',
    'frigate:update': (payload) => fleet.updateFrigate(state.slot, { ...payload, context: state.context }) ? 'Fragata actualizada en el borrador.' : 'La fragata ya tiene esos valores.',
    'corvette:update': (payload) => fleet.updateCorvette(state.slot, state.catalog, { ...payload, context: state.context }) ? 'Pieza actualizada en el borrador.' : 'La pieza ya tiene esos valores.',
    'corvette:export': async (payload) => {
      const content = fleet.blueprint(state.slot, { ...payload, context: state.context });
      const output = await chooseOutput(`corbeta-${payload.index + 1}-plano.json`, 'Exportar plano de corbeta');
      if (!output) return;
      if (!/\.json$/i.test(output)) throw new Error('Usa la extensión .json para el plano.');
      await publishCopy(output, `${content}\n`);
      return 'Plano de corbeta exportado.';
    },
    'corvette:import': async (payload) => {
      const file = await chooseFile('Plano de corbeta', ['json']);
      if (!file || !await confirm('¿Sustituir las piezas de esta corbeta?', 'El plano se aplicará al borrador del guardado.', 'Importar plano')) return;
      const content = (await readBounded(file, 12 * 1024 * 1024)).toString('utf8');
      if (fleet.importBlueprint(state.slot, { ...payload, context: state.context }, content)) return 'Plano aplicado al borrador.';
    },
    'mods:auto': async () => {
      const root = await detectGame();
      if (!root) throw new Error('No se encontró No Man’s Sky en las bibliotecas de Steam. Elige la carpeta de instalación.');
      return selectGame(root);
    },
    'mods:game': async () => selectGame(await chooseFolder('Seleccionar instalación de No Man’s Sky')),
    'mods:refresh': async () => { state.modView = await mods.listMods(gameFolder()); },
    'mods:install': async ({ method }) => {
      const root = gameFolder();
      const source = method === 'folder' ? await chooseFolder('Seleccionar carpeta del mod') : await chooseFile('Mod ZIP de No Man’s Sky', ['zip']);
      if (!source) return;
      await requireClosedGame();
      const name = await mods.installMod(root, source);
      state.modView = await mods.listMods(root);
      return `${name} se instaló.`;
    },
    'mods:move': async (payload) => {
      const root = gameFolder();
      const row = state.modView.mods.find((entry) => entry.key === payload.key && entry.state === payload.state);
      if (!row) throw new Error('El mod ya no está disponible. Actualiza la lista.');
      if (payload.action === 'uninstall' && !await confirm('¿Desinstalar este mod?', `${row.name} se podrá recuperar desde Desinstalados.`, 'Desinstalar')) return;
      await requireClosedGame();
      await mods.moveMod(root, payload);
      state.modView = await mods.listMods(root);
      return 'Biblioteca de mods actualizada.';
    },
    'mods:enable-all': async () => {
      const root = gameFolder();
      await requireClosedGame();
      const changed = await mods.enableGameMods(root);
      state.modView = await mods.listMods(root);
      return changed ? 'La carga de mods está habilitada en el juego.' : 'La carga de mods ya está habilitada.';
    },
    'catalog:import': async ({ version }) => {
      const file = await chooseFile('Catálogo JSON de No Man’s Sky', ['json']);
      if (!file) return;
      const next = await loadCatalog(file, state.catalog, version);
      await writeFileAtomically(catalogFile, `${JSON.stringify(next)}\n`);
      state.catalog = next;
      return `Catálogo ${next.game} cargado.`;
    },
    'catalog:reset': async () => {
      await writeFileAtomically(catalogFile, `${JSON.stringify(builtin)}\n`);
      state.catalog = builtin;
      return `Catálogo ${builtin.game} restaurado.`;
    },
    'resource:open': async ({ id }) => {
      if (!Object.hasOwn(resources, id)) throw new Error('Enlace desconocido.');
      await shell.openExternal(resources[id]);
    },
  };

  ipcMain.handle('auralis:call', async (event, command, payload) => {
    if (event.sender !== win.webContents || event.senderFrame?.url !== pathToFileURL(index).href || !Object.hasOwn(commands, command)) return { error: 'Operación no disponible.' };
    if (busy) return { error: 'Hay una operación en curso.' };
    busy = true;
    try {
      const message = await commands[command](payload);
      return { state: snapshot(), message };
    } catch (error) {
      return { error: error.message || 'No se pudo completar la operación.' };
    } finally {
      busy = false;
    }
  });

  let canClose = false;
  win.on('close', (event) => {
    if (canClose) return;
    if (busy) {
      event.preventDefault();
      return;
    }
    if (!state.account?.dirty && !state.slot?.dirty) return;
    event.preventDefault();
    confirm('¿Cerrar el hangar?', 'Hay cambios pendientes. Puedes guardarlos en una copia JSON.', 'Cerrar y descartar').then((ok) => {
      if (ok && !win.isDestroyed()) {
        canClose = true;
        win.close();
      }
    });
  });
  win.once('closed', () => ipcMain.removeHandler('auralis:call'));
  await win.loadFile(index);
  if (show && !win.isDestroyed()) win.show();
  return win;
}

module.exports = { createDesktop };
