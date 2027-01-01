const aliases = require('../catalog/fields.json');
const { fieldKey, read, list, text, integer, playerContext, applyEdits } = require('./save-data.cjs');

function coordinate(index) {
  const x = integer(read(index, 'X'));
  const y = integer(read(index, 'Y'));
  return x !== null && y !== null && x >= 0 && y >= 0 ? `${x},${y}` : null;
}

function specialType(slot) {
  return text(read(read(slot, 'Type'), 'InventorySpecialSlotType')) || 'Unknown';
}

function grid(inventory) {
  const width = integer(read(inventory, 'Width'));
  const height = integer(read(inventory, 'Height'));
  if (!width || !height || width < 1 || height < 1 || width * height > 400 || !Array.isArray(read(inventory, 'SpecialSlots')) || !Array.isArray(read(inventory, 'ValidSlotIndices'))) return null;
  const valid = new Set(list(inventory, 'ValidSlotIndices').map(coordinate).filter(Boolean));
  const installed = new Map(list(inventory, 'Slots').map((item) => [coordinate(read(item, 'Index')), text(read(item, 'Id'))]));
  const specials = new Map(list(inventory, 'SpecialSlots').map((item) => [coordinate(read(item, 'Index')), specialType(item)]));
  return { width, height, valid, installed, specials };
}

function inventories(player) {
  const rows = [];

  function add(id, label, inventory, mirror) {
    const layout = grid(inventory);
    if (layout) rows.push({ id, label, inventory, mirror, ...layout });
  }

  add('suit', 'Exotraje', read(player, 'Inventory_TechOnly'));
  add('freighter', text(read(player, 'PlayerFreighterName')) || 'Carguero', read(player, 'FreighterInventory_TechOnly'));
  list(player, 'ShipOwnership').forEach((ship, index) => {
    if (text(read(read(ship, 'Resource'), 'Filename'))) {
      add(`ship-${index}`, text(read(ship, 'Name')) || `Nave ${index + 1}`, read(ship, 'Inventory_TechOnly'));
    }
  });

  const tools = list(player, 'Multitools');
  const active = integer(read(player, 'ActiveMultioolIndex'));
  const activeStore = read(tools[active], 'Store');
  const weapon = read(player, 'WeaponInventory');
  if (grid(weapon)) add('tool-active', 'Multiherramienta activa', weapon, activeStore);
  else add('tool-active', 'Multiherramienta activa', activeStore);
  tools.forEach((tool, index) => {
    if (index !== active) add(`tool-${index}`, text(read(tool, 'Name')) || `Multiherramienta ${index + 1}`, read(tool, 'Store'));
  });
  return rows;
}

function validAdditions(raw) {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).flatMap(([id, cells]) => {
    if (!/^(base|expedition)\/(suit|freighter|ship-\d+|tool-(active|\d+))$/.test(id) || !Array.isArray(cells)) return [];
    return [[id, [...new Set(cells.filter((key) => typeof key === 'string' && /^\d{1,3},\d{1,3}$/.test(key)))]]];
  }));
}

function describeInventories(document, context) {
  if (!document) return [];
  return inventories(playerContext(document, context)).map(({ id, label, width, height, valid, installed, specials }) => {
    const added = document.chargedAdditions?.[`${context}/${id}`] ?? [];
    const cells = Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => {
      const key = `${x},${y}`;
      const type = specials.get(key);
      return {
        x, y, module: installed.get(key) ?? '',
        state: type === 'TechBonus' ? (added.includes(key) ? 'added' : 'original') : type || !valid.has(key) ? 'locked' : 'available',
      };
    }));
    return { id, label, cells };
  });
}

function bonusSlot(inventory, x, y) {
  const compact = fieldKey(inventory, 'SpecialSlots') === aliases.SpecialSlots;
  const key = (name) => compact ? aliases[name] : name;
  return { [key('Type')]: { [key('InventorySpecialSlotType')]: 'TechBonus' }, [key('Index')]: { [key('X')]: x, [key('Y')]: y } };
}

function updateCharge(document, context, { id, x, y, charged }) {
  const target = inventories(playerContext(document, context)).find((entry) => entry.id === id);
  if (!target || !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= target.width || y < 0 || y >= target.height || typeof charged !== 'boolean') {
    throw new Error('Elige una casilla válida de tecnología.');
  }
  const cell = `${x},${y}`;
  const type = target.specials.get(cell);
  const key = `${context}/${id}`;
  const additions = document.chargedAdditions ?? {};
  const known = additions[key] ?? [];
  if (!charged && type === 'TechBonus' && !known.includes(cell)) throw new Error('Esta ranura supercargada es original y está protegida.');
  if (charged === (type === 'TechBonus')) return false;
  const edits = [target.inventory, target.mirror].filter(Boolean).map((inventory) => {
    const layout = grid(inventory);
    if (!layout?.valid.has(cell) || layout.specials.get(cell) !== type || (type && type !== 'TechBonus')) {
      throw new Error('La casilla está bloqueada o sus inventarios de tecnología no coinciden.');
    }
    const slots = list(inventory, 'SpecialSlots');
    const next = charged ? [...slots, bonusSlot(inventory, x, y)] : slots.filter((item) => coordinate(read(item, 'Index')) !== cell);
    return [inventory, 'SpecialSlots', next];
  });
  if (!applyEdits(document, edits)) return false;
  document.chargedAdditions = { ...additions, [key]: charged ? [...known, cell] : known.filter((entry) => entry !== cell) };
  return true;
}

module.exports = { describeInventories, updateCharge, validAdditions };
