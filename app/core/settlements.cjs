const { isLosslessNumber } = require('lossless-json');
const { list, read, text, integer, playerContext, applyEdits } = require('./save-data.cjs');

const statIndexes = { happiness: 1, production: 2, upkeep: 3, debt: 5 };

function settlementSeed(value) {
  if (isLosslessNumber(value)) value = value.value;
  if (typeof value !== 'string' && !Number.isSafeInteger(value)) return null;
  const seed = String(value);
  if (!/^(?:0x[0-9a-f]{1,16}|-?\d{1,20})$/i.test(seed)) return null;
  const number = BigInt(seed);
  return number === 0n ? null : BigInt.asUintN(64, number).toString();
}

function ownedSettlements(player) {
  // The settlement ring buffer also includes settlements visited through multiplayer.
  const own = new Set(list(player, 'SettlementLocalSaveData').map((entry) => settlementSeed(read(entry, 'Seed'))).filter(Boolean));
  const states = list(player, 'SettlementStatesV2');
  const matches = states.map((entry) => settlementSeed(read(entry, 'SeedValue')));
  return states.flatMap((entry, index) => {
    const seed = matches[index];
    if (!own.has(seed) || matches.indexOf(seed) !== matches.lastIndexOf(seed)) return [];
    return [{ entry, index }];
  });
}

function describeSettlements(document, context) {
  if (!document) return [];
  return ownedSettlements(playerContext(document, context)).map(({ entry, index }) => {
    const stats = list(entry, 'Stats');
    return {
      index, name: text(read(entry, 'Name')),
      race: text(read(read(entry, 'Race'), 'AlienRace')),
      population: integer(read(entry, 'Population')),
      ...Object.fromEntries(Object.entries(statIndexes).map(([field, offset]) => [field, integer(stats[offset])])),
    };
  });
}

function updateSettlement(document, context, { index, values }) {
  const owned = ownedSettlements(playerContext(document, context)).find((row) => row.index === index);
  if (!owned) throw new Error('Elige un asentamiento que administras en esta partida.');
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw new Error('Indica los valores del asentamiento.');
  const { entry } = owned;
  const stats = list(entry, 'Stats');
  const next = [...stats];
  const edits = [];
  for (const [field, value] of Object.entries(values)) {
    const offset = statIndexes[field];
    const current = field === 'population' ? integer(read(entry, 'Population')) : integer(stats[offset]);
    const min = field === 'upkeep' ? -2147483648 : Math.min(current ?? 0, 0);
    const max = field === 'population' ? Math.max(current ?? 0, 400) : 2147483647;
    if (current === null || !Number.isInteger(value) || value < min || value > max) throw new Error('Selecciona un valor entero válido para el asentamiento.');
    if (value === current) continue;
    if (field === 'population') edits.push([entry, 'Population', value]);
    else next[offset] = value;
  }
  if (next.some((value, position) => value !== stats[position])) edits.push([entry, 'Stats', next]);
  return applyEdits(document, edits);
}

module.exports = { describeSettlements, updateSettlement };
