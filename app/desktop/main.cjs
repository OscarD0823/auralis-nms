const { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { openDocument, exportDocument, applyDocument, read, list, integer } = require('../core/save.cjs');
const { loadCatalog, normaliseCatalog, unlockRewards, rewardStatus, plainId, GROUPS } = require('../core/catalog.cjs');
const fleet = require('../core/fleet.cjs');
const { describeInventories, updateCharge, validAdditions } = require('../core/inventories.cjs');
const { describeSettlements, updateSettlement } = require('../core/settlements.cjs');
const { describeBlueprints, unlockBlueprints } = require('../core/technology.cjs');
const mods = require('../core/mods.cjs');
const modules = require('../core/modules.cjs');
const { backupFile, backupFiles } = require('../core/backups.cjs');
const { seedEntry, validateSeedBank, mergeSeedEntries, installedSeeds, parseSeedList, compareObserved } = require('../core/seeds.cjs');
const { hangarContext, hangarCandidates, fleetEntries, nextFeatured } = require('../core/hangar.cjs');
const { comparePi, piFamilies, piVersion } = require('../core/pi.cjs');
const { readBounded, writeFileAtomically, publishCopy } = require('../core/files.cjs');
const { demo } = require('../core/demo.cjs');
const { detectProfiles, profileFiles, detectGame, requireClosedGame } = require('../core/discover.cjs');
const { createLivePanel } = require('./live-panel.cjs');
const builtin = normaliseCatalog(require('../catalog/default.json'));

const index = path.join(__dirname, '../ui/index.html');
const icon = path.join(__dirname, '../ui/assets/auralis.ico');
const { version } = require('../../package.json');
const resources = {
  patches: 'https://www.nomanssky.com/release-log/',
  voyagers: 'https://www.nomanssky.com/voyagers-update/',
  archive: 'https://www.nomanssky.com/worlds-part-ii-update/',
  adrift: 'https://www.nomanssky.com/2024/05/expedition-thirteen-adrift/',
  seeds: 'https://www.nmseeds.club/Seeds/Search/ship.html',
  pi: 'https://github.com/zencq/Pi',
  twitch: 'https://cloud.nomanssky.com/twitch',
};

function unlockedFor(account) {
  return Object.fromEntries(Object.keys(GROUPS).map((kind) => [kind, [...rewardStatus(account, kind)]]));
}

async function createDesktop({ show = true, discoverLocal = true, ensureGameClosed = requireClosedGame, liveControls } = {}) {
  await app.whenReady();
  const directory = app.getPath('userData');
  const gameConfig = path.join(directory, 'installation.json');
  const catalogFile = path.join(directory, 'catalog.json');
  const recentFile = path.join(directory, 'recent-saves.json');
  const seedFile = path.join(directory, 'semillas.json');
  const hangarFile = path.join(directory, 'hangar.json');
  const photos = path.join(directory, 'hangar-fotos');
  const backupRoot = path.join(directory, 'backups');
  const chargeHistory = path.join(directory, 'ranuras-supercargadas');
  const stored = await readBounded(gameConfig, 65536).then((bytes) => JSON.parse(bytes.toString())).catch(() => null);
  const recent = await readBounded(recentFile, 65536).then((bytes) => JSON.parse(bytes.toString())).catch(() => null);
  const sources = discoverLocal ? await detectProfiles().catch(() => []) : [];
  const game = typeof stored?.game === 'string' ? stored.game : discoverLocal ? await detectGame() : null;
  const active = new Set(sources.map((file) => path.dirname(file.file)));
  const startupFiles = [recent?.account, recent?.slot].filter((file) => typeof file === 'string');
  if (active.size === 1) startupFiles.push(sources[0].file);
  const startup = await backupFiles(startupFiles, backupRoot);
  const seedBank = await readBounded(seedFile, 8 * 1024 * 1024).then((bytes) => ({ entries: validateSeedBank(JSON.parse(bytes.toString())) }))
    .catch((error) => error.code === 'ENOENT' ? { entries: [] } : { entries: [], error: 'No se pudo leer el banco de semillas local.' });
  const savedHangar = await readBounded(hangarFile, 65536).then((bytes) => JSON.parse(bytes.toString())).catch(() => ({}));
  const labels = new Map(Object.entries(savedHangar?.labels ?? {}).filter(([id, name]) => /^[a-f0-9]{24}$/.test(id) && typeof name === 'string' && name.length <= 60));
  const photoLinks = new Map(Object.entries(savedHangar?.photoLinks ?? {}).filter(([id, signature]) => /^[a-f0-9]{24}$/.test(id) && typeof signature === 'string' && /^[a-f0-9]{64}$/.test(signature)));
  let preview = null;
  let previewSource = null;
  const state = {
    account: null, slot: null, context: 'base', found: sources, accountSaved: unlockedFor(null),
    recent: { account: recent?.account, slot: recent?.slot }, backup: startup.completed.at(-1) ?? null, backupError: startup.errors[0] ?? '',
    seeds: seedBank.entries, seedError: seedBank.error, comparison: null, featured: null, featuredCount: 0,
    catalog: await loadCatalog(catalogFile, builtin).catch(() => builtin),
    modView: game ? await mods.listMods(game).catch(() => null) : null,
  };
  let lastFeatured = typeof savedHangar?.last === 'string' ? savedHangar.last : '';
  let busy = false;
  if (!await readHangarProfile(sources) && typeof state.recent.slot === 'string') {
    const previous = await openDocument(state.recent.slot).catch(() => null);
    if (previous?.kind === 'slot') preview = previous;
  }
  await loadFeatured(true, { preferPhotos: true });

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
  const livePanel = await createLivePanel({
    owner: win, directory, icon, visible: show, controls: liveControls,
    gameRoot: () => state.modView?.root ?? (discoverLocal ? detectGame() : null),
  });

  function summary(document) {
    if (!document) return null;
    return {
      filename: document.filename, format: document.format, dirty: document.dirty, demo: Boolean(document.demo),
      writable: Boolean(document.writable), paired: Boolean(document.paired), pendingApply: Boolean(document.pendingApply), savedAs: document.savedAs || '', version: integer(read(document.root, 'Version')),
    };
  }

  function snapshot() {
    const player = state.slot?.contexts.find((entry) => entry.id === state.context)?.player;
    const sameProfile = state.account?.file && state.slot?.file && path.dirname(state.account.file) === path.dirname(state.slot.file);
    const rewardPlayer = sameProfile || (state.account?.demo && state.slot?.demo) ? player : null;
    return {
      appVersion: version, catalog: state.catalog,
      account: summary(state.account), slot: summary(state.slot),
      backup: state.backup, backupError: state.backupError,
      context: state.context,
      contexts: state.slot?.contexts.map(({ id, label }) => ({ id, label })) ?? [],
      unlocked: unlockedFor(state.account), savedRewards: state.accountSaved,
      redeemed: {
        twitch: list(rewardPlayer, 'RedeemedTwitchRewards').map(plainId).filter(Boolean),
        expedition: list(rewardPlayer, 'RedeemedSeasonRewards').map(plainId).filter(Boolean),
      },
      rewardLists: Object.fromEntries(Object.entries(GROUPS).map(([kind, key]) => [kind, Array.isArray(read(state.account?.settings, key))])),
      ships: player ? fleet.describeShips(player, state.catalog) : [],
      archivedShips: player ? fleet.describeArchivedShips(player) : [],
      rareShips: player ? fleet.describeRareDesigns(player) : null,
      corvettes: player ? fleet.describeCorvettes(player) : [],
      freighter: player ? fleet.describeFreighter(player) : null,
      frigates: player ? fleet.describeFrigates(player) : [],
      settlements: describeSettlements(state.slot, state.context),
      inventories: describeInventories(state.slot, state.context),
      blueprints: describeBlueprints(state.slot, state.context),
      modules: modules.describeModules(state.slot, state.context),
      seeds: state.seeds, seedError: state.seedError, comparison: state.comparison, piFamilies, piVersion,
      mods: state.modView,
      featured: state.featured, featuredCount: state.featuredCount,
      hangarProfile: previewSource && !state.slot?.demo ? {
        name: previewSource.name, profile: previewSource.profile, label: previewSource.label, modified: previewSource.modified,
      } : null,
      found: state.found.map(({ name, profile, label, modified }, id) => ({ id, name, profile, label, modified })),
    };
  }

  function photoFile(id) {
    return path.join(photos, `${id}.jpg`);
  }

  async function rememberFeature() {
    await writeFileAtomically(hangarFile, JSON.stringify({
      last: lastFeatured, labels: Object.fromEntries(labels), photoLinks: Object.fromEntries(photoLinks),
    }));
  }

  async function readHangarProfile(files, preferred = state.recent.slot) {
    for (const candidate of hangarCandidates(files, preferred)) {
      const document = await openDocument(candidate.file).catch(() => null);
      if (document?.kind !== 'slot') continue;
      preview = document;
      previewSource = candidate;
      return true;
    }
    return false;
  }

  async function loadFeatured(advance = false, { preferPhotos = false, showActive = false } = {}) {
    const selected = state.slot?.demo ? state.slot : preview ?? state.slot;
    const entries = fleetEntries(selected, selected === state.slot ? state.context : hangarContext(selected), state.catalog);
    const previous = state.featured?.id ?? lastFeatured;
    const matchesPhoto = (entry) => !photoLinks.has(entry.id) || photoLinks.get(entry.id) === entry.appearance;
    let choices = entries;
    if (preferPhotos) {
      const known = new Set(await fs.readdir(photos).catch(() => []));
      const photographed = entries.filter((entry) => matchesPhoto(entry) && known.has(`${entry.id}.jpg`));
      if (photographed.length) choices = photographed;
    }
    const requested = showActive ? entries.find((item) => item.active) : !advance && entries.find((item) => item.id === previous);
    const entry = requested || nextFeatured(choices, previous);
    state.featuredCount = entries.length;
    if (!entry) {
      state.featured = null;
      return;
    }
    const image = matchesPhoto(entry) ? await readBounded(photoFile(entry.id), 3 * 1024 * 1024).catch(() => null) : null;
    state.featured = {
      ...entry, name: entry.name === entry.family ? labels.get(entry.id) || entry.name : entry.name,
      photo: image ? `data:image/jpeg;base64,${image.toString('base64')}` : '',
    };
    if (!selected?.file || (lastFeatured === entry.id && (!image || photoLinks.has(entry.id)))) return;
    if (image) photoLinks.set(entry.id, entry.appearance);
    lastFeatured = entry.id;
    await rememberFeature().catch((error) => {
      console.error('No se pudo recordar la nave destacada.', error.code ?? error.message);
    });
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
    const backup = await backupFile(document.file, backupRoot, { expectedHash: document.hash });
    const paths = { ...state.recent, [document.kind]: document.file };
    await writeFileAtomically(recentFile, JSON.stringify(paths));
    state.backup = backup;
    state.backupError = '';
    state.recent = paths;
    document.backup = backup;
    if (document.kind === 'slot') {
      state.context = hangarContext(document);
      document.chargedAdditions = await readBounded(path.join(chargeHistory, `${document.hash}.json`), 512 * 1024)
        .then((bytes) => validAdditions(JSON.parse(bytes.toString()))).catch(() => ({}));
    }
    if (document.kind === 'account') state.accountSaved = unlockedFor(document);
    state[document.kind] = document;
    if (document.kind === 'slot') {
      const source = state.found.find(({ file: candidate, name }) => candidate === file && /^save\d*\.hg$/i.test(name));
      if (source) await readHangarProfile(state.found, file);
      await loadFeatured();
    }
    return `Se abrió ${document.filename} con un respaldo de ${backup.count} ${backup.count === 1 ? 'archivo' : 'archivos'}.`;
  }

  function documentFor(kind) {
    const selected = kind === 'account' ? state.account : kind === 'slot' ? state.slot : null;
    if (!selected) throw new Error('Abre el archivo que quieres editar.');
    return selected;
  }

  function saveOptions(document) {
    return { beforeWrite: async (hash) => {
      const additions = validAdditions(document.chargedAdditions);
      if (!Object.values(additions).some((cells) => cells.length)) return;
      await fs.mkdir(chargeHistory, { recursive: true });
      await writeFileAtomically(path.join(chargeHistory, `${hash}.json`), JSON.stringify(additions));
    } };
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

  async function saveSeeds(entries) {
    if (state.seedError) throw new Error(state.seedError);
    await writeFileAtomically(seedFile, `${JSON.stringify({ schema: 1, entries }, null, 2)}\n`);
    state.seeds = entries;
    state.comparison = null;
  }

  async function addSeeds(incoming) {
    if (!incoming.length) return 'No se encontraron semillas compatibles en esta partida.';
    const { entries, added, updated } = mergeSeedEntries(state.seeds, incoming);
    if (!added && !updated) return 'El banco ya contiene esas semillas.';
    await saveSeeds(entries);
    return `${added} nuevas y ${updated} actualizadas en el banco de semillas.`;
  }

  const commands = {
    state: () => {},
    'live:open': () => livePanel.showPanel(),
    'hangar:next': () => loadFeatured(true),
    'hangar:open-profile': () => load(previewSource?.file, 'slot'),
    'hangar:refresh': async () => {
      if (!discoverLocal) throw new Error('Abre una partida del perfil local para actualizar el hangar.');
      const local = await detectProfiles();
      if (!await readHangarProfile(local)) throw new Error('Elige una ranura de Steam o PC para actualizar la flota.');
      state.found = local;
      await loadFeatured(false, { showActive: true });
      return 'Flota actualizada desde el guardado del juego.';
    },
    'hangar:photo': async () => {
      if (!state.featured) throw new Error('Selecciona primero una nave en el Hangar.');
      const file = await chooseFile('Foto de la nave destacada', ['jpg', 'jpeg', 'png', 'webp']);
      if (!file) return;
      let image = nativeImage.createFromBuffer(await readBounded(file, 24 * 1024 * 1024));
      if (image.isEmpty()) throw new Error('No se pudo abrir la foto.');
      const { width, height } = image.getSize();
      if (Math.max(width, height) > 1400) image = image.resize(width >= height ? { width: 1400 } : { height: 1400 });
      await fs.mkdir(photos, { recursive: true });
      await writeFileAtomically(photoFile(state.featured.id), image.toJPEG(87));
      photoLinks.set(state.featured.id, state.featured.appearance);
      await rememberFeature();
      await loadFeatured();
      return 'Foto guardada para la nave destacada.';
    },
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
      state.accountSaved = unlockedFor(state.account);
      await loadFeatured();
      return 'Demostración cargada.';
    },
    'context:select': async ({ id }) => {
      if (!state.slot?.contexts.some((entry) => entry.id === id)) throw new Error('Ese contexto no está disponible.');
      state.context = id;
      await loadFeatured();
    },
    'save:copy': async ({ kind }) => {
      const document = documentFor(kind);
      const name = path.parse(document.filename).name;
      const output = await chooseOutput(`${name}-auralis.json`, 'Guardar una copia JSON');
      if (!output) return;
      await exportDocument(document, output, saveOptions(document));
      return `Copia creada en ${path.basename(output)}.`;
    },
    'save:apply': async ({ kind }) => {
      const document = documentFor(kind);
      await ensureGameClosed();
      if (!document.writable || (!document.dirty && !document.pendingApply)) return;
      if (!await confirm('¿Aplicar cambios al archivo?', `${document.filename}\nSe creará un respaldo antes de escribir.`, 'Aplicar cambios')) return;
      await applyDocument(document, backupRoot, saveOptions(document));
      if (kind === 'account') state.accountSaved = unlockedFor(document);
      return 'Cambios aplicados y respaldo creado.';
    },
    'save:backup-now': async () => {
      const opened = [state.account, state.slot].filter((document) => document?.file);
      const files = opened.length ? opened.map((document) => document.file) : state.found.length ? [state.found[0].file] : [];
      if (!files.length) throw new Error('Abre un archivo real para preparar su respaldo.');
      const result = await backupFiles(files, backupRoot, 'manual');
      if (!result.completed.length || result.errors.length) throw new Error(result.errors[0] ?? 'No se pudo crear el respaldo.');
      state.backup = result.completed.at(-1);
      state.backupError = '';
      return 'Respaldo actualizado.';
    },
    'save:backups': async () => {
      await fs.mkdir(backupRoot, { recursive: true });
      const error = await shell.openPath(backupRoot);
      if (error) throw new Error(error);
    },
    'game:launch': async () => {
      if (!await detectGame()) throw new Error('No se encontró la instalación de Steam.');
      await shell.openExternal('steam://rungameid/275850');
      return 'Steam recibió la solicitud de inicio.';
    },
    'reward:unlock': (payload) => {
      const count = unlockRewards(state.account, state.catalog, payload);
      return count ? `${count} ${count === 1 ? 'recompensa añadida' : 'recompensas añadidas'} al borrador de cuenta.` : 'Esas recompensas ya están desbloqueadas.';
    },
    'ship:update': async (payload) => {
      const changed = fleet.updateShip(state.slot, state.catalog, { ...payload, context: state.context });
      if (changed) await loadFeatured();
      return changed ? 'Nave actualizada en el borrador.' : 'La nave ya tiene esos valores.';
    },
    'ship:add-rare': async (payload) => {
      const index = fleet.addRareShip(state.slot, { ...payload, context: state.context });
      await loadFeatured();
      return `Diseño añadido en la plaza ${index + 1} del hangar.`;
    },
    'ship:apply-design': async (payload) => {
      const changed = fleet.applyRareDesign(state.slot, state.catalog, { ...payload, context: state.context });
      if (changed) await loadFeatured();
      return changed ? 'Apariencia aplicada a la nave en el borrador.' : 'La nave ya tiene ese diseño.';
    },
    'settlement:update': (payload) => updateSettlement(state.slot, state.context, payload) ? 'Asentamiento actualizado en el borrador.' : 'El asentamiento ya tiene esos valores.',
    'slot:supercharge': (payload) => updateCharge(state.slot, state.context, payload) ? 'Ranura actualizada en el borrador.' : 'La ranura ya tiene ese estado.',
    'technology:unlock': (payload) => {
      const count = unlockBlueprints(state.slot, state.context, payload);
      return count ? `${count} ${count === 1 ? 'plano añadido' : 'planos añadidos'} al borrador.` : 'Los planos seleccionados ya están desbloqueados.';
    },
    'freighter:update': async (payload) => {
      const changed = fleet.updateFreighter(state.slot, { ...payload, context: state.context });
      if (changed) await loadFeatured();
      return changed ? 'Carguero actualizado en el borrador.' : 'El carguero ya tiene esos valores.';
    },
    'module:update': (payload) => modules.updateModule(state.slot, state.context, payload) ? 'Semilla actualizada en el borrador.' : 'El módulo ya tiene esa semilla.',
    'seed:from-module': async ({ key, id }) => {
      const module = modules.findModule(state.slot, state.context, key, id);
      const entry = seedEntry({ family: module.family, seed: module.seed, label: module.label.slice(0, 80), sources: [state.slot.demo ? 'Partida de demostración' : 'Módulos de la partida'] });
      if (state.seeds.some((saved) => saved.key === entry.key)) return 'Ya tienes esta combinación de módulo y semilla en el banco.';
      await saveSeeds([...state.seeds, entry]);
      return 'Semilla guardada en el banco.';
    },
    'seed:from-slot': () => addSeeds(installedSeeds(documentFor('slot'))),
    'seed:import-text': async () => {
      const file = await chooseFile('Lista de semillas', ['txt']);
      if (!file) return;
      return addSeeds(parseSeedList((await readBounded(file, 512 * 1024)).toString('utf8'), path.basename(file)));
    },
    'seed:save': async (input) => {
      const edited = state.seeds.find((saved) => saved.key === input.editKey);
      const entry = seedEntry({ ...input, sources: edited?.sources });
      const exists = state.seeds.some((saved) => saved.key === entry.key);
      if (exists && input.editKey !== entry.key) throw new Error('Esta semilla ya está en el banco. Selecciónala para actualizar sus datos.');
      if (input.editKey && (!exists || input.editKey !== entry.key)) throw new Error('La semilla seleccionada cambió. Vuelve a seleccionarla.');
      await saveSeeds([...state.seeds.filter((saved) => saved.key !== entry.key), entry]);
      return 'Semilla guardada.';
    },
    'seed:remove': async ({ key }) => {
      const entry = state.seeds.find((saved) => saved.key === key);
      if (!entry || !await confirm('¿Quitar esta semilla del banco?', entry.key, 'Quitar semilla')) return;
      await saveSeeds(state.seeds.filter((saved) => saved.key !== key));
      return 'Semilla retirada del banco.';
    },
    'seed:compare': async ({ family, left, right, source }) => {
      const type = modules.moduleFamily(family);
      const a = modules.seedNumber(left);
      const b = modules.seedNumber(right);
      if (source === 'observed') {
        const result = compareObserved(state.seeds.find((item) => item.key === `${type}#${a}`), state.seeds.find((item) => item.key === `${type}#${b}`));
        if (!result) throw new Error('Registra estadísticas para las dos semillas de esta familia.');
        state.comparison = { ...result, family: type, left: a, right: b, source: 'Estadísticas del banco', method: 'observed' };
      } else {
        state.comparison = { ...await comparePi(path.join(directory, 'tablas-semillas'), type, a, b), method: 'pi' };
      }
    },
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
      await ensureGameClosed();
      const name = await mods.installMod(root, source);
      state.modView = await mods.listMods(root);
      return `${name} se instaló.`;
    },
    'mods:move': async (payload) => {
      const root = gameFolder();
      const row = state.modView.mods.find((entry) => entry.key === payload.key && entry.state === payload.state);
      if (!row) throw new Error('El mod ya no está disponible. Actualiza la lista.');
      if (payload.action === 'uninstall' && !await confirm('¿Desinstalar este mod?', `${row.name} se podrá recuperar desde Desinstalados.`, 'Desinstalar')) return;
      await ensureGameClosed();
      await mods.moveMod(root, payload);
      state.modView = await mods.listMods(root);
      return 'Biblioteca de mods actualizada.';
    },
    'mods:enable-all': async () => {
      const root = gameFolder();
      await ensureGameClosed();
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
