const fs = require('node:fs/promises');
const path = require('node:path');
const { inspect, writeFileAtomically } = require('./files.cjs');
const { moduleFamily, seedNumber } = require('./modules.cjs');
const { winner } = require('./seeds.cjs');
const index = require('../catalog/pi-index.json');

const MAX_TABLE_BYTES = 32 * 1024 ** 2;
const BASE = `https://raw.githubusercontent.com/zencq/Pi/${index.commit}/`;
const labels = {
  Ship_Hyperdrive_JumpDistance: 'Alcance de salto', Ship_Hyperdrive_JumpsPerCell: 'Eficiencia de combustible',
  Ship_Boost: 'Impulso', Ship_Speed: 'Velocidad', Ship_Shield: 'Escudo de nave', Ship_Maneuverability: 'Maniobrabilidad',
  Ship_Launcher_TakeOffCost: 'Consumo en despegue', Weapon_Damage: 'Daño', Weapon_Projectile_Damage: 'Daño de proyectil',
  Weapon_Laser_Damage: 'Daño del láser', Weapon_Laser_Mining_Speed: 'Velocidad de minería', Weapon_Laser_HeatTime: 'Tiempo del láser',
  Weapon_Scan_Radius: 'Radio de escaneo', Weapon_Scan_Flora: 'Recompensa por flora', Weapon_Scan_Fauna: 'Recompensa por fauna',
  Weapon_Scan_Minerals: 'Recompensa por minerales', Suit_Armour_Shield: 'Escudo del exotraje', Suit_Armour_Health: 'Salud',
  Suit_Jetpack_Tank: 'Capacidad del jetpack', Suit_Jetpack_Refill: 'Recarga del jetpack', Suit_Jetpack_Ignition: 'Impulso inicial',
};

function label(column) {
  return labels[column] ?? column.replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_', ' ');
}

async function localTable(directory, family) {
  if (!Object.hasOwn(index.files, family)) throw new Error('Pi no tiene una tabla para esta familia. Puedes comparar estadísticas observadas.');
  const target = path.join(directory, `${family}.parquet`);
  const cached = await inspect(target);
  if (cached?.isFile() && cached.size > 8 && cached.size <= MAX_TABLE_BYTES) return target;
  const url = new URL(index.files[family], BASE);
  const response = await fetch(url, { signal: AbortSignal.timeout(22000), redirect: 'error' }).catch(() => null);
  if (!response?.ok || Number(response.headers.get('content-length')) > MAX_TABLE_BYTES || !response.body) {
    throw new Error('No se pudo descargar la tabla de Pi. Comprueba la conexión y vuelve a intentarlo.');
  }
  const chunks = [];
  let received = 0;
  for await (const chunk of response.body) {
    received += chunk.length;
    if (received > MAX_TABLE_BYTES) throw new Error('La tabla de Pi supera el tamaño admitido.');
    chunks.push(chunk);
  }
  const data = Buffer.concat(chunks, received);
  if (data.subarray(0, 4).toString() !== 'PAR1' || data.subarray(-4).toString() !== 'PAR1') throw new Error('La descarga no contiene una tabla Parquet válida.');
  await fs.mkdir(directory, { recursive: true });
  await writeFileAtomically(target, data);
  return target;
}

async function comparePi(directory, familyId, a, b) {
  const family = moduleFamily(familyId);
  const leftSeed = seedNumber(a);
  const rightSeed = seedNumber(b);
  const filePath = await localTable(directory, family);
  const [{ asyncBufferFromFile, parquetMetadataAsync, parquetReadObjects }, { compressors }] = await Promise.all([import('hyparquet'), import('hyparquet-compressors')]);
  const file = await asyncBufferFromFile(filePath);
  const metadata = await parquetMetadataAsync(file);
  const columns = metadata.schema.slice(1).map((column) => column.name).filter((column) => !column.startsWith('Name ('));
  if (!columns.includes('Seed') || !columns.includes('PerfectionComparable')) throw new Error('La tabla de Pi no contiene las columnas esperadas.');

  async function row(seed) {
    const [value] = await parquetReadObjects({ file, metadata, columns, compressors, rowStart: seed, rowEnd: seed + 1 });
    if (!value || Number(value.Seed) !== seed) throw new Error('Esa semilla no aparece en la tabla de esta familia.');
    return value;
  }

  const [left, right] = await Promise.all([row(leftSeed), row(rightSeed)]);
  const finite = (value) => typeof value === 'number' && Number.isFinite(value) ? value : null;
  const score = (value) => {
    const fraction = finite(value.PerfectionComparable);
    return fraction === null ? null : fraction * 100;
  };
  const rows = columns.filter((column) => !['Seed', 'PerfectionSingle', 'PerfectionComparable'].includes(column)).flatMap((column) => {
    const aValue = finite(left[column]);
    const bValue = finite(right[column]);
    if (aValue === null && bValue === null) return [];
    return [{ label: label(column), left: aValue, right: bValue, winner: winner(aValue, bValue) }];
  });
  return { left: leftSeed, right: rightSeed, family, rows, score: { left: score(left), right: score(right), winner: winner(score(left), score(right)) }, source: index.source, game: index.game };
}

module.exports = { comparePi, piFamilies: Object.keys(index.files), piVersion: index.game };
