const { describeModules, moduleFamily, seedNumber, MAX_SEED } = require('./modules.cjs');

function clean(value, max) {
  if (value == null) return '';
  if (typeof value !== 'string' || value.length > max) throw new Error('El texto de la semilla supera el tamaño admitido.');
  return value.trim();
}

function observations(records = []) {
  if (!Array.isArray(records) || records.length > 20) throw new Error('Puedes registrar hasta 20 estadísticas por semilla.');
  const seen = new Set();
  return records.map((record) => {
    const label = clean(record.label, 60);
    const unit = clean(record.unit, 16);
    const goal = record.goal === 'lower' ? 'lower' : 'higher';
    const key = `${label.toLowerCase()}\0${unit.toLowerCase()}`;
    if (!label || !Number.isFinite(record.value) || seen.has(key)) throw new Error('Ingresa un valor numérico y un nombre único en cada estadística.');
    seen.add(key);
    return { label, unit, goal, value: record.value };
  });
}

function seedEntry(input) {
  const family = moduleFamily(input.family);
  const seed = seedNumber(input.seed);
  const sources = Array.isArray(input.sources) ? [...new Set(input.sources.map((value) => clean(value, 120)).filter(Boolean))].slice(0, 12) : [];
  return {
    family, seed, key: `${family}#${seed}`,
    label: clean(input.label, 80), notes: clean(input.notes, 700), game: clean(input.game, 16),
    stats: observations(input.stats),
    ...(sources.length ? { sources } : {}),
  };
}

function validateSeedBank(file) {
  if (file?.schema !== 1 || !Array.isArray(file.entries)) throw new Error('El banco de semillas tiene un formato inesperado.');
  const entries = new Map();
  for (const row of file.entries) {
    const entry = seedEntry(row);
    entries.set(entry.key, entry);
  }
  return [...entries.values()];
}

function mergeSeedEntries(current, incoming) {
  const index = new Map(current.map((entry) => [entry.key, entry]));
  const changed = new Set();
  for (const candidate of incoming) {
    const entry = seedEntry(candidate);
    const existing = index.get(entry.key);
    if (!existing) {
      index.set(entry.key, entry);
      continue;
    }
    const hasStats = existing.stats.length > 0;
    const next = seedEntry({
      ...existing,
      label: existing.label || entry.label,
      notes: existing.notes || entry.notes,
      game: hasStats || !entry.stats.length ? existing.game : entry.game,
      stats: hasStats ? existing.stats : entry.stats,
      sources: [...(existing.sources ?? []), ...(entry.sources ?? [])],
    });
    if (JSON.stringify(next) !== JSON.stringify(existing)) {
      index.set(entry.key, next);
      changed.add(entry.key);
    }
  }
  const added = index.size - current.length;
  const updated = current.filter((entry) => changed.has(entry.key)).length;
  return { entries: [...index.values()], added, updated };
}

function installedSeeds(document) {
  const seeds = new Map();
  for (const context of document?.contexts ?? []) {
    for (const module of describeModules(document, context.id)) {
      if (module.seed > MAX_SEED) continue;
      const key = `${module.family}#${module.seed}`;
      if (!seeds.has(key)) seeds.set(key, { module, locations: new Set() });
      seeds.get(key).locations.add(`${module.label} · ${context.label}`);
    }
  }
  return [...seeds.values()].map(({ module, locations }) => seedEntry({
    family: module.family, seed: module.seed, label: module.label.slice(0, 80),
    notes: [...locations].join('\n').slice(0, 700),
    sources: [document.demo ? 'Partida de demostración' : 'Módulos de la partida'],
  }));
}

