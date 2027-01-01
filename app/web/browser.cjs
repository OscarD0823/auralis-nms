const { decodeDocument, serialiseDocument, MAX_DOCUMENT_BYTES, read, integer } = require('../core/save-data.cjs');
const { normaliseCatalog, parseCatalog, MAX_CATALOG_BYTES } = require('../core/catalog.cjs');
const { describeEdition, draftCommands, unlockedFor } = require('../core/edition.cjs');
const { validAdditions } = require('../core/inventories.cjs');
const { moduleFamily, seedNumber, findModule } = require('../core/modules.cjs');
const { validateSeedBank, seedEntry, installedSeeds, mergeSeedEntries, parseSeedList, compareObserved } = require('../core/seeds.cjs');
const { blueprint, importBlueprint } = require('../core/fleet.cjs');
const { demo } = require('../core/demo.cjs');
const { version } = require('../../package.json');

const builtin = normaliseCatalog(require('../catalog/default.json'));
const storage = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem(`auralis-nms:${key}`)) ?? fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(`auralis-nms:${key}`, JSON.stringify(value)); } catch { /* The current workspace still works without local storage. */ }
  },
};
const resources = {
  patches: 'https://www.nomanssky.com/release-log/',
  voyagers: 'https://www.nomanssky.com/voyagers-update/',
  archive: 'https://www.nomanssky.com/worlds-part-ii-update/',
  adrift: 'https://www.nomanssky.com/2024/05/expedition-thirteen-adrift/',
  seeds: 'https://www.nmseeds.club/Seeds/Search/ship.html',
  pi: 'https://github.com/zencq/Pi',
  twitch: 'https://cloud.nomanssky.com/twitch',
};

function loadSeeds() {
  try { return validateSeedBank(storage.get('seeds', { schema: 1, entries: [] })); } catch { return []; }
}

const state = {
  catalog: builtin, slot: null, account: null, context: 'base',
  accountSaved: unlockedFor(null), sameProfile: false, featuredIndex: 0,
  seeds: loadSeeds(), comparison: null,
};

function documentFor(kind) {
  if (!['account', 'slot'].includes(kind) || !state[kind]) throw new Error('Abre el archivo correspondiente primero.');
  return state[kind];
}

function chooseFiles(accept, multiple = false) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.hidden = true;
    const finish = (files) => {
      input.remove();
      resolve(files);
    };
    input.addEventListener('change', () => finish(Array.from(input.files)), { once: true });
    input.addEventListener('cancel', () => finish([]), { once: true });
    document.body.append(input);
    input.click();
  });
}

