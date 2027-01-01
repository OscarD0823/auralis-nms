const { parse, stringify, isLosslessNumber } = require('lossless-json');
const { read, write, list, text, integer, isRecord, fieldKey, playerContext, applyEdits } = require('./save-data.cjs');
const { identifier, plainId } = require('./catalog.cjs');

const modelNames = [
  ['BIGGS', 'Corbeta'], ['BIOSHIP_PROC', 'Orgánica'], ['BIOFIGHTER', 'The Wraith'], ['S-CLASS_PROC', 'Exótica'],
  ['VINTAGEINTERCEPTOR', 'Interceptor antiguo'], ['SENTINELSHIP', 'Interceptora'], ['SAILSHIP', 'Solar'], ['VRSPEEDER', 'Utopia Speeder'],
  ['FIGHTERCLASSICGOLD', 'Golden Vector'], ['FIGHTERSPECIALSWITCH', 'Horizon Vector NX'], ['SPOOKSHIP', 'Boundary Herald'], ['WRACERSE', 'Starborn Phoenix'], ['WRACER', 'Starborn Runner'],
  ['RASAMAMAGOLD', 'Rasamama S36 dorada'], ['DROPSHIP', 'Transporte'], ['SCIENTIFIC', 'Exploración'], ['SHUTTLE', 'Lanzadera'], ['FIGHTER', 'Caza'],
];

const fighterModel = (model) => `MODELS/COMMON/SPACECRAFT/FIGHTERS/${model}.SCENE.MBIN`;
const rareDesigns = [
  { id: 'golden-vector', name: 'Golden Vector', scene: fighterModel('FIGHTERCLASSICGOLD'), seed: '0x1', frame: 'fighter' },
  { id: 'horizon-vector', name: 'Horizon Vector NX', detail: 'Roja y azul', scene: fighterModel('FIGHTERSPECIALSWITCH'), seed: '0x1', frame: 'fighter' },
  { id: 'utopia-speeder', name: 'Utopia Speeder', scene: fighterModel('VRSPEEDER'), seed: '0x1', frame: 'fighter' },
  { id: 'starborn-runner', name: 'Starborn Runner', scene: fighterModel('WRACER'), seed: '0xD367F6C6A70E4B7D', frame: 'fighter' },
  { id: 'starborn-phoenix', name: 'Starborn Phoenix', scene: fighterModel('WRACERSE'), seed: '0x6', frame: 'fighter' },
  { id: 'boundary-herald', name: 'Boundary Herald', scene: fighterModel('SPOOKSHIP'), seed: '0x0', frame: 'fighter' },
  { id: 'golden-rasamama', name: 'Golden Rasamama S36', scene: fighterModel('RASAMAMAGOLD'), seed: '0x1', frame: 'fighter' },
  { id: 'vintage-interceptor', name: 'Interceptor antiguo', scene: fighterModel('VINTAGEINTERCEPTOR'), frame: 'sentinel' },
  { id: 'the-wraith', name: 'The Wraith', scene: 'MODELS/COMMON/SPACECRAFT/S-CLASS/BIOPARTS/BIOFIGHTER.SCENE.MBIN', seed: '0x0', frame: 'living' },
];

const shipStatLabels = { SHIP_DAMAGE: 'Daño', SHIP_SHIELD: 'Escudo', SHIP_HYPERDRIVE: 'Hiperturbo', SHIP_AGILE: 'Maniobrabilidad' };
const freighterStatLabels = { FREI_HYPERDRIVE: 'Bonificación de hiperturbo', FREI_FLEET: 'Bonificación de coordinación de flota' };
const frigateHistory = { expeditions: 'TotalNumberOfExpeditions', successes: 'TotalNumberOfSuccessfulEvents', failures: 'TotalNumberOfFailedEvents' };

function shipInventories(ship) {
  return ['Inventory', 'Inventory_TechOnly', 'Inventory_Cargo'].map((key) => read(ship, key)).filter(isRecord);
}

function classValue(grade) {
  if (!['C', 'B', 'A', 'S'].includes(grade)) throw new Error('Elige una clase válida.');
  return grade;
}

function inventoryClassEdits(inventories, grade) {
  classValue(grade);
  const classes = inventories.map((inventory) => read(inventory, 'Class')).filter((record) => fieldKey(record, 'InventoryClass'));
  if (!classes.length) throw new Error('Esta nave no tiene una clase compatible.');
  return classes.map((record) => [record, 'InventoryClass', grade]);
}

