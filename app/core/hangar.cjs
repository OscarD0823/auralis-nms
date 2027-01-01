const path = require('node:path');
const { createHash } = require('node:crypto');
const { read, integer } = require('./save.cjs');
const { describeShips, describeArchivedShips, describeCorvettes, describeFreighter } = require('./fleet.cjs');

function nativeSlot(file) {
  if (typeof file !== 'string') return null;
  const match = /^save(\d*)\.hg$/i.exec(path.basename(file));
  return match ? Math.ceil(Number(match[1] || 1) / 2) : null;
}

function samePath(left, right) {
  const canonical = (file) => process.platform === 'win32' ? path.resolve(file).toLowerCase() : path.resolve(file);
  return canonical(left) === canonical(right);
}

function hangarCandidates(sources, preferred) {
  const native = sources.filter(({ file }) => nativeSlot(file) !== null);
  const recentSlot = nativeSlot(preferred);
  const recent = recentSlot === null ? [] : native.filter(({ file }) => samePath(path.dirname(file), path.dirname(preferred)) && nativeSlot(file) === recentSlot);
  const profiles = new Set(native.map(({ file }) => path.dirname(file)));
  const candidates = recent.length ? recent : profiles.size === 1 ? native : [];
  return candidates.sort((left, right) => right.modified - left.modified);
}

function hangarContext(document) {
  const active = read(document?.root, 'ActiveContext') === 'Expedition' ? 'expedition' : 'base';
  return document?.contexts.find((entry) => entry.id === active)?.id ?? document?.contexts[0]?.id;
}

function fleetEntries(document, context, catalog) {
  const player = document?.contexts.find((entry) => entry.id === context)?.player;
  if (!player) return [];
  const file = document.file ?? 'partida-de-demostracion';
  const hg = nativeSlot(file);
  const slot = hg === null ? path.basename(file) : `ranura-${hg}`;
  const identity = `${path.join(path.dirname(file), slot)}\0${context}`;
  const title = (kind, index, name, family, details, { active = false, archived = false, appearance }) => ({
    id: createHash('sha256').update(`${identity}\0${kind}\0${archived ? 'archivo-' : ''}${index}`).digest('hex').slice(0, 24),
    kind, index, name, family, details, active, archived,
    appearance: createHash('sha256').update(JSON.stringify(appearance)).digest('hex'),
  });
  const owned = describeShips(player, catalog);
  const active = integer(read(player, 'PrimaryShip'));
  const ships = owned.filter((ship) => ship.family !== 'Corbeta').map((ship) => title('ships', ship.index,
    ship.name || `${ship.family} ${ship.index + 1}`, ship.family, ship.grade ? `Clase ${ship.grade}` : '', {
      active: ship.index === active, appearance: [ship.scene, ship.seed, ship.slots.map(({ selected }) => selected)],
    }));
  const freighter = describeFreighter(player);
  const corvettes = describeCorvettes(player).filter((corvette) => corvette.parts.length).flatMap((corvette) => {
    const model = owned.find((ship) => ship.index === corvette.slot && ship.family === 'Corbeta');
    if (!model) return [];
    const name = model.name || `Corbeta ${model.index + 1}`;
    return [title('corvettes', corvette.index, name, 'Corbeta', `${corvette.parts.length} piezas`, {
      active: model.index === active, appearance: [model.scene, model.seed, corvette.parts],
    })];
  });
  const primary = [...ships, ...corvettes].find((ship) => ship.active) ?? ships[0] ?? corvettes[0];
  const archived = describeArchivedShips(player).map((ship) => title('ships', ship.index,
    ship.name || `${ship.family} ${ship.index + 1}`, ship.family, ship.grade ? `Clase ${ship.grade}` : '', {
      archived: true, appearance: [ship.scene, ship.seed],
    }));
  return [primary, freighter && title('freighter', 0, freighter.name || freighter.family, freighter.family,
    freighter.grade ? `Clase ${freighter.grade}` : '', { appearance: [freighter.scene, freighter.seed, freighter.homeSeed] }), ...corvettes.filter((ship) => ship !== primary),
    ...ships.filter((ship) => ship !== primary), ...archived].filter(Boolean);
}

function nextFeatured(entries, previous) {
  if (!entries.length) return null;
  const last = entries.findIndex((entry) => entry.id === previous);
  return entries[(last + 1) % entries.length];
}

module.exports = { hangarContext, hangarCandidates, fleetEntries, nextFeatured };
