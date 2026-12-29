const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { COPYFILE_EXCL } = require('node:fs').constants;
const { inspect, readBounded } = require('./files.cjs');

const PROFILE_FILE = /^(?:mf_)?(?:accountdata|usersettings|save\d*)\.hg$/i;
const MAX_PROFILE_FILES = 128;
const MAX_PROFILE_SIZE = 2 * 1024 ** 3;

async function backupScope(file) {
  const primary = await fs.realpath(file);
  const folder = path.dirname(primary);
  if (!PROFILE_FILE.test(path.basename(primary))) return { primary, key: primary, files: [primary] };
  const entries = await fs.readdir(folder, { withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile() && PROFILE_FILE.test(entry.name)).map((entry) => path.join(folder, entry.name));
  if (!files.some((entry) => entry.toLowerCase() === primary.toLowerCase())) throw new Error('No se encontró el guardado dentro del perfil.');
  return { primary, key: folder, files: files.sort() };
}

function fingerprint(info) {
  return `${info.size}:${info.mtimeNs}:${info.ctimeNs}:${info.ino}`;
}

async function fingerprintFiles(files) {
  return Promise.all(files.map(async (file) => {
    const info = await fs.lstat(file, { bigint: true });
    if (!info.isFile() || info.isSymbolicLink()) throw new Error('El perfil cambió mientras se preparaba el respaldo.');
    return { signature: fingerprint(info), size: Number(info.size) };
  }));
}

async function backupScopeFiles(scope, destination, { reason = 'apertura', expectedHash } = {}) {
  if (!scope.files.length || scope.files.length > MAX_PROFILE_FILES) throw new Error('El perfil supera el número de archivos admitido para un respaldo.');
  const before = await fingerprintFiles(scope.files);
  if (before.reduce((total, entry) => total + entry.size, 0) > MAX_PROFILE_SIZE) throw new Error('El perfil supera el tamaño admitido para un respaldo automático.');
  await fs.mkdir(destination, { recursive: true });
  const root = await fs.realpath(destination);
  const stage = await fs.mkdtemp(path.join(root, '.pendiente-'));
  try {
    for (const file of scope.files) await fs.copyFile(file, path.join(stage, path.basename(file)), COPYFILE_EXCL);
    const after = await fingerprintFiles(scope.files);
    if (before.some((entry, index) => entry.signature !== after[index].signature)) {
      throw new Error('El juego cambió archivos durante el respaldo. Cierra el juego y vuelve a abrir el guardado.');
    }
    if (expectedHash) {
      const bytes = await readBounded(path.join(stage, path.basename(scope.primary)));
      if (createHash('sha256').update(bytes).digest('hex') !== expectedHash) throw new Error('El guardado cambió después de abrirlo. Vuelve a cargarlo.');
    }
    const created = new Date().toISOString();
    const files = scope.files.map((file, index) => ({ name: path.basename(file), size: before[index].size }));
    const name = `${created.replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`;
    const manifest = files.some((file) => file.name.toLowerCase() === 'respaldo.auralis.json') ? 'respaldo.auralis.meta.json' : 'respaldo.auralis.json';
    await fs.writeFile(path.join(stage, manifest), `${JSON.stringify({ schema: 1, created, reason, files }, null, 2)}\n`, { flag: 'wx' });
    await fs.rename(stage, path.join(root, name));
    return { name, created, count: files.length };
  } finally {
    if (path.dirname(path.resolve(stage)) === root && path.basename(stage).startsWith('.pendiente-') && (await inspect(stage))?.isDirectory()) {
      await fs.rm(stage, { recursive: true, force: true });
    }
  }
}

async function backupFile(file, destination, options) {
  return backupScopeFiles(await backupScope(file), destination, options);
}

async function backupFiles(files, destination, reason = 'inicio') {
  const completed = [];
  const errors = [];
  const visited = new Set();
  for (const file of files) {
    try {
      const scope = await backupScope(file);
      if (visited.has(scope.key)) continue;
      const copy = await backupScopeFiles(scope, destination, { reason });
      visited.add(scope.key);
      completed.push(copy);
    } catch (error) {
      if (error.code !== 'ENOENT') errors.push(error.message);
    }
  }
  return { completed, errors };
}

module.exports = { backupFile, backupFiles };