function baseStats(inventories, labels) {
  const stats = new Map();
  for (const inventory of inventories) {
    for (const entry of list(inventory, 'BaseStatValues')) {
      const id = plainId(read(entry, 'BaseStatID'));
      const value = decimal(read(entry, 'Value'));
      if (Object.hasOwn(labels, id) && !stats.has(id) && Number.isFinite(value)) stats.set(id, { id, label: labels[id], value });
    }
  }
  return [...stats.values()];
}

function statEdits(inventories, labels, stats) {
  if (stats == null) return [];
  if (!isRecord(stats)) throw new Error('Indica bonificaciones base válidas.');
  const existing = new Map(baseStats(inventories, labels).map(({ id, value }) => [id, value]));
  const edits = [];
  for (const [id, value] of Object.entries(stats)) {
    if (!existing.has(id) || typeof value !== 'number' || value < 0 || !Number.isFinite(Math.fround(value))) throw new Error('Introduce una bonificación base válida.');
    if (existing.get(id) === value) continue;
    for (const inventory of inventories) {
      const entry = list(inventory, 'BaseStatValues').find((row) => plainId(read(row, 'BaseStatID')) === id);
      if (entry) edits.push([entry, 'Value', Math.fround(value)]);
    }
  }
  return edits;
}

function sceneOf(ship) {
  return text(read(read(ship, 'Resource'), 'Filename')).replace(/\\/g, '/').toUpperCase();
}

function modelFamily(scene) {
  return modelNames.find(([token]) => scene.includes(token))?.[1] ?? 'Nave';
}

function customSlots(player, index, scene, catalog) {
  const model = catalog.fabrication.find((entry) => entry.scene === scene);
  // Fabricated ship appearance entries are interleaved with the avatar and exocraft.
  const appearanceIndex = index < 6 ? index + 3 : index < 12 ? index + 11 : -1;
  const appearance = list(player, 'CharacterCustomisationData')[appearanceIndex];
  const data = read(appearance, 'CustomData') ?? read(appearance, 'CustomisationData');
  const groups = read(data, 'DescriptorGroups');
  if (!model || !Array.isArray(groups) || !groups.length || groups.some((group) => typeof group !== 'string')) return null;
  return { data, groups, slots: model.slots };
}

function describeShips(player, catalog) {
  return list(player, 'ShipOwnership').flatMap((ship, index) => {
    const scene = sceneOf(ship);
    if (!scene) return [];
    const resource = read(ship, 'Resource');
    const inventoryClass = read(read(read(ship, 'Inventory'), 'Class'), 'InventoryClass');
    const parts = customSlots(player, index, scene, catalog);
    return [{
      index,
      name: text(read(ship, 'Name')),
      scene,
      family: modelFamily(scene),
      grade: text(inventoryClass),
      seed: text(list(resource, 'Seed')[1]),
      stats: baseStats(shipInventories(ship), shipStatLabels),
      slots: parts?.slots.map((slot) => ({
        ...slot,
        selected: slot.items.find((item) => item.groups.every((group) => parts.groups.some((existing) => plainId(existing) === group)))?.id ?? '',
      })) ?? [],
    }];
  });
}

function describeArchivedShips(player) {
  return list(player, 'ArchivedShipOwnership').flatMap((entry, index) => {
    const ownership = read(entry, 'Ownership');
    const scene = sceneOf(ownership);
    if (!scene) return [];
    const resource = read(ownership, 'Resource');
    return [{
      index, scene, family: modelFamily(scene),
      name: text(read(entry, 'ArchivedName')) || text(read(ownership, 'Name')),
      grade: text(read(read(entry, 'ArchivedInventoryClass'), 'InventoryClass')),
      seed: text(list(resource, 'Seed')[1]),
    }];
  });
}

function ownedShip(player, index) {
  const ship = list(player, 'ShipOwnership')[Number.isInteger(index) ? index : -1];
  if (!sceneOf(ship)) throw new Error('La nave seleccionada ya no está disponible.');
  return ship;
}

