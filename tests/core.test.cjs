const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { read, decodeDocument, decodeLz4, openDocument, exportDocument, applyDocument } = require('../app/core/save.cjs');
const { loadCatalog, normaliseCatalog, rewardStatus, unlockRewards } = require('../app/core/catalog.cjs');
const fleet = require('../app/core/fleet.cjs');
const mods = require('../app/core/mods.cjs');
const { demo } = require('../app/core/demo.cjs');
const { backupFiles, backupFile } = require('../app/core/backups.cjs');
const { describeModules, updateModule } = require('../app/core/modules.cjs');
const { seedEntry, validateSeedBank, compareObserved, parseSeedList, installedSeeds, mergeSeedEntries } = require('../app/core/seeds.cjs');
const { hangarContext, fleetEntries, nextFeatured } = require('../app/core/hangar.cjs');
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
  const raw = { F2P: 4735, XTp: 'Main', vLc: { '6f=': { '@Cs': [], bIR: resource, kYq: [true, '0x02'], vxi: '', '8ZP': { 'B@N': { '1o6': 'S' } } } } };
  const document = decodeDocument(Buffer.from(JSON.stringify(raw)));
  document.file = path.resolve('sample', 'save.hg');
  const context = hangarContext(document);
  assert.equal(context, 'base');
  assert.equal(fleet.describeFreighter(document.contexts[0].player).family, 'Carguero pirata');
  assert.throws(() => fleet.updateFreighter(document, { context, name: 'Otro', seed: 20 }), /0x/);
  assert.equal(fleet.describeFreighter(document.contexts[0].player).name, '');
  assert.equal(fleet.updateFreighter(document, { context, name: 'Carga Boreal', grade: 'A', seed: '0x1af', homeSeed: '0x24' }), true);
  const edited = fleet.describeFreighter(document.contexts[0].player);
  assert.deepEqual([edited.name, edited.grade, edited.seed, edited.homeSeed], ['Carga Boreal', 'A', '0x1AF', '0x24']);
  const [featured] = fleetEntries(document, context, catalog);
  document.file = path.resolve('sample', 'save2.hg');
  assert.equal(fleetEntries(document, context, catalog)[0].id, featured.id);
  const demoFleet = fleetEntries(demo(catalog).slot, 'base', catalog);
  assert.deepEqual(demoFleet.map((entry) => entry.kind), ['ships', 'freighter', 'corvettes', 'ships']);
  assert.equal(nextFeatured(demoFleet, demoFleet[0].id).kind, 'freighter');
  assert.equal(nextFeatured(demoFleet, demoFleet.at(-1).id), demoFleet[0]);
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
  const stats = [...frigate.stats];
  stats[0] = 18;
  assert.equal(fleet.updateFrigate(slot, { context: 'base', index: frigate.index, name: 'Longitud', stats }), true);
  assert.equal(fleet.describeFrigates(player)[0].name, 'Longitud');
  assert.equal(fleet.describeFrigates(player)[0].stats[0], 18);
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