const FAMILY_LINE = /^\^?([A-Z][A-Z0-9_]{1,63})\s*[-–—]\s*(.+)$/;
const ATTRIBUTION_LINE = /^(.{1,80}?)\s*\([^)]*\)(?::[a-z_]+:)?\s+[—–-]\s+\d{1,2}\/\d{1,2}\/\d{4}\s+\d{1,2}:\d{2}/i;
const METRIC = /^([\p{L}][\p{L} \-'’]*?)\s+(-?\d+(?:\.\d+)?)(%?)(?:\s+\(([^)]+)\))?$/u;

function parseSeedList(content, filename) {
  const lines = content.replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.trim());
  const author = lines.map((line) => ATTRIBUTION_LINE.exec(line)?.[1]).find(Boolean);
  const sources = [author ? `Lista de ${author.trim()}` : `Lista importada · ${filename}`.slice(0, 120)];
  if (/\bzencq\/Pi\b/i.test(content)) sources.push('zencq/Pi y aportes de la comunidad');
  const entries = [];
  let family;
  let heading = '';
  let familyNotes = [];
  let entry;

  function finish() {
    if (!entry) return;
    entries.push(seedEntry({ ...entry, notes: [heading, ...familyNotes, ...entry.notes].join('\n').slice(0, 700), sources }));
    entry = null;
  }

  for (const line of lines) {
    if (!line || ATTRIBUTION_LINE.test(line)) continue;
    const header = FAMILY_LINE.exec(line);
    if (header) {
      finish();
      [, family, heading] = header;
      familyNotes = [];
      continue;
    }
    if (/^(?:\.{3,}|…+)$/.test(line)) {
      finish();
      family = '';
      continue;
    }
    if (!family) continue;
    if (/^[0-9]{1,5}$/.test(line)) {
      finish();
      entry = { family, seed: Number(line), label: '', notes: [], stats: [] };
      continue;
    }
    if (!entry) {
      familyNotes.push(line);
      continue;
    }
    const parts = line.split(/,\s*/);
    const stats = parts.map((part) => METRIC.exec(part));
    if (!stats.some(Boolean)) {
      if (!entry.label) entry.label = line.slice(0, 80);
      else entry.notes.push(line);
      continue;
    }
    for (const [index, match] of stats.entries()) {
      if (!match) {
        entry.notes.push(parts[index]);
        continue;
      }
      const [, name, number, unit, note] = match;
      const label = name === 'LY' ? 'Alcance de salto' : name.slice(0, 60);
      if (entry.stats.length < 20 && !entry.stats.some((row) => row.label.toLowerCase() === label.toLowerCase())) {
        entry.stats.push({ label, value: Number(number), unit: name === 'LY' ? 'al' : unit });
      }
      if (note) entry.notes.push(`${name}: ${note}`);
    }
  }
  finish();
  if (!entries.length) throw new Error('No se encontraron familias y semillas en la lista.');
  return mergeSeedEntries([], entries).entries;
}

function winner(left, right, goal = 'higher') {
  if (left == null || right == null) return null;
  if (left === right) return 'tie';
  return (goal === 'lower' ? left < right : left > right) ? 'left' : 'right';
}

function compareObserved(left, right) {
  if (!left?.stats.length || !right?.stats.length || left.family !== right.family) return null;
  const matchingVersion = !left.game || !right.game || left.game === right.game;
  const key = (stat) => `${stat.label.toLowerCase()}\0${stat.unit.toLowerCase()}`;
  const entries = new Map(left.stats.map((stat) => [key(stat), { label: stat.label, unit: stat.unit, left: stat.value, goal: stat.goal }]));
  for (const stat of right.stats) {
    const id = key(stat);
    const row = entries.get(id) ?? { label: stat.label, unit: stat.unit };
    row.right = stat.value;
    row.winner = matchingVersion && row.goal === stat.goal ? winner(row.left, row.right, stat.goal) : null;
    entries.set(id, row);
  }
  const rows = [...entries.values()];
  const sides = new Set(rows.map((row) => row.winner).filter((side) => side === 'left' || side === 'right'));
  const outcome = sides.size > 1 ? 'mixed' : sides.values().next().value ?? (rows.some((row) => row.winner === 'tie') ? 'tie' : null);
  return { rows, outcome, matchingVersion };
}

module.exports = { seedEntry, validateSeedBank, mergeSeedEntries, installedSeeds, parseSeedList, compareObserved, winner };