function donorFrame(ship) {
  const scene = sceneOf(ship);
  if (!list(read(ship, 'Inventory_TechOnly'), 'Slots').length || !Array.isArray(read(read(ship, 'Inventory'), 'Slots'))) return '';
  if (scene.includes('/BIOPARTS/')) return 'living';
  if (scene.includes('/SENTINELSHIP/') || scene.includes('/VINTAGEINTERCEPTOR.')) return 'sentinel';
  return scene.includes('/FIGHTERS/') ? 'fighter' : '';
}

function freeShipSlot(player) {
  const corvettes = new Set(list(player, 'PersistentPlayerBases').filter(isCorvetteBase).map((base) => integer(read(base, 'UserData'))));
  return list(player, 'ShipOwnership').findIndex((ship, index) => {
    if (corvettes.has(index) || read(read(ship, 'Resource'), 'Filename') !== '' || text(read(ship, 'Name'))) return false;
    return shipInventories(ship).every((inventory) => list(inventory, 'Slots').length === 0);
  });
}

function describeRareDesigns(player) {
  const ships = list(player, 'ShipOwnership');
  const frames = ships.map(donorFrame);
  const archived = describeArchivedShips(player);
  return {
    available: freeShipSlot(player) !== -1,
    designs: rareDesigns.map(({ id, name, detail, frame, scene }) => ({
      id, name, detail,
      archived: archived.filter((entry) => entry.scene === scene).map(({ index, name }) => ({ index, name })),
      donors: frames.flatMap((candidate, index) => candidate === frame ? [index] : []),
    })),
  };
}

function rareShipSelection(document, { context, id, donor }) {
  const player = playerContext(document, context);
  const design = rareDesigns.find((entry) => entry.id === id);
  const source = ownedShip(player, donor);
  if (!design || donorFrame(source) !== design.frame) throw new Error('Elige una nave base con tecnología compatible con el diseño.');
  const owned = describeArchivedShips(player).find((entry) => entry.scene === design.scene && /^0x[0-9a-f]{1,16}$/i.test(entry.seed));
  return { player, design: owned ? { ...design, seed: owned.seed } : design, source };
}

function designEdits(resource, design) {
  const edits = [[resource, 'Filename', design.scene]];
  if (design.seed) edits.push([resource, 'Seed', [true, ...checkedSeed(resource, 'Seed', design.seed).slice(1)]]);
  if (fieldKey(resource, 'AltId')) edits.push([resource, 'AltId', '']);
  return edits;
}

function applyRareDesign(document, catalog, payload) {
  const { player, design, source } = rareShipSelection(document, payload);
  if (customSlots(player, payload.donor, sceneOf(source), catalog)) throw new Error('Añade el diseño en una plaza libre para conservar la configuración de esta nave fabricada.');
  return applyEdits(document, designEdits(read(source, 'Resource'), design));
}

function addRareShip(document, payload) {
  const { context, donor } = payload;
  const { player, design, source } = rareShipSelection(document, payload);
  const ships = list(player, 'ShipOwnership');
  const index = freeShipSlot(player);
  if (index === -1) throw new Error('El hangar necesita una plaza libre para añadir otra nave.');
  const empty = ships[index];
  const next = parse(stringify(source));
  const resource = read(next, 'Resource');
  write(next, 'Name', design.name);
  for (const [record, key, value] of designEdits(resource, design)) write(record, key, value);
  for (const key of ['Inventory', 'Inventory_Cargo']) {
    const cargo = read(next, key);
    if (Array.isArray(read(cargo, 'Slots'))) write(cargo, 'Slots', []);
  }
  for (const field of ['Location', 'Position', 'Direction', 'VehicleCargo']) {
    if (fieldKey(next, field) && fieldKey(empty, field)) write(next, field, read(empty, field));
  }
  const nextShips = [...ships];
  nextShips[index] = next;
  applyEdits(document, [[player, 'ShipOwnership', nextShips]]);
  const additions = document.chargedAdditions?.[`${context}/ship-${donor}`];
  if (additions?.length) document.chargedAdditions[`${context}/ship-${index}`] = [...additions];
  return index;
}

function checkedName(value) {
  if (typeof value !== 'string' || value.length > 60 || /[\x00-\x1f\x7f]/.test(value)) throw new Error('Escribe un nombre de hasta 60 caracteres.');
  return value.trim();
}

