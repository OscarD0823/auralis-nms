const { decodeDocument } = require('./save-data.cjs');

function demo(catalog) {
  const model = catalog.fabrication[0];
  const tech = (Id, X, Y) => ({ Id, Type: { InventoryType: 'Technology' }, Index: { X, Y }, FullyInstalled: true });
  const ship = (Name, Filename, Seed, InventoryClass) => ({
    Name, Resource: { Filename, Seed: [true, Seed] },
    Inventory: { Class: { InventoryClass }, Slots: [], BaseStatValues: [{ BaseStatID: '^SHIP_DAMAGE', Value: 35 }] },
  });
  const grid = (Slots) => ({
    Width: 4, Height: 3, Slots,
    ValidSlotIndices: Array.from({ length: 10 }, (_, index) => ({ X: index % 4, Y: Math.floor(index / 4) })),
    SpecialSlots: [{ Type: { InventorySpecialSlotType: 'TechBonus' }, Index: { X: 0, Y: 0 } }],
  });
  const corvettePart = (ObjectID, Position) => ({ ObjectID: `^${ObjectID}`, Position: [...Position, 1], At: [0, 0, 1], Up: [0, 1, 0] });
  const player = {
    PlayerFreighterName: 'Vigía de Ámbar',
    CurrentFreighter: { Filename: 'MODELS/COMMON/SPACECRAFT/INDUSTRIAL/FREIGHTER.SCENE.MBIN', Seed: [true, '0x7811'] },
    CurrentFreighterHomeSystemSeed: [true, '0x92B1'],
    FreighterInventory: { Class: { InventoryClass: 'A' }, BaseStatValues: [{ BaseStatID: '^FREI_HYPERDRIVE', Value: 42 }, { BaseStatID: '^FREI_FLEET', Value: 26 }] },
    ShipOwnership: [
      ship('Correo de Cobre', model.scene, '0x436F70706572', 'A'),
      ship('Luz de Nácar', catalog.seeds[0].scene, catalog.seeds[0].seed, 'S'),
      ship('Bóveda Boreal', 'MODELS/COMMON/SPACECRAFT/BIGGS/BIGGS.SCENE.MBIN', '0xB0A1', 'A'),
      ship('', '', '0x0', 'C'),
    ],
    CharacterCustomisationData: [null, null, null, { SelectedPreset: '^', CustomData: { DescriptorGroups: model.slots.flatMap((slot) => slot.items[0].groups.map((group) => `^${group}`)) } }],
    PersistentPlayerBases: [
      { BaseType: { PersistentBaseTypes: 'HomePlanetBase' }, Name: 'Base del ejemplo', UserData: 0, Objects: [] },
      { BaseType: { PersistentBaseTypes: 'PlayerShipBase' }, UserData: 2, Objects: [corvettePart('B_COK_A', [0, 0, 2]), corvettePart('B_COK_B', [0, 0, 0])] },
    ],
    FleetFrigates: [
      { CustomName: 'Umbral Gris', FrigateClass: { FrigateClass: 'Combat' }, Race: { AlienRace: 'Warriors' }, ResourceSeed: [true, '0x1192'], TraitIDs: ['^', '^', '^', '^', '^'], Stats: [16, 4, 3, 7], TotalNumberOfExpeditions: 12, InventoryClass: { InventoryClass: 'B' }, TotalNumberOfSuccessfulEvents: 54, TotalNumberOfFailedEvents: 2, DamageTaken: 0 },
      { CustomName: 'Vela del Norte', FrigateClass: { FrigateClass: 'Exploration' }, Race: { AlienRace: 'Explorers' }, ResourceSeed: [true, '0x183A'], TraitIDs: ['^', '^', '^', '^', '^'], Stats: [3, 15, 5, 7], TotalNumberOfExpeditions: 7 },
    ],
    KnownTech: ['^SHIPJUMP1', '^SHIPGUN1', '^JET1'],
    SettlementLocalSaveData: [{ Seed: '0x174' }],
    SettlementStatesV2: [
      { Name: 'Puerto de Ámbar', SeedValue: '0x174', Population: 27, Stats: [4, 68, 153000, 42000, 0, 21000, 0, 0] },
      { Name: 'Estación visitante', SeedValue: '0x501', Population: 23, Stats: [4, 54, 100000, 15000, 0, 0, 0, 0] },
    ],
  };
  player.Inventory_TechOnly = grid([tech('^UP_JETX#318', 0, 0), tech('^UP_JETX#1470', 1, 0)]);
  player.ShipOwnership[0].Inventory_TechOnly = grid([tech('^UP_HYPX#1', 0, 0), tech('^UP_HYPX#2', 0, 1)]);
  const account = { Version: 500, UserSettingsData: { UnlockedSeasonRewards: [], UnlockedTwitchRewards: ['^TWITCH_001'] } };
  const slot = { Version: 4735, Platform: 'Win|Final', BaseContext: { PlayerStateData: player } };
  return {
    account: { ...decodeDocument(new TextEncoder().encode(JSON.stringify(account))), filename: 'cuenta-demostración.json', dirty: false, demo: true },
    slot: { ...decodeDocument(new TextEncoder().encode(JSON.stringify(slot))), filename: 'hangar-demostración.json', dirty: false, demo: true },
  };
}

module.exports = { demo };
