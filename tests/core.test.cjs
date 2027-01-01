const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { read, list, decodeDocument, decodeLz4, openDocument, exportDocument, applyDocument } = require('../app/core/save.cjs');
const { normaliseCatalog, rewardStatus, unlockRewards } = require('../app/core/catalog.cjs');
const { loadCatalog } = require('../app/core/catalog-file.cjs');
const fleet = require('../app/core/fleet.cjs');
const { describeInventories, updateCharge, validAdditions } = require('../app/core/inventories.cjs');
const { describeSettlements, updateSettlement } = require('../app/core/settlements.cjs');
const { describeBlueprints, unlockBlueprints } = require('../app/core/technology.cjs');
const mods = require('../app/core/mods.cjs');
const { demo } = require('../app/core/demo.cjs');
const { backupFiles, backupFile } = require('../app/core/backups.cjs');
const { describeModules, updateModule } = require('../app/core/modules.cjs');
const { seedEntry, validateSeedBank, compareObserved, parseSeedList, installedSeeds, mergeSeedEntries } = require('../app/core/seeds.cjs');
const { hangarContext, hangarCandidates, fleetEntries, nextFeatured } = require('../app/core/hangar.cjs');
const catalog = normaliseCatalog(require('../app/catalog/default.json'));
const { gameFixture, hgBlock, zipFixture } = require('./fixtures.cjs');

async function scratch(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'auralis-nms-test-'));
  t.after(async () => {
    if (path.dirname(path.resolve(root)) === path.resolve(os.tmpdir()) && path.basename(root).startsWith('auralis-nms-test-')) {
      await fs.rm(root, { recursive: true, force: true });
    }
  });
  return root;
}

test('lee guardados HG por bloques con claves compactas y números de 64 bits', async (t) => {
  const directory = await scratch(t);
  const raw = Buffer.from('{"F2P":4735,"vLc":{"6f=":{"@Cs":[],";Du":[],"F?0":[]}},"Preserve":18446744073709551615,"Otro":"Órbita"}\0');
  const cut = raw.indexOf(Buffer.from('Ó')) + 1;
  const file = path.join(directory, 'save.hg');
  await fs.writeFile(file, Buffer.concat([hgBlock(raw.subarray(0, cut)), hgBlock(raw.subarray(cut))]));
  await fs.writeFile(path.join(directory, 'mf_save.hg'), 'companion fixture');
  const slot = await openDocument(file);
  assert.equal(slot.kind, 'slot');
  assert.equal(slot.format, 'HG · LZ4');
  assert.equal(slot.writable, false);
  assert.equal(slot.root.Preserve.value, '18446744073709551615');
  const copy = path.join(directory, 'editado.json');
  await exportDocument(slot, copy);
  const result = await fs.readFile(copy, 'utf8');
  assert.match(result, /18446744073709551615/);
  assert.match(result, /Órbita/);
  await assert.rejects(exportDocument(slot, copy), /Ya existe/);
  const overlap = Buffer.concat([Buffer.from([0x32]), Buffer.from('abc'), Buffer.from([3, 0, 0x50]), Buffer.from('defgh')]);
  assert.equal(decodeLz4(overlap, 14).toString(), 'abcabcabcdefgh');
  assert.throws(() => decodeDocument(hgBlock('{"a":5}').subarray(0, -1)), /Tamaño de bloque/);
});