function checkedSeed(record, key, value) {
  const existing = list(record, key);
  if (existing.length < 2 || typeof existing[1] !== 'string' || typeof value !== 'string' || !/^0x[0-9a-f]{1,16}$/i.test(value)) {
    throw new Error('La semilla debe empezar por 0x y tener de 1 a 16 dígitos hexadecimales.');
  }
  if (existing[1].toLowerCase() === value.toLowerCase()) return existing;
  const next = [...existing];
  next[1] = `0x${value.slice(2).toUpperCase()}`;
  return next;
}

function describeFreighter(player) {
  const resource = read(player, 'CurrentFreighter');
  const scene = text(read(resource, 'Filename')).replace(/\\/g, '/').toUpperCase();
  if (!scene) return null;
  const inventory = read(player, 'FreighterInventory');
  const technology = read(player, 'FreighterInventory_TechOnly');
  const cargo = read(player, 'FreighterInventory_Cargo') ?? inventory;
  return {
    scene,
    name: text(read(player, 'PlayerFreighterName')),
    canRename: Boolean(fieldKey(player, 'PlayerFreighterName')),
    family: scene.includes('PIRATEFREIGHTER') ? 'Carguero pirata' : 'Carguero',
    grade: text(read(read(inventory, 'Class'), 'InventoryClass')),
    seed: text(list(resource, 'Seed')[1]),
    homeSeed: text(list(player, 'CurrentFreighterHomeSystemSeed')[1]),
    stats: baseStats(freighterInventories(player), freighterStatLabels),
    cargo: list(cargo, 'ValidSlotIndices').length,
    technology: list(technology, 'ValidSlotIndices').length,
  };
}

function freighterInventories(player) {
  return ['FreighterInventory', 'FreighterInventory_TechOnly', 'FreighterInventory_Cargo'].map((key) => read(player, key)).filter(isRecord);
}

function updateFreighter(document, { context, name, grade, seed, homeSeed, stats }) {
  const player = playerContext(document, context);
  const current = describeFreighter(player);
  if (!current) throw new Error('Esta partida no tiene un carguero disponible.');
  const edits = [];
  if (name != null && name !== current.name) edits.push([player, 'PlayerFreighterName', checkedName(name)]);
  if (grade != null && grade !== current.grade) {
    edits.push(...inventoryClassEdits(freighterInventories(player), grade));
  }
  const resource = read(player, 'CurrentFreighter');
  if (seed != null && seed !== current.seed) edits.push([resource, 'Seed', checkedSeed(resource, 'Seed', seed)]);
  if (homeSeed != null && homeSeed !== current.homeSeed) {
    const key = 'CurrentFreighterHomeSystemSeed';
    edits.push([player, key, checkedSeed(player, key, homeSeed)]);
  }
  edits.push(...statEdits(freighterInventories(player), freighterStatLabels, stats));
  return applyEdits(document, edits);
}

function updateShip(document, catalog, { context, index, name, grade, seed, preset, parts, stats }) {
  const player = playerContext(document, context);
  const ship = ownedShip(player, index);
  const scene = sceneOf(ship);
  const resource = read(ship, 'Resource');
  const inventoryClass = read(read(ship, 'Inventory'), 'Class');
  const edits = [];
  if (name != null && name !== read(ship, 'Name')) edits.push([ship, 'Name', checkedName(name)]);
  if (grade != null && grade !== read(inventoryClass, 'InventoryClass')) {
    edits.push(...inventoryClassEdits(shipInventories(ship), grade));
  }
  edits.push(...statEdits(shipInventories(ship), shipStatLabels, stats));
  if (preset != null) {
    const selected = catalog.seeds.find((entry) => entry.id === preset && entry.scene === scene);
    if (!selected) throw new Error('Selecciona una nave de la misma familia que el diseño.');
    seed = selected.seed;
  }
  if (seed != null && seed !== list(resource, 'Seed')[1]) {
    if (scene.includes('/BIGGS/')) throw new Error('Cambia el diseño modular de esta nave en Corbetas.');
    edits.push([resource, 'Seed', checkedSeed(resource, 'Seed', seed)]);
  }
  if (parts != null && Object.keys(parts).length) {
    const custom = customSlots(player, index, scene, catalog);
    if (!custom || !isRecord(parts)) throw new Error('Esta nave no incluye una configuración de piezas compatible.');
    let groups = [...custom.groups];
    const useCaret = groups.some((group) => group.startsWith('^'));
    for (const [slotId, itemId] of Object.entries(parts)) {
      if (!itemId) continue;
      const slot = custom.slots.find((entry) => entry.id === slotId);
      const selected = slot?.items.find((entry) => entry.id === itemId);
      if (!selected) throw new Error('La pieza elegida no corresponde a esta ranura.');
      if (selected.groups.every((group) => groups.some((existing) => plainId(existing) === group))) continue;
      const available = new Set(slot.items.flatMap((entry) => entry.groups));
      const shared = new Set(custom.slots.filter((entry) => entry.id !== slotId).flatMap((entry) => entry.items.flatMap((item) => item.groups)));
      groups = groups.filter((group) => !available.has(plainId(group)) || shared.has(plainId(group)));
      for (const group of selected.groups) {
        if (!groups.some((existing) => plainId(existing) === group)) groups.push(`${useCaret ? '^' : ''}${group}`);
      }
    }
    edits.push([custom.data, 'DescriptorGroups', groups]);
  }
  return applyEdits(document, edits);
}

