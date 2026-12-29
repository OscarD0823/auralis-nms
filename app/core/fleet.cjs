const { parse, stringify, isLosslessNumber } = require('lossless-json');
const { read, write, list, text, integer, isRecord, fieldKey } = require('./save.cjs');
const { identifier, plainId } = require('./catalog.cjs');

const modelNames = [
  ['BIGGS', 'Corbeta'], ['BIOSHIP_PROC', 'Orgánica'], ['BIOFIGHTER', 'The Wraith'], ['S-CLASS_PROC', 'Exótica'],
  ['VINTAGEINTERCEPTOR', 'Interceptor antiguo'], ['SENTINELSHIP', 'Interceptora'], ['SAILSHIP', 'Solar'], ['VRSPEEDER', 'Utopia Speeder'],
  ['FIGHTERCLASSICGOLD', 'Golden Vector'], ['SPOOKSHIP', 'Boundary Herald'], ['WRACERSE', 'Starborn Phoenix'], ['WRACER', 'Starborn Runner'],
  ['RASAMAMAGOLD', 'Rasamama S36 dorada'], ['DROPSHIP', 'Transporte'], ['SCIENTIFIC', 'Exploración'], ['SHUTTLE', 'Lanzadera'], ['FIGHTER', 'Caza'],
];

function playerContext(document, id) {
  const context = document?.contexts?.find((entry) => entry.id === id);
  if (!context) throw new Error('Abre una partida para editar su hangar.');
  return context.player;
}

function sceneOf(ship) {
  return text(read(read(ship, 'Resource'), 'Filename')).replace(/\\/g, '/').toUpperCase();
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
      family: modelNames.find(([token]) => scene.includes(token))?.[1] ?? 'Nave',
      grade: text(inventoryClass),
      seed: text(list(resource, 'Seed')[1]),
      slots: parts?.slots.map((slot) => ({
        ...slot,
        selected: slot.items.find((item) => item.groups.every((group) => parts.groups.some((existing) => plainId(existing) === group)))?.id ?? '',
      })) ?? [],
    }];
  });
}

function ownedShip(player, index) {
  const ship = list(player, 'ShipOwnership')[Number.isInteger(index) ? index : -1];
  if (!sceneOf(ship)) throw new Error('La nave seleccionada ya no está disponible.');
  return ship;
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
  return {
    scene,
    name: text(read(player, 'PlayerFreighterName')),
    canRename: Boolean(fieldKey(player, 'PlayerFreighterName')),
    family: scene.includes('PIRATEFREIGHTER') ? 'Carguero pirata' : 'Carguero',
    grade: text(read(read(read(player, 'FreighterInventory'), 'Class'), 'InventoryClass')),
    seed: text(list(resource, 'Seed')[1]),
    homeSeed: text(list(player, 'CurrentFreighterHomeSystemSeed')[1]),
  };
}

function updateFreighter(document, { context, name, grade, seed, homeSeed }) {
  const player = playerContext(document, context);
  const current = describeFreighter(player);
  if (!current) throw new Error('Esta partida no tiene un carguero disponible.');
  const edits = [];
  if (name != null && name !== current.name) edits.push([player, 'PlayerFreighterName', checkedName(name)]);
  if (grade != null && grade !== current.grade) {
    if (!['C', 'B', 'A', 'S'].includes(grade)) throw new Error('Clase de carguero inválida.');
    const inventoryClass = read(read(player, 'FreighterInventory'), 'Class');
    edits.push([inventoryClass, 'InventoryClass', grade]);
  }
  const resource = read(player, 'CurrentFreighter');
  if (seed != null && seed !== current.seed) edits.push([resource, 'Seed', checkedSeed(resource, 'Seed', seed)]);
  if (homeSeed != null && homeSeed !== current.homeSeed) {
    const key = 'CurrentFreighterHomeSystemSeed';
    edits.push([player, key, checkedSeed(player, key, homeSeed)]);
  }
  return applyEdits(document, edits);
}

function updateShip(document, catalog, { context, index, name, grade, seed, preset, parts }) {
  const player = playerContext(document, context);
  const ship = ownedShip(player, index);
  const scene = sceneOf(ship);
  const resource = read(ship, 'Resource');
  const inventoryClass = read(read(ship, 'Inventory'), 'Class');
  const edits = [];
  if (name != null && name !== read(ship, 'Name')) edits.push([ship, 'Name', checkedName(name)]);
  if (grade != null && grade !== read(inventoryClass, 'InventoryClass')) {
    if (!['C', 'B', 'A', 'S'].includes(grade)) throw new Error('Clase de nave inválida.');
    edits.push([inventoryClass, 'InventoryClass', grade]);
  }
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

function applyEdits(document, edits) {
  const checked = edits.map(([record, field, value]) => {
    if (!fieldKey(record, field)) throw new Error(`Este formato no permite editar ${field}.`);
    return [record, field, value];
  });
  let changed = false;
  for (const [record, field, value] of checked) {
    if (write(record, field, value)) changed = true;
  }
  document.dirty ||= changed;
  return changed;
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
    expeditions: integer(read(frigate, 'TotalNumberOfExpeditions')),
    seed: text(list(frigate, 'ResourceSeed')[1]),
    traits: list(frigate, 'TraitIDs').map(text),
    stats: list(frigate, 'Stats').map(integer),
  }] : []);
}

function updateFrigate(document, { context, index, name, seed, traits, stats }) {
  const player = playerContext(document, context);
  const frigate = list(player, 'FleetFrigates')[Number.isInteger(index) ? index : -1];
  if (!isRecord(frigate)) throw new Error('La fragata seleccionada ya no está disponible.');
  const edits = [];
  if (name != null && name !== read(frigate, 'CustomName')) edits.push([frigate, 'CustomName', checkedName(name)]);
  if (seed != null && seed !== list(frigate, 'ResourceSeed')[1]) edits.push([frigate, 'ResourceSeed', checkedSeed(frigate, 'ResourceSeed', seed)]);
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

module.exports = { describeShips, describeCorvettes, describeFreighter, describeFrigates, updateShip, updateCorvette, updateFreighter, updateFrigate, blueprint, importBlueprint };