test('incorpora semillas de una lista atribuida y módulos instalados conservando mediciones propias', () => {
  const list = parseSeedList([
    'Lista consultada en zencq/Pi', 'UP_HYPX – Hyperdrive', '1', 'Motor de prueba', 'LY 319.99996, 100%', '...',
    'Viajero (PC):crown: — 27/03/2025 9:02', 'UP_TESTX — Ejemplo', '441', 'Otro módulo', 'Damage 4.09124, Rate (null)',
  ].join('\n'), 'Lista.txt');
  assert.deepEqual(list.map((entry) => entry.key), ['UP_HYPX#1', 'UP_TESTX#441']);
  assert.deepEqual(list[0].stats, [{ label: 'Alcance de salto', value: 319.99996, unit: 'al', goal: 'higher' }]);
  assert.match(list[0].notes, /100%/);
  assert.deepEqual(list[0].sources, ['Lista de Viajero', 'zencq/Pi y aportes de la comunidad']);
  const installed = installedSeeds(demo(catalog).slot);
  assert.equal(installed.length, 4);
  const own = seedEntry({ family: 'UP_HYPX', seed: 1, label: 'Mi medición', game: '7.16', stats: [{ label: 'Alcance de salto', value: 302, unit: 'al' }] });
  const { entries, added, updated } = mergeSeedEntries([own], [...list, ...installed]);
  assert.equal(added, 4);
  assert.equal(updated, 1);
  assert.equal(entries[0].label, own.label);
  assert.equal(entries[0].game, own.game);
  assert.deepEqual(entries[0].stats, own.stats);
  assert.deepEqual(entries[0].sources, [...list[0].sources, 'Partida de demostración']);
  assert.deepEqual(mergeSeedEntries(entries, [...list, ...installed]), { entries, added: 0, updated: 0 });
});

test('rota por la flota de un mismo slot HG y edita los campos compactos del carguero', () => {
  const resource = { '93M': 'MODELS/COMMON/SPACECRAFT/INDUSTRIAL/PIRATEFREIGHTER.SCENE.MBIN', '@EL': [true, '0x01'] };
  const mirrored = { 'B@N': { '1o6': 'S' }, '@bB': [{ QL1: '^FREI_FLEET', '>MX': 40 }] };
  const raw = { F2P: 4735, XTp: 'Main', vLc: { '6f=': { '@Cs': [], bIR: resource, kYq: [true, '0x02'], vxi: '', '8ZP': mirrored, '0wS': mirrored } } };
  const document = decodeDocument(Buffer.from(JSON.stringify(raw)));
  document.file = path.resolve('sample', 'save.hg');
  const context = hangarContext(document);
  assert.equal(context, 'base');
  assert.equal(fleet.describeFreighter(document.contexts[0].player).family, 'Carguero pirata');
  assert.throws(() => fleet.updateFreighter(document, { context, name: 'Otro', seed: 20 }), /0x/);
  assert.equal(fleet.describeFreighter(document.contexts[0].player).name, '');
  assert.equal(fleet.updateFreighter(document, { context, name: 'Carga Boreal', grade: 'A', seed: '0x1af', homeSeed: '0x24', stats: { FREI_FLEET: 52.5 } }), true);
  const edited = fleet.describeFreighter(document.contexts[0].player);
  assert.deepEqual([edited.name, edited.grade, edited.seed, edited.homeSeed], ['Carga Boreal', 'A', '0x1AF', '0x24']);
  assert.equal(edited.stats[0].value, 52.5);
  const tech = read(document.contexts[0].player, 'FreighterInventory_TechOnly');
  assert.equal(read(read(tech, 'Class'), 'InventoryClass'), 'A');
  assert.equal(read(list(tech, 'BaseStatValues')[0], 'Value'), 52.5);
  const [featured] = fleetEntries(document, context, catalog);
  document.file = path.resolve('sample', 'save2.hg');
  assert.equal(fleetEntries(document, context, catalog)[0].id, featured.id);
  const demoFleet = fleetEntries(demo(catalog).slot, 'base', catalog);
  assert.deepEqual(demoFleet.map((entry) => entry.kind), ['ships', 'freighter', 'corvettes', 'ships']);
  assert.equal(nextFeatured(demoFleet, demoFleet[0].id).kind, 'freighter');
  assert.equal(nextFeatured(demoFleet, demoFleet.at(-1).id), demoFleet[0]);
});

