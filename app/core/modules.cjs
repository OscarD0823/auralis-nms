const { isRecord, list, read, write, text, integer } = require('./save-data.cjs');

const FAMILY_PATTERN = /^[A-Z][A-Z0-9_]{1,63}$/;
const PROCEDURAL_ID = /^(\^?)([A-Z][A-Z0-9_]{1,63})#(\d{1,10})$/;
const MAX_SEED = 99999;

function seedNumber(value) {
  if (typeof value === 'string' && /^\d{1,10}$/.test(value)) value = Number(value);
  if (!Number.isInteger(value) || value < 0 || value > MAX_SEED) throw new Error('La semilla debe ser un entero decimal entre 0 y 99999.');
  return value;
}

function moduleFamily(value) {
  if (typeof value !== 'string') throw new Error('Escribe el identificador del módulo.');
  const family = value.trim().replace(/^\^/, '').toUpperCase();
  if (!FAMILY_PATTERN.test(family)) throw new Error('Escribe la familia del módulo, por ejemplo UP_HYPX.');
  return family;
}

function readModule(slot) {
  const inventoryType = read(slot, 'Type');
  if ((read(inventoryType, 'InventoryType') ?? inventoryType) !== 'Technology' || read(slot, 'FullyInstalled') === false) return null;
  const id = text(read(slot, 'Id'));
  const match = PROCEDURAL_ID.exec(id);
  if (!match) return null;
  const seed = Number(match[3]);
  if (seed > 2147483647) return null;
  const index = read(slot, 'Index');
  return { id, family: match[2], seed, x: integer(read(index, 'X')), y: integer(read(index, 'Y')) };
}

function moduleRows(document, context) {
  const player = document?.contexts?.find((item) => item.id === context)?.player;
  if (!player) return [];
  const tools = list(player, 'Multitools');
  const activeTool = integer(read(player, 'ActiveMultioolIndex'));
  const activeStore = read(tools[activeTool], 'Store');
  const weapon = read(player, 'WeaponInventory');
  const rows = [];

  function add(group, label, inventory, alternate) {
    const mirrors = list(alternate, 'Slots');
    list(inventory, 'Slots').forEach((slot, position) => {
      const data = readModule(slot);
      if (!data) return;
      const mirror = data.x === null || data.y === null ? null : mirrors.find((cell) => {
        const candidate = readModule(cell);
        return candidate?.id === data.id && candidate.x === data.x && candidate.y === data.y;
      });
      rows.push({ ...data, key: `${group}:${position}`, group, label, slot, mirror });
    });
  }

  function inventory(holder, primary, legacy) {
    const main = read(holder, primary);
    return list(main, 'Slots').some(readModule) ? main : read(holder, legacy);
  }

  add('suit', 'Exotraje', inventory(player, 'Inventory_TechOnly', 'Inventory'));
  add('freighter', 'Carguero', inventory(player, 'FreighterInventory_TechOnly', 'FreighterInventory'));
  if (list(weapon, 'Slots').some(readModule)) {
    add('tool-active', 'Multiherramienta activa', weapon, activeStore);
  } else {
    add('tool-active', 'Multiherramienta activa', activeStore);
  }
  tools.forEach((tool, index) => {
    if (index !== activeTool) add(`tool-${index}`, text(read(tool, 'Name')) || `Multiherramienta ${index + 1}`, read(tool, 'Store'));
  });
  for (const [key, group, generic] of [['ShipOwnership', 'ship', 'Nave'], ['ArchivedShipOwnership', 'ship-archived', 'Nave archivada'], ['VehicleOwnership', 'vehicle', 'Exonave']]) {
    list(player, key).forEach((entry, index) => {
      const vehicle = read(entry, 'Ownership') ?? entry;
      if (!isRecord(vehicle)) return;
      const name = text(read(vehicle, 'Name')) || `${generic} ${index + 1}`;
      const label = group === 'ship-archived' ? `${name} · Archivada` : name;
      add(`${group}-${index}`, label, inventory(vehicle, 'Inventory_TechOnly', 'Inventory'));
    });
  }
  return rows;
}

function describeModules(document, context) {
  return moduleRows(document, context).map(({ slot, mirror, ...entry }) => entry);
}

function findModule(document, context, key, id) {
  const entry = moduleRows(document, context).find((row) => row.key === key && row.id === id);
  if (!entry) throw new Error('El módulo cambió o ya no está en esa ranura. Selecciónalo de nuevo.');
  return entry;
}

function updateModule(document, context, { key, id, seed }) {
  const entry = findModule(document, context, key, id);
  const value = seedNumber(seed);
  if (value === entry.seed) return false;
  const newId = `${entry.id.split('#')[0]}#${value}`;
  write(entry.slot, 'Id', newId);
  if (entry.mirror) write(entry.mirror, 'Id', newId);
  document.dirty = true;
  return true;
}

module.exports = { describeModules, findModule, updateModule, seedNumber, moduleFamily, MAX_SEED };
