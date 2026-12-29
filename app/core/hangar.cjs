const path = require('node:path');
const { createHash } = require('node:crypto');
const { read, integer } = require('./save.cjs');
const { describeShips, describeCorvettes, describeFreighter } = require('./fleet.cjs');

function hangarContext(document) {
  const active = read(document?.root, 'ActiveContext') === 'Expedition' ? 'expedition' : 'base';
  return document?.contexts.find((entry) => entry.id === active)?.id ?? document?.contexts[0]?.id;
}

function fleetEntries(document, context, catalog) {
  const player = document?.contexts.find((entry) => entry.id === context)?.player;
  if (!player) return [];
  const file = document.file ?? 'partida-de-demostracion';
  const hg = /^save(\d*)\.hg$/i.exec(path.basename(file));
  const slot = hg ? `ranura-${Math.ceil(Number(hg[1] || 1) / 2)}` : path.basename(file);
  const identity = `${path.join(path.dirname(file), slot)}\0${context}`;
  const title = (kind, index, name, family, details = '') => ({
    id: createHash('sha256').update(`${identity}\0${kind}\0${index}`).digest('hex').slice(0, 24),
    kind, index, name, family, details,
  });
  const owned = describeShips(player, catalog);
  const ships = owned.filter((ship) => ship.family !== 'Corbeta').map((ship) => title('ships', ship.index,
    ship.name || `${ship.family} ${ship.index + 1}`, ship.family, ship.grade ? `Clase ${ship.grade}` : ''));
  const active = integer(read(player, 'PrimaryShip'));
  const primary = ships.find((ship) => ship.index === active) ?? ships[0];
  const freighter = describeFreighter(player);
  const corvettes = describeCorvettes(player).filter((corvette) => corvette.parts.length).map((corvette) => {
    const model = owned.find((ship) => ship.index === corvette.slot && ship.family === 'Corbeta');
    const name = model?.name || (corvette.name === 'Default' ? `Diseño de corbeta ${corvette.slot == null ? corvette.index + 1 : corvette.slot + 1}` : corvette.name);
    return title('corvettes', corvette.index, name, model ? 'Corbeta' : 'Corbeta de taller', `${corvette.parts.length} piezas`);
  });
  return [primary, freighter && title('freighter', 0, freighter.name || freighter.family, freighter.family,
    freighter.grade ? `Clase ${freighter.grade}` : ''), ...corvettes, ...ships.filter((ship) => ship !== primary)].filter(Boolean);
}

function nextFeatured(entries, previous) {
  if (!entries.length) return null;
  const last = entries.findIndex((entry) => entry.id === previous);
  return entries[(last + 1) % entries.length];
}

module.exports = { hangarContext, fleetEntries, nextFeatured };