test('prioriza el autoguardado de la ranura elegida y distingue naves archivadas de planos sin nave', () => {
  const file = (folder, name, modified) => ({ file: path.join(folder, name), modified });
  const manual = file('steam', 'save2.hg', 15);
  const auto = file('steam', 'save.hg', 20);
  const other = file('steam', 'save3.hg', 50);
  const copy = file('steam', 'copia.json', 90);
  const second = file('otro', 'save.hg', 100);
  assert.deepEqual(hangarCandidates([manual, auto, other, copy, second], manual.file), [auto, manual]);
  assert.deepEqual(hangarCandidates([manual, auto, other, copy], copy.file), [other, auto, manual]);
  assert.deepEqual(hangarCandidates([manual, second]), []);

  const { slot } = demo(catalog);
  const { player } = slot.contexts[0];
  const scene = 'MODELS/COMMON/SPACECRAFT/FIGHTERS/FIGHTERSPECIALSWITCH.SCENE.MBIN';
  player.PrimaryShip = 0;
  player.ArchivedShipOwnership = [{ ArchivedName: 'Mi Horizon', ArchivedInventoryClass: { InventoryClass: 'S' }, Ownership: { Resource: { Filename: scene, Seed: [true, '0x6'] } } }];
  player.PersistentPlayerBases.push({ ...player.PersistentPlayerBases[1], UserData: 7 });
  const entries = fleetEntries(slot, 'base', catalog);
  assert.equal(entries.find((entry) => entry.active).name, 'Correo de Cobre');
  assert.equal(entries.filter((entry) => entry.kind === 'corvettes').length, 1);
  const archived = entries.find((entry) => entry.archived);
  assert.equal(archived.name, 'Mi Horizon');
  assert.notEqual(entries[0].id, archived.id);
  const clone = fleet.addRareShip(slot, { context: 'base', id: 'horizon-vector', donor: 0 });
  assert.equal(fleet.describeShips(player, catalog).find((entry) => entry.index === clone).seed, '0x6');
});

test('aplica un cambio al HG comprimido independiente conservando su formato', async (t) => {
  const root = await scratch(t);
  const file = path.join(root, 'save.hg');
  const old = Buffer.from('{"PlayerStateData":{"ShipOwnership":[],"FleetFrigates":[],"Inventory_TechOnly":{"Slots":[{"Type":{"InventoryType":"Technology"},"Id":"^UP_JETX#318","Index":{"X":0,"Y":1}}]}},"UserTag":18446744073709551615}\0');
  const before = hgBlock(old);
  await fs.writeFile(file, before);
  const draft = await openDocument(file);
  assert.equal(draft.writable, true);
  const [module] = describeModules(draft, 'base');
  assert.equal(updateModule(draft, 'base', { key: module.key, id: module.id, seed: '8251' }), true);
  const backups = path.join(root, 'originales');
  const backup = await applyDocument(draft, backups);
  assert.deepEqual(await fs.readFile(path.join(backups, backup)), before);
  const next = await openDocument(file);
  assert.equal(next.format, 'HG · LZ4');
  assert.equal(next.root.UserTag.value, '18446744073709551615');
  assert.equal(describeModules(next, 'base')[0].id, '^UP_JETX#8251');
});