function download(data, name) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function chargeDigest(bytes) {
  if (!globalThis.crypto?.subtle) return null;
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function interpret(file) {
  if (!(file instanceof File) || !/\.(hg|json)$/i.test(file.name) || /^mf_/i.test(file.name)) {
    throw new Error('Elige un archivo de partida o cuenta en formato HG o JSON.');
  }
  if (file.size > MAX_DOCUMENT_BYTES) throw new Error('El archivo supera los 64 MiB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const result = decodeDocument(bytes, file.name);
  const digest = result.format === 'JSON' ? await chargeDigest(bytes) : null;
  const chargedAdditions = digest ? validAdditions(storage.get('supercargas', {})[digest]) : {};
  return { ...result, chargedAdditions, filename: file.name, original: file, dirty: false };
}

async function openFiles(files, purpose) {
  if (!files.length) return;
  if (files.length > 2) throw new Error('Selecciona una partida y, si la tienes a mano, su cuenta.');
  const next = {};
  for (const file of files) {
    const item = await interpret(file);
    if (purpose && item.kind !== purpose) throw new Error(purpose === 'account' ? 'Elige el archivo de cuenta.' : 'Elige un guardado de partida.');
    if (next[item.kind]) throw new Error('Abre un solo archivo de cada tipo a la vez.');
    next[item.kind] = item;
  }
  if (Object.keys(next).some((kind) => state[kind]?.dirty) && !window.confirm('¿Abrir los archivos y descartar los borradores que se reemplazan?')) return;
  Object.assign(state, next, { sameProfile: Boolean(next.account && next.slot), featuredIndex: 0 });
  if (next.account) state.accountSaved = unlockedFor(next.account);
  if (next.slot) {
    const id = read(next.slot.root, 'ActiveContext') === 'Expedition' ? 'expedition' : 'base';
    state.context = next.slot.contexts.find((entry) => entry.id === id)?.id ?? next.slot.contexts[0].id;
  }
  return 'Archivo abierto en el navegador.';
}

function entriesOf(view) {
  const player = state.slot?.contexts.find((entry) => entry.id === state.context)?.player;
  const primary = integer(read(player, 'PrimaryShip'));
  const describe = (entry, kind, active = false, archived = false) => ({
    name: entry.name || entry.family, family: entry.family, details: entry.grade ? `Clase ${entry.grade}` : '',
    kind, active, archived,
  });
  const ships = view.ships.map((entry) => describe(entry, entry.family === 'Corbeta' ? 'corvettes' : 'ships', entry.index === primary));
  ships.sort((left, right) => Number(right.active) - Number(left.active));
  return [
    ...ships,
    ...(view.freighter ? [describe(view.freighter, 'freighter')] : []),
    ...view.archivedShips.map((entry) => describe(entry, 'ships', false, true)),
  ];
}

function snapshot() {
  const view = describeEdition(state, state.sameProfile);
  const fleet = entriesOf(view);
  return {
    ...view, appVersion: version, seeds: state.seeds, comparison: state.comparison,
    featured: fleet.length ? fleet[state.featuredIndex % fleet.length] : null,
    featuredCount: fleet.length, found: [], piFamilies: [],
  };
}

function saveSeeds(entries) {
  state.seeds = validateSeedBank({ schema: 1, entries });
  storage.set('seeds', { schema: 1, entries: state.seeds });
}

function addSeeds(incoming) {
  const { entries, added, updated } = mergeSeedEntries(state.seeds, incoming);
  if (!added && !updated) return 'El banco ya contiene esas semillas o el archivo no incluye mejoras compatibles.';
  saveSeeds(entries);
  return `${added} nuevas y ${updated} actualizadas en el banco de semillas.`;
}

async function readTextFile(extension, limit) {
  const [file] = await chooseFiles(extension);
  if (file?.size > limit) throw new Error('El archivo supera el tamaño admitido.');
  return file;
}

const commands = {
  state: () => {},
  'open:file': async ({ purpose }) => openFiles(await chooseFiles('.hg,.json', !purpose), purpose),
  'open:drop': ({ files }) => openFiles(files),
  'open:demo': () => {
    if ((state.account?.dirty || state.slot?.dirty) && !window.confirm('¿Abrir la demostración y descartar los borradores abiertos?')) return;
    Object.assign(state, demo(builtin), { context: 'base', sameProfile: false, featuredIndex: 0 });
    state.accountSaved = unlockedFor(state.account);
    return 'Demostración cargada.';
  },
  'context:select': ({ id }) => {
    if (!state.slot?.contexts.some((entry) => entry.id === id)) throw new Error('Ese contexto no está disponible.');
    state.context = id;
    state.featuredIndex = 0;
  },
  'hangar:next': () => { state.featuredIndex++; },
  'save:copy': async ({ kind }) => {
    const file = documentFor(kind);
    const content = serialiseDocument(file);
    const additions = validAdditions(file.chargedAdditions);
    if (Object.values(additions).some((cells) => cells.length)) {
      const digest = await chargeDigest(content);
      if (digest) {
        const history = Object.entries(storage.get('supercargas', {})).filter(([hash]) => hash !== digest).slice(-99);
        storage.set('supercargas', Object.fromEntries([...history, [digest, additions]]));
      }
    }
    const name = `${file.filename.replace(/\.(hg|json)$/i, '')}-auralis.json`;
    download(content, name);
    file.dirty = false;
    file.savedAs = name;
    return 'Copia JSON descargada.';
  },
  'save:original': ({ kind }) => {
    const file = documentFor(kind);
    if (!file.original) throw new Error('Abre un archivo real para descargar el original.');
    download(file.original, file.filename);
    return 'Se descargó una copia del archivo original.';
  },
  ...draftCommands(state, () => {}),
  'seed:from-module': ({ key, id }) => {
    const module = findModule(state.slot, state.context, key, id);
    const entry = seedEntry({ family: module.family, seed: module.seed, label: module.label.slice(0, 80), sources: ['Módulos de la partida'] });
    return addSeeds([entry]);
  },
  'seed:from-slot': () => addSeeds(installedSeeds(documentFor('slot'))),
  'seed:import-text': async () => {
    const file = await readTextFile('.txt', 512 * 1024);
    if (file) return addSeeds(parseSeedList(await file.text(), file.name));
  },
  'seed:save': (input) => {
    const known = state.seeds.find((item) => item.key === input.editKey);
    const entry = seedEntry({ ...input, sources: known?.sources });
    const exists = state.seeds.some((item) => item.key === entry.key);
    if (exists && input.editKey !== entry.key) throw new Error('Selecciona la semilla del banco para actualizarla.');
    if (input.editKey && (!exists || input.editKey !== entry.key)) throw new Error('La semilla seleccionada cambió. Vuelve a seleccionarla.');
    saveSeeds([...state.seeds.filter((item) => item.key !== entry.key), entry]);
    return 'Semilla guardada.';
  },
  'seed:remove': ({ key }) => {
    if (state.seeds.some((entry) => entry.key === key) && window.confirm(`¿Quitar ${key} del banco de semillas?`)) {
      saveSeeds(state.seeds.filter((entry) => entry.key !== key));
      return 'Semilla retirada del banco.';
    }
  },
  'seed:compare': ({ family, left, right }) => {
    const type = moduleFamily(family);
    const a = seedNumber(left);
    const b = seedNumber(right);
    const result = compareObserved(state.seeds.find((entry) => entry.key === `${type}#${a}`), state.seeds.find((entry) => entry.key === `${type}#${b}`));
    if (!result) throw new Error('Registra estadísticas para las dos semillas de esta familia.');
    state.comparison = { ...result, family: type, left: a, right: b, source: 'Estadísticas del banco', method: 'observed' };
  },
  'corvette:export': (payload) => {
    const content = blueprint(state.slot, { ...payload, context: state.context });
    download(`${content}\n`, `corbeta-${payload.index + 1}-plano.json`);
    return 'Plano de corbeta descargado.';
  },
  'corvette:import': async (payload) => {
    const file = await readTextFile('.json', 12 * 1024 * 1024);
    if (file && window.confirm('¿Aplicar este plano al borrador de la corbeta seleccionada?') &&
        importBlueprint(state.slot, { ...payload, context: state.context }, await file.text())) return 'Plano aplicado al borrador.';
  },
  'catalog:import': async ({ version: game }) => {
    const file = await readTextFile('.json', MAX_CATALOG_BYTES);
    if (!file) return;
    state.catalog = parseCatalog(await file.text(), state.catalog, game);
    return `Catálogo ${state.catalog.game} cargado.`;
  },
  'catalog:reset': () => { state.catalog = builtin; return `Catálogo ${builtin.game} restaurado.`; },
  'resource:open': ({ id }) => {
    if (!Object.hasOwn(resources, id)) throw new Error('Enlace desconocido.');
    window.open(resources[id], '_blank', 'noopener,noreferrer');
  },
};

window.auralis = {
  web: true,
  onRoute: () => {},
  async call(command, payload = {}) {
    if (!Object.hasOwn(commands, command)) return { error: 'Operación no disponible en el navegador.' };
    try {
      const message = await commands[command](payload);
      return { state: snapshot(), message };
    } catch (error) {
      return { error: error.message || 'No se pudo completar la operación.' };
    }
  },
};

window.addEventListener('beforeunload', (event) => {
  if (state.slot?.dirty || state.account?.dirty) {
    event.preventDefault();
    event.returnValue = '';
  }
});