function isCorvetteBase(base) {
  const type = read(base, 'BaseType');
  return text(read(type, 'PersistentBaseTypes') ?? type).toLowerCase() === 'playershipbase';
}

function decimal(value) {
  return isLosslessNumber(value) ? Number(value.value) : typeof value === 'number' ? value : NaN;
}

function vector(value) {
  if (!Array.isArray(value) || value.length < 3) return null;
  const coords = value.slice(0, 3).map(decimal);
  return coords.every(Number.isFinite) ? coords : null;
}

function describeCorvettes(player) {
  return list(player, 'PersistentPlayerBases').flatMap((base, index) => {
    if (!isCorvetteBase(base)) return [];
    const slot = integer(read(base, 'UserData'));
    const ship = slot === null ? null : list(player, 'ShipOwnership')[slot];
    const parts = list(base, 'Objects').map((object, id) => ({ id, part: text(read(object, 'ObjectID')), position: vector(read(object, 'Position')) }));
    return [{ index, slot, name: text(read(ship, 'Name')) || text(read(base, 'Name')) || `Corbeta ${index + 1}`, parts }];
  });
}

function corvetteBase(document, context, index) {
  const base = list(playerContext(document, context), 'PersistentPlayerBases')[Number.isInteger(index) ? index : -1];
  if (!isCorvetteBase(base) || !Array.isArray(read(base, 'Objects'))) throw new Error('Elige una corbeta con un diseño guardado.');
  return base;
}

function updateCorvette(document, catalog, { context, index, partIndex, part, position }) {
  const base = corvetteBase(document, context, index);
  const object = list(base, 'Objects')[Number.isInteger(partIndex) ? partIndex : -1];
  const oldId = text(read(object, 'ObjectID'));
  if (!oldId) throw new Error('No se encontró esa pieza.');
  const edits = [];
  if (part != null && plainId(part) !== plainId(oldId)) {
    const replacement = catalog.corvetteParts.find((entry) => entry.id === plainId(part));
    const original = catalog.corvetteParts.find((entry) => entry.id === plainId(oldId));
    if (!replacement || !original || replacement.group !== original.group) throw new Error('Elige una pieza de la misma categoría.');
    edits.push([object, 'ObjectID', `${oldId.startsWith('^') ? '^' : ''}${replacement.id}`]);
  }
  if (position != null) {
    const original = read(object, 'Position');
    if (!vector(original) || !Array.isArray(position) || position.length !== 3 || position.some((number) => !Number.isFinite(number) || Math.abs(number) > 100000)) {
      throw new Error('Las tres coordenadas deben ser números válidos.');
    }
    const next = position.map((number, axis) => number === decimal(original[axis]) ? original[axis] : number);
    edits.push([object, 'Position', [...next, ...original.slice(3)]]);
  }
  return applyEdits(document, edits);
}

function blueprint(document, { context, index }) {
  const base = corvetteBase(document, context, index);
  return stringify({ auralis: 'corvette-design', schema: 1, objects: list(base, 'Objects') }, null, 2);
}