test('respalda un perfil realista en cada inicio y copia los metadatos como bytes', async (t) => {
  const root = await scratch(t);
  const game = path.join(root, 'perfil');
  const backups = path.join(root, 'backups');
  await fs.mkdir(game);
  const files = {
    'accountdata.hg': Buffer.from('{"UnlockedTwitchRewards":[],"UnlockedSeasonRewards":[]}'),
    'mf_accountdata.hg': Buffer.from([1, 39, 27, 0, 255]),
    'save.hg': hgBlock('{"PlayerStateData":{"ShipOwnership":[]}}'),
    'mf_save.hg': Buffer.from([2, 38, 26, 0, 254]),
  };
  for (const [name, bytes] of Object.entries(files)) await fs.writeFile(path.join(game, name), bytes);
  await fs.writeFile(path.join(game, 'otro.json'), '{}');
  const account = path.join(game, 'accountdata.hg');
  const startup = await backupFiles([account, path.join(game, 'save.hg')], backups);
  assert.deepEqual(startup.errors, []);
  assert.equal(startup.completed.length, 1);
  assert.equal(startup.completed[0].count, 4);
  const opened = await openDocument(account);
  const beforeEdit = await backupFile(account, backups, { expectedHash: opened.hash });
  assert.notEqual(beforeEdit.name, startup.completed[0].name);
  for (const [name, bytes] of Object.entries(files)) {
    assert.deepEqual(await fs.readFile(path.join(backups, startup.completed[0].name, name)), bytes);
    assert.deepEqual(await fs.readFile(path.join(backups, beforeEdit.name, name)), bytes);
  }
  await assert.rejects(backupFile(account, backups, { expectedHash: 'otra-versión' }), /cambió después/);
  assert.equal((await fs.readdir(backups)).length, 2);
});

test('desbloquea Twitch y expediciones por lotes de forma idempotente', () => {
  const input = '{"F2P":500,"B89":{"<5B":["^TWITCH_001","^LOCAL_UNKNOWN"],"d4U":[],"Other":true}}\0';
  const account = decodeDocument(Buffer.from(input), 'accountdata.hg');
  assert.equal(account.kind, 'account');
  assert.equal(unlockRewards(account, catalog, { kind: 'twitch' }), 434);
  assert.equal(rewardStatus(account, 'twitch').size, 436);
  assert.equal(unlockRewards(account, catalog, { kind: 'twitch' }), 0);
  assert.equal(unlockRewards(account, catalog, { kind: 'expedition', expedition: 2 }), 6);
  assert.equal(rewardStatus(account, 'expedition').size, 6);
  assert.equal(account.settings.Other, true);
  assert.equal(account.dirty, true);
  assert.equal(catalog.rewards.filter((entry) => entry.kind === 'expedition').length, 293);
});

test('crea un respaldo antes de aplicar cambios a un archivo independiente', async (t) => {
  const root = await scratch(t);
  const file = path.join(root, 'accountdata.hg');
  const original = '{"UserSettingsData":{"UnlockedTwitchRewards":[],"UnlockedSeasonRewards":[]}}\0\0';
  await fs.writeFile(file, original);
  const account = await openDocument(file);
  assert.equal(account.writable, true);
  unlockRewards(account, catalog, { kind: 'twitch', id: '^TWITCH_002' });
  await exportDocument(account, path.join(root, 'copia.json'));
  const backups = path.join(root, 'respaldo');
  const backup = await applyDocument(account, backups);
  assert.equal(await fs.readFile(path.join(backups, backup), 'utf8'), original);
  assert.match(await fs.readFile(file, 'utf8'), /\^TWITCH_002[^\0]*\0\0$/);
  assert.equal(account.dirty, false);
  await fs.writeFile(path.join(root, 'mf_accountdata.hg'), 'companion fixture');
  assert.equal((await openDocument(file)).writable, false);
  unlockRewards(account, catalog, { kind: 'twitch', id: '^TWITCH_003' });
  await assert.rejects(applyDocument(account, backups), /Guardar copia JSON/);
});

test('rechaza guardar sobre un original que cambió desde que se abrió', async (t) => {
  const root = await scratch(t);
  const file = path.join(root, 'account.json');
  await fs.writeFile(file, '{"UnlockedTwitchRewards":[],"UnlockedSeasonRewards":[]}');
  const account = await openDocument(file);
  unlockRewards(account, catalog, { kind: 'twitch', id: '^TWITCH_002' });
  const concurrent = '{"UnlockedTwitchRewards":[],"UnlockedSeasonRewards":["^OTHER"]}';
  await fs.writeFile(file, concurrent);
  await assert.rejects(applyDocument(account, path.join(root, 'backup')), /cambió en disco/);
  assert.equal(await fs.readFile(file, 'utf8'), concurrent);
});

