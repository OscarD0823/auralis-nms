const blueprints = require('../catalog/technology.json');
const { plainId } = require('./catalog.cjs');
const { list, read, playerContext, applyEdits } = require('./save-data.cjs');

function describeBlueprints(document, context) {
  if (!document) return null;
  const player = playerContext(document, context);
  if (!Array.isArray(read(player, 'KnownTech'))) return null;
  const known = new Set(list(player, 'KnownTech').map(plainId));
  return blueprints.map((entry) => ({ ...entry, known: known.has(entry.id) }));
}

function unlockBlueprints(document, context, { id, group }) {
  const player = playerContext(document, context);
  const known = read(player, 'KnownTech');
  if (!Array.isArray(known) || known.some((entry) => typeof entry !== 'string')) throw new Error('La partida no tiene una lista de planos compatible.');
  const selected = blueprints.filter((entry) => id ? entry.id === id : group === 'all' || entry.group === group);
  if (!selected.length) throw new Error('Selecciona un plano del catálogo de tecnología.');
  const existing = new Set(known.map(plainId));
  const prefix = known.length && known.every((entry) => !entry.startsWith('^')) ? '' : '^';
  const additions = selected.filter((entry) => !existing.has(entry.id)).map(({ id }) => `${prefix}${id}`);
  if (additions.length) applyEdits(document, [[player, 'KnownTech', [...known, ...additions]]]);
  return additions.length;
}

module.exports = { describeBlueprints, unlockBlueprints };