function importBlueprint(document, { context, index }, json) {
  const base = corvetteBase(document, context, index);
  const existing = list(base, 'Objects');
  const data = parse(json);
  const incoming = Array.isArray(data) ? data : data?.auralis === 'corvette-design' && integer(data.schema) === 1 ? data.objects : null;
  if (!Array.isArray(incoming) || !incoming.length || incoming.length > 10000) throw new Error('El archivo no contiene un plano de corbeta compatible.');
  const sample = existing.find((part) => fieldKey(part, 'ObjectID'));
  if (!sample) throw new Error('Construye una corbeta de destino con al menos una pieza.');
  const idKey = fieldKey(sample, 'ObjectID');
  for (const part of incoming) {
    if (!identifier(read(part, 'ObjectID')) || !vector(read(part, 'Position')) || fieldKey(part, 'ObjectID') !== idKey) {
      throw new Error('El plano tiene piezas inválidas o utiliza otra representación de las claves.');
    }
  }
  return applyEdits(document, [[base, 'Objects', incoming]]);
}

function describeFrigates(player) {
  return list(player, 'FleetFrigates').flatMap((frigate, index) => isRecord(frigate) ? [{
    index,
    name: text(read(frigate, 'CustomName')),
    kind: text(read(read(frigate, 'FrigateClass'), 'FrigateClass')),
    race: text(read(read(frigate, 'Race'), 'AlienRace')),
    grade: text(read(read(frigate, 'InventoryClass'), 'InventoryClass')),
    ...Object.fromEntries(Object.entries(frigateHistory).map(([key, field]) => [key, integer(read(frigate, field))])),
    damage: integer(read(frigate, 'DamageTaken')),
    seed: text(list(frigate, 'ResourceSeed')[1]),
    traits: list(frigate, 'TraitIDs').map(text),
    stats: list(frigate, 'Stats').map(integer),
  }] : []);
}

function updateFrigate(document, { context, index, name, seed, traits, stats, grade, expeditions, successes, failures }) {
  const player = playerContext(document, context);
  const frigate = list(player, 'FleetFrigates')[Number.isInteger(index) ? index : -1];
  if (!isRecord(frigate)) throw new Error('La fragata seleccionada ya no está disponible.');
  const edits = [];
  if (name != null && name !== read(frigate, 'CustomName')) edits.push([frigate, 'CustomName', checkedName(name)]);
  if (seed != null && seed !== list(frigate, 'ResourceSeed')[1]) edits.push([frigate, 'ResourceSeed', checkedSeed(frigate, 'ResourceSeed', seed)]);
  const currentClass = read(frigate, 'InventoryClass');
  if (grade != null && grade !== read(currentClass, 'InventoryClass')) edits.push([currentClass, 'InventoryClass', classValue(grade)]);
  for (const [key, value] of Object.entries({ expeditions, successes, failures })) {
    if (value == null) continue;
    const field = frigateHistory[key];
    if (!Number.isInteger(value) || value < 0 || value > 2147483647) throw new Error('Los contadores de la fragata deben ser enteros no negativos.');
    if (value !== integer(read(frigate, field))) edits.push([frigate, field, value]);
  }
  if (traits != null) {
    const existing = list(frigate, 'TraitIDs');
    if (!Array.isArray(traits) || traits.length !== existing.length || traits.some((id, i) => id !== existing[i] && id !== '^' && !identifier(id))) {
      throw new Error('Usa identificadores válidos para los rasgos y conserva el número de entradas.');
    }
    const formatted = traits.map((id, i) => id === existing[i] || id === '^' ? id : `${existing[i]?.startsWith('^') ? '^' : ''}${plainId(id)}`);
    edits.push([frigate, 'TraitIDs', formatted]);
  }
  if (stats != null) {
    const existing = list(frigate, 'Stats');
    if (!Array.isArray(stats) || stats.length !== existing.length || stats.some((value) => !Number.isInteger(value) || value < -2147483648 || value > 2147483647)) {
      throw new Error('Las estadísticas deben ser enteros y conservar sus posiciones.');
    }
    edits.push([frigate, 'Stats', stats.map((value, i) => value === integer(existing[i]) ? existing[i] : value)]);
  }
  return applyEdits(document, edits);
}

module.exports = { describeShips, describeArchivedShips, describeRareDesigns, describeCorvettes, describeFreighter, describeFrigates, addRareShip, applyRareDesign, updateShip, updateCorvette, updateFreighter, updateFrigate, blueprint, importBlueprint };