test('edita una nave fabricada y aplica diseños raros solo a la familia compatible', () => {
  const { slot } = demo(catalog);
  const player = slot.contexts[0].player;
  let [crafted, exotic] = fleet.describeShips(player, catalog);
  const [cockpit, engine] = crafted.slots;
  const next = cockpit.items[1].id;
  assert.equal(fleet.updateShip(slot, catalog, { context: 'base', index: 0, name: 'Nuevo caza', parts: { [cockpit.id]: next } }), true);
  [crafted] = fleet.describeShips(player, catalog);
  assert.equal(crafted.name, 'Nuevo caza');
  assert.equal(crafted.slots[0].selected, next);
  assert.equal(crafted.slots[1].selected, engine.selected);
  assert.throws(() => fleet.updateShip(slot, catalog, { context: 'base', index: 0, name: 'Sin aplicar', preset: 'squid-crimson' }), /misma familia/);
  assert.equal(fleet.describeShips(player, catalog)[0].name, 'Nuevo caza');
  fleet.updateShip(slot, catalog, { context: 'base', index: exotic.index, preset: 'squid-crimson' });
  exotic = fleet.describeShips(player, catalog)[1];
  assert.equal(exotic.seed, '0xC56D6DA0CF0B4AA4');
});

test('añade diseños raros a una plaza libre y usa bonificaciones sin tocar las naves originales', () => {
  const { slot } = demo(catalog);
  const { player } = slot.contexts[0];
  const [original] = list(player, 'ShipOwnership');
  const cargo = read(original, 'Inventory');
  cargo.Slots.push({ Id: '^CARBON', Amount: 50 });
  assert.throws(() => fleet.addRareShip(slot, { context: 'base', id: 'the-wraith', donor: 0 }), /compatible/);
  const index = fleet.addRareShip(slot, { context: 'base', id: 'golden-vector', donor: 0 });
  const copy = list(player, 'ShipOwnership')[index];
  assert.equal(index, 3);
  assert.equal(fleet.describeShips(player, catalog).at(-1).family, 'Golden Vector');
  assert.equal(cargo.Slots.length, 1);
  assert.deepEqual(read(read(copy, 'Inventory'), 'Slots'), []);
  assert.notEqual(copy, original);
  assert.throws(() => fleet.applyRareDesign(slot, catalog, { context: 'base', id: 'horizon-vector', donor: 0 }), /nave fabricada/);
  assert.equal(fleet.applyRareDesign(slot, catalog, { context: 'base', id: 'horizon-vector', donor: index }), true);
  const slots = list(read(copy, 'Inventory_TechOnly'), 'Slots');
  assert.equal(fleet.updateShip(slot, catalog, { context: 'base', index, grade: 'S', stats: { SHIP_DAMAGE: 72.5 } }), true);
  const ship = fleet.describeShips(player, catalog).at(-1);
  assert.equal(ship.family, 'Horizon Vector NX');
  assert.equal(ship.grade, 'S');
  assert.equal(ship.stats[0].value, 72.5);
  assert.equal(list(read(copy, 'Inventory_TechOnly'), 'Slots'), slots);
  assert.throws(() => fleet.addRareShip(slot, { context: 'base', id: 'golden-vector', donor: 0 }), /plaza libre/);
});

