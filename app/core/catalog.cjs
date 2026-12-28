const { readBounded } = require('./files.cjs');
const { list, read } = require('./save.cjs');

const ID = /^\^?[A-Z0-9_]{1,64}$/;
const GAME_VERSION = /^\d{1,2}\.\d{1,2}(?:\.\d{1,2})?$/;
const GROUPS = { twitch: 'UnlockedTwitchRewards', expedition: 'UnlockedSeasonRewards' };

function plainId(value) {
  return typeof value === 'string' ? value.replace(/^\^/, '') : '';
}

function identifier(value) {
  return typeof value === 'string' && ID.test(value);
}

function label(value, fallback) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 160) : fallback;
}

function gameVersion(value) {
  if (typeof value !== 'string' || !GAME_VERSION.test(value)) throw new Error('Escribe la versión del juego, por ejemplo 7.16.');
  return value;
}

function convertRewards(records) {
  if (!Array.isArray(records) || records.length > 10000) throw new Error('La lista de recompensas tiene un formato inesperado.');
  const rewards = [];
  const seen = new Set();
  for (const row of records) {
    if (!row || typeof row !== 'object') throw new Error('Hay una entrada de recompensa inválida.');
    const kind = row.kind ?? (row.Category === 'season' ? 'expedition' : row.Category);
    if (kind !== 'twitch' && kind !== 'expedition') continue;
    const id = row.id ?? row.Id;
    const expedition = kind === 'expedition' ? Number(row.expedition ?? row.SeasonId ?? 0) : 0;
    const stage = Number(row.stage ?? row.StageId ?? 0);
    if (!identifier(id) || (kind === 'twitch' && !/^TWITCH_\d+$/.test(plainId(id))) || !Number.isInteger(expedition) || expedition < 0 || expedition > 1000 || !Number.isInteger(stage) || stage < -1 || stage > 100) {
      throw new Error(`Hay un identificador o fase no admitidos en el catálogo: ${String(id).slice(0, 70)}.`);
    }
    const canonical = plainId(id);
    const key = `${kind}:${expedition}:${canonical}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rewards.push({ id: `^${canonical}`, name: label(row.name ?? row.Name, canonical), kind, ...(expedition ? { expedition, stage } : {}) });
  }
  if (!rewards.some((row) => row.kind === 'twitch') || !rewards.some((row) => row.kind === 'expedition')) {
    throw new Error('El catálogo debe incluir recompensas de Twitch y de expediciones.');
  }
  return rewards.sort((a, b) => a.kind.localeCompare(b.kind) || (a.expedition ?? 0) - (b.expedition ?? 0) || (a.stage ?? 0) - (b.stage ?? 0) || a.id.localeCompare(b.id, 'en', { numeric: true }));
}

function normaliseCatalog(source) {
  if (source?.schema !== 1) throw new Error('Versión del catálogo de Auralis desconocida.');
  const next = {
    schema: 1,
    game: gameVersion(source.game),
    origin: label(source.origin, 'Catálogo importado'),
    rewards: convertRewards(source.rewards),
    fabrication: [],
    corvetteParts: [],
    seeds: [],
  };
  for (const model of source.fabrication ?? []) {
    if (!/^MODELS\/[A-Z0-9/_-]+\.SCENE\.MBIN$/.test(model.scene) || !Array.isArray(model.slots) || model.slots.length > 12) {
      throw new Error('El catálogo de fabricación contiene un modelo o ranura inválidos.');
    }
    const slots = model.slots.map((slot) => {
      if (!identifier(slot.id) || !Array.isArray(slot.items) || slot.items.length > 250) throw new Error('Ranura de fabricación inválida.');
      const items = slot.items.map((item) => {
        if (!identifier(item.id) || !Array.isArray(item.groups) || !item.groups.length || item.groups.some((group) => !identifier(group))) {
          throw new Error('Hay una pieza de fabricación inválida.');
        }
        return { id: plainId(item.id), groups: [...new Set(item.groups.map(plainId))] };
      });
      return { id: plainId(slot.id), label: label(slot.label, slot.id), items };
    });
    next.fabrication.push({ scene: model.scene, slots });
  }
  for (const part of source.corvetteParts ?? []) {
    if (!identifier(part.id)) throw new Error('Hay una pieza de corbeta inválida.');
    next.corvetteParts.push({ id: plainId(part.id), name: label(part.name, plainId(part.id)), group: label(part.group, 'Módulo') });
  }
  for (const seed of source.seeds ?? []) {
    if (!/^0x[\dA-Fa-f]{1,16}$/.test(seed.seed) || !/^MODELS\/[A-Z0-9/_-]+\.SCENE\.MBIN$/.test(seed.scene)) {
      throw new Error('El catálogo de naves incluye una semilla o escena inválidas.');
    }
    next.seeds.push({ id: label(seed.id, seed.seed), name: label(seed.name, seed.seed), seed: seed.seed, scene: seed.scene });
  }
  return next;
}

async function loadCatalog(file, current, version) {
  let contents;
  try {
    contents = JSON.parse((await readBounded(file, 8 * 1024 * 1024)).toString('utf8').replace(/^\uFEFF/, ''));
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error('No se pudo leer el catálogo como JSON.');
    throw error;
  }
  if (Array.isArray(contents)) {
    contents = { ...current, game: gameVersion(version), origin: 'Tabla Rewards.json importada', rewards: convertRewards(contents) };
  }
  return normaliseCatalog(contents);
}

function rewardStatus(account, kind) {
  return new Set(list(account?.settings, GROUPS[kind]).map(plainId).filter(Boolean));
}

function unlockRewards(account, catalog, { kind, id, expedition }) {
  if (!account || !Object.hasOwn(GROUPS, kind)) throw new Error('Abre el archivo de la cuenta para desbloquear recompensas.');
  const field = read(account.settings, GROUPS[kind]);
  if (!Array.isArray(field) || field.some((reward) => typeof reward !== 'string')) {
    throw new Error('Este archivo de cuenta no incluye una lista compatible para estas recompensas.');
  }
  const keep = rewardStatus(account, kind);
  const selected = catalog.rewards.filter((entry) => entry.kind === kind && (id == null || entry.id === id) && (expedition == null || entry.expedition === expedition));
  if (!selected.length) throw new Error('No hay recompensas para esa selección.');
  // Readable and compact saves can both use a caret on internal identifiers.
  const prefix = field.length && field.every((reward) => !reward.startsWith('^')) ? '' : '^';
  const additions = [];
  for (const entry of selected) {
    const canonical = plainId(entry.id);
    if (keep.has(canonical)) continue;
    keep.add(canonical);
    additions.push(`${prefix}${canonical}`);
  }
  field.push(...additions);
  account.dirty ||= additions.length > 0;
  return additions.length;
}

module.exports = { convertRewards, normaliseCatalog, loadCatalog, rewardStatus, unlockRewards, gameVersion, plainId, identifier, GROUPS };
