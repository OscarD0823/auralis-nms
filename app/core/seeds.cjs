const { moduleFamily, seedNumber } = require('./modules.cjs');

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
  return {
    family, seed, key: `${family}#${seed}`,
    label: clean(input.label, 80), notes: clean(input.notes, 700), game: clean(input.game, 16),
    stats: observations(input.stats),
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

module.exports = { seedEntry, validateSeedBank, compareObserved, winner };