test('protege las ranuras supercargadas originales y permite retirar las registradas por Auralis', () => {
  const slot = decodeDocument(Buffer.from(JSON.stringify({ '6f=': {
    '@Cs': [], PMT: { '=Tb': 3, 'N9>': 1, ':No': [], 'hl?': [{ '>Qh': 0, 'XJ>': 0 }, { '>Qh': 1, 'XJ>': 0 }],
      MMm: [{ Vn8: { QA1: 'TechBonus' }, '3ZH': { '>Qh': 0, 'XJ>': 0 } }],
    },
  } })));
  const original = { id: 'suit', x: 0, y: 0, charged: false };
  const extra = { id: 'suit', x: 1, y: 0, charged: true };
  assert.throws(() => updateCharge(slot, 'base', original), /protegida/);
  assert.throws(() => updateCharge(slot, 'base', { ...extra, x: 2 }), /bloqueada/);
  assert.equal(updateCharge(slot, 'base', extra), true);
  assert.deepEqual(describeInventories(slot, 'base')[0].cells[0].map((cell) => cell.state), ['original', 'added', 'locked']);
  const saved = decodeDocument(Buffer.from(require('lossless-json').stringify(slot.root)));
  saved.chargedAdditions = validAdditions(JSON.parse(JSON.stringify(slot.chargedAdditions)));
  assert.throws(() => updateCharge(saved, 'base', original), /protegida/);
  assert.equal(updateCharge(saved, 'base', { ...extra, charged: false }), true);
  const inventory = read(saved.contexts[0].player, 'Inventory_TechOnly');
  assert.equal(list(inventory, 'SpecialSlots').length, 1);
  assert.equal(list(inventory, 'ValidSlotIndices').length, 2);
});

test('mejora estadísticas de asentamientos propios y desbloquea planos de forma idempotente', () => {
  const { slot } = demo(catalog);
  const { player } = slot.contexts[0];
  const [owned] = describeSettlements(slot, 'base');
  assert.equal(describeSettlements(slot, 'base').length, 1);
  assert.throws(() => updateSettlement(slot, 'base', { index: 1, values: { population: 50 } }), /administras/);
  assert.throws(() => updateSettlement(slot, 'base', { index: 0, values: { production: 500000, debt: 1.4 } }), /entero/);
  assert.equal(describeSettlements(slot, 'base')[0].production, owned.production);
  assert.equal(updateSettlement(slot, 'base', { index: 0, values: { production: 500000, debt: 0 } }), true);
  assert.deepEqual(describeSettlements(slot, 'base')[0], { ...owned, production: 500000, debt: 0 });
  assert.equal(unlockBlueprints(slot, 'base', { id: 'SHIPSCAN_ECON' }), 1);
  assert.equal(unlockBlueprints(slot, 'base', { id: 'SHIPSCAN_ECON' }), 0);
  assert.equal(list(player, 'KnownTech').at(-1), '^SHIPSCAN_ECON');
  assert.ok(describeBlueprints(slot, 'base').find((entry) => entry.id === 'SHIPSCAN_ECON').known);
});

test('edita los módulos de una corbeta y transfiere únicamente el plano', () => {
  const { slot } = demo(catalog);
  const player = slot.contexts[0].player;
  const [original] = fleet.describeCorvettes(player);
  assert.equal(original.name, 'Bóveda Boreal');
  assert.equal(original.slot, 2);
  const first = { context: 'base', index: original.index, partIndex: 0 };
  assert.equal(fleet.updateCorvette(slot, catalog, { ...first, part: 'B_COK_B', position: [2, 1.5, -3] }), true);
  const changed = fleet.describeCorvettes(player)[0].parts[0];
  assert.equal(changed.part, '^B_COK_B');
  assert.deepEqual(changed.position, [2, 1.5, -3]);
  const design = fleet.blueprint(slot, first);
  const recreated = demo(catalog).slot;
  assert.equal(fleet.importBlueprint(recreated, first, design), true);
  const base = recreated.contexts[0].player.PersistentPlayerBases;
  assert.equal(read(read(base[0], 'BaseType'), 'PersistentBaseTypes'), 'HomePlanetBase');
  assert.equal(fleet.describeCorvettes(recreated.contexts[0].player)[0].slot, 2);
  assert.deepEqual(fleet.describeCorvettes(recreated.contexts[0].player)[0].parts[0].position, [2, 1.5, -3]);
});

