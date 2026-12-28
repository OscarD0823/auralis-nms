const fs = require('node:fs');
const path = require('node:path');
const { normaliseCatalog, convertRewards, plainId } = require('../app/core/catalog.cjs');

const [game, rewards, output, fabrication, corvette] = process.argv.slice(2);
if (!game || !rewards || !output) {
  console.error('Uso: npm run catalog:build -- <version> <Rewards.json> <salida.json> [ShipCustomisation.json] [Corvette.json]');
  process.exit(1);
}

function load(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

const configFile = path.join(__dirname, '../app/catalog/default.json');
const baseline = fs.existsSync(configFile) ? load(configFile) : load(path.join(__dirname, '../app/catalog/initial.json'));
const catalog = normaliseCatalog({
  ...baseline,
  game,
  rewards: convertRewards(load(rewards)),
  fabrication: fabrication ? load(fabrication).map((model) => ({
    scene: model.BaseResource,
    slots: model.Slots.map((slot) => ({
      id: slot.SlotID,
      label: { FUSELAGE: 'Fuselaje', WINGS: 'Alas', ENGINES: 'Motores', TAIL: 'Cola', SAIL: 'Vela', WING: 'Alas', THRUSTER: 'Propulsor', COCKPIT: 'Cabina', HULL: 'Casco', 'LEFT WING': 'Ala izquierda', 'RIGHT WING': 'Ala derecha' }[slot.Label] ?? slot.Label,
      items: slot.Items.map((item) => ({ id: item.ItemID, groups: item.DescriptorGroupIDs })),
    })),
  })) : baseline.fabrication,
  corvetteParts: corvette ? load(corvette).map((part) => ({ id: plainId(part.Id), name: part.Name, group: part.Group })) : baseline.corvetteParts,
});
fs.writeFileSync(output, `${JSON.stringify(catalog, null, 2)}\n`, { flag: 'wx' });
console.log(`${catalog.game} · ${catalog.rewards.length} recompensas · ${catalog.fabrication.length} modelos · ${catalog.corvetteParts.length} piezas`);