test('edita los datos de una fragata dentro del contexto seleccionado', () => {
  const { slot } = demo(catalog);
  const player = slot.contexts[0].player;
  const [frigate] = fleet.describeFrigates(player);
  const context = 'base';
  const stats = [...frigate.stats];
  stats[0] = 18;
  assert.equal(fleet.updateFrigate(slot, { context, index: frigate.index, name: 'Longitud', stats }), true);
  assert.equal(fleet.describeFrigates(player)[0].name, 'Longitud');
  assert.equal(fleet.describeFrigates(player)[0].stats[0], 18);
  assert.equal(fleet.updateFrigate(slot, { context, index: frigate.index, grade: 'A', expeditions: 20, successes: 80, failures: 0 }), true);
  const edited = fleet.describeFrigates(player)[0];
  assert.deepEqual([edited.grade, edited.expeditions, edited.successes, edited.failures, edited.damage], ['A', 20, 80, 0, 0]);
  assert.throws(() => fleet.updateFrigate(slot, { context, index: frigate.index, grade: 'S', failures: -1 }), /enteros no negativos/);
  assert.equal(fleet.describeFrigates(player)[0].grade, 'A');
  assert.throws(() => fleet.updateFrigate(slot, { context: 'expedition', index: frigate.index, name: 'Otro' }), /Abre una partida/);
});

test('edita la semilla de una tecnología sin mover su ranura ni cambiar su tipo', () => {
  const { slot } = demo(catalog);
  const player = slot.contexts[0].player;
  player.Multitools = [{ Store: { Slots: [{ Type: { InventoryType: 'Technology' }, Id: '^UP_LASERX#62', Index: { X: 6, Y: 4 } }] } }];
  player.ActiveMultioolIndex = 0;
  player.WeaponInventory = { Slots: [{ Type: { InventoryType: 'Technology' }, Id: '^UP_LASERX#62', Index: { X: 6, Y: 4 } }] };
  const active = describeModules(slot, 'base').filter((entry) => entry.family === 'UP_LASERX');
  assert.equal(active.length, 1);
  const [target] = active;
  assert.throws(() => updateModule(slot, 'base', { key: target.key, id: target.id, seed: 100000 }), /99999/);
  assert.equal(updateModule(slot, 'base', { key: target.key, id: target.id, seed: 7512 }), true);
  assert.deepEqual(describeModules(slot, 'base').find((entry) => entry.key === target.key), { ...target, id: '^UP_LASERX#7512', seed: 7512 });
  assert.equal(player.Multitools[0].Store.Slots[0].Id, '^UP_LASERX#7512');
  assert.equal(read(player.WeaponInventory.Slots[0], 'Type').InventoryType, 'Technology');
  assert.throws(() => updateModule(slot, 'base', { key: target.key, id: target.id, seed: 36 }), /cambió/);
});

test('compara bonificaciones por familia, unidad, versión y dirección de mejora', () => {
  const create = (seed, game, range, fuel) => seedEntry({ family: '^UP_HYPX', seed, game, stats: [
    { label: 'Alcance', unit: 'al', goal: 'higher', value: range },
    { label: 'Coste de combustible', unit: '%', goal: 'lower', value: fuel },
  ] });
  const a = create(10, '7.16', 210, 9.5);
  const b = create(20, '7.16', 205, 7.2);
  const entries = validateSeedBank({ schema: 1, entries: [a, b] });
  assert.equal(entries[0].key, 'UP_HYPX#10');
  const result = compareObserved(...entries);
  assert.equal(result.outcome, 'mixed');
  assert.deepEqual(result.rows.map(({ winner }) => winner), ['left', 'right']);
  assert.equal(compareObserved(a, create(20, '6.02', 205, 7.2)).outcome, null);
});

test('importa datos de un parche posterior conservando el catálogo de piezas', async (t) => {
  const root = await scratch(t);
  const file = path.join(root, 'Rewards.json');
  await fs.writeFile(file, JSON.stringify([
    { Id: '^TWITCH_999', Name: 'Nuevo drop de prueba', Category: 'twitch' },
    { Id: '^EXPD_TEST_REWARD', Name: 'Premio de prueba', Category: 'season', SeasonId: 24, StageId: 5 },
  ]));
  const next = await loadCatalog(file, catalog, '7.17');
  assert.equal(next.game, '7.17');
  assert.equal(next.rewards.length, 2);
  assert.equal(next.corvetteParts.length, catalog.corvetteParts.length);
  assert.equal(next.seeds.length, catalog.seeds.length);
  await assert.rejects(loadCatalog(file, catalog, ''), /versión del juego/);
});

test('instala ZIP y carpeta, bloquea colisiones y recupera un mod retirado', async (t) => {
  const root = await scratch(t);
  const { game } = await gameFixture(root);
  const zip = path.join(root, 'Orbit.zip');
  await fs.writeFile(zip, zipFixture('GAMEDATA/MODS/Orbit/METADATA/TEST.MBIN', 'datos del mod'));
  assert.equal(await mods.installMod(game, zip), 'Orbit');
  const deployed = path.join(game, 'GAMEDATA', 'MODS', 'Orbit', 'METADATA', 'TEST.MBIN');
  assert.equal(await fs.readFile(deployed, 'utf8'), 'datos del mod');
  await assert.rejects(mods.installMod(game, zip), /Ya hay un mod/);
  await mods.moveMod(game, { key: 'Orbit', state: 'active', action: 'disable' });
  await assert.rejects(fs.stat(deployed), { code: 'ENOENT' });
  await mods.moveMod(game, { key: 'Orbit', state: 'inactive', action: 'enable' });
  await mods.moveMod(game, { key: 'Orbit', state: 'active', action: 'uninstall' });
  const [retired] = (await mods.listMods(game)).mods;
  assert.deepEqual([retired.name, retired.state], ['Orbit', 'removed']);
  await mods.moveMod(game, { key: retired.key, state: 'removed', action: 'restore' });
  const [restored] = (await mods.listMods(game)).mods;
  assert.equal(restored.state, 'inactive');
  const folder = path.join(root, 'Prism');
  await fs.mkdir(path.join(folder, 'MODELS'), { recursive: true });
  await fs.writeFile(path.join(folder, 'MODELS', 'PRISM.SCENE.MBIN'), 'fixture');
  assert.equal(await mods.installMod(game, folder), 'Prism');
  assert.equal((await mods.listMods(game)).mods.length, 2);
});

test('detecta PAK antiguos y respalda la configuración global de mods', async (t) => {
  const root = await scratch(t);
  const { game, settings } = await gameFixture(root);
  const zip = path.join(root, 'legacy.zip');
  await fs.writeFile(zip, zipFixture('Legacy.pak', 'fixture de formato antiguo'));
  await assert.rejects(mods.installMod(game, zip), /formato PAK/);
  const file = path.join(settings, 'GCMODSETTINGS.MXML');
  const original = '<Data><Property name="DisableAllMods" value="true" /><Property name="Other" value="true" /></Data>';
  await fs.writeFile(file, original);
  assert.equal((await mods.listMods(game)).globalDisabled, true);
  assert.equal(await mods.enableGameMods(game), true);
  assert.equal((await mods.listMods(game)).globalDisabled, false);
  assert.match(await fs.readFile(file, 'utf8'), /name="Other" value="true"/);
  const storage = path.join(game, 'GAMEDATA', '.auralis-nms');
  const backup = (await fs.readdir(storage)).find((name) => /^GCMODSETTINGS-/.test(name));
  assert.equal(await fs.readFile(path.join(storage, backup), 'utf8'), original);
});
