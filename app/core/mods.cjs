const fs = require('node:fs/promises');
const { createWriteStream } = require('node:fs');
const { pipeline } = require('node:stream/promises');
const { Transform } = require('node:stream');
const { randomUUID } = require('node:crypto');
const { crc32 } = require('node:zlib');
const path = require('node:path');
const yauzl = require('yauzl');
const { SaxesParser } = require('saxes');
const { inspect, readBounded, writeFileAtomically } = require('./files.cjs');

const MAX_FILES = 12000;
const MAX_BYTES = 2 * 1024 ** 3;
const ROOTS = new Set(['AUDIO', 'LANGUAGE', 'METADATA', 'MODELS', 'MUSIC', 'SHADERS', 'TEXTURES', 'UI']);
const BINARY = /\.(?:exe|dll|sys|msi|com|bat|cmd|scr|ps1|vbs|js|jse|vbe|lnk|url|cpl|hta|reg|apk)$/i;
const MOD_ASSET = /\.(?:mbin|mxml|exml|dds|png|jpg|tga|ttf|otf|wem|bnk|wav|ogg|shader|hlsl|glsl|pc)$/i;

function safeSegment(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 130 && value !== '.' && value !== '..' &&
    !/[\\/<>:"|?*\x00-\x1f\x7f]/.test(value) && !/[. ]$/.test(value) && !/^\s/.test(value) &&
    !/^(?:CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|COM[1-9¹²³]|LPT[1-9¹²³])(?:\.|$)/i.test(value);
}

async function requireDirectory(directory, create = false) {
  if (create) {
    try {
      await fs.mkdir(directory);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  const info = await inspect(directory);
  if (info && (!info.isDirectory() || info.isSymbolicLink())) throw new Error('La ruta de mods contiene un enlace o un archivo donde se requiere una carpeta.');
  return info !== null;
}

async function validateGame(directory) {
  const root = await fs.realpath(directory);
  const binaries = path.join(root, 'Binaries');
  const gamedata = path.join(root, 'GAMEDATA');
  const executable = await inspect(path.join(binaries, 'NMS.exe'));
  if (!executable?.isFile() || !await requireDirectory(binaries) || !await requireDirectory(gamedata) || !await requireDirectory(path.join(gamedata, 'PCBANKS'))) {
    throw new Error('Elige la carpeta de instalación que contiene Binaries/NMS.exe y GAMEDATA/PCBANKS.');
  }
  return root;
}

async function paths(directory, create = false) {
  const root = await validateGame(directory);
  const gameData = path.join(root, 'GAMEDATA');
  const active = path.join(gameData, 'MODS');
  const store = path.join(gameData, '.auralis-nms');
  const inactive = path.join(store, 'inactivos');
  const removed = path.join(store, 'retirados');
  await requireDirectory(active, create);
  await requireDirectory(store, create);
  await requireDirectory(inactive, create);
  await requireDirectory(removed, create);
  return { root, active, store, inactive, removed };
}

async function names(directory) {
  if (!await requireDirectory(directory)) return [];
  return (await fs.readdir(directory, { withFileTypes: true }))
    .filter((entry) => safeSegment(entry.name) && entry.isDirectory() && !entry.isSymbolicLink())
    .map((entry) => entry.name);
}

async function gameSwitch(root) {
  const settings = path.join(root, 'Binaries', 'SETTINGS');
  if (!await requireDirectory(settings)) return null;
  const file = path.join(settings, 'GCMODSETTINGS.MXML');
  if (!(await inspect(file))?.isFile()) return null;
  const source = (await readBounded(file, 2 * 1024 * 1024)).toString('utf8');
  const parser = new SaxesParser();
  let toggle;
  parser.on('doctype', () => { throw new Error('La configuración de mods contiene un tipo de documento inesperado.'); });
  parser.on('opentag', (tag) => {
    if (tag.attributes.name !== 'DisableAllMods') return;
    if (toggle || !/^(true|false)$/i.test(tag.attributes.value)) throw new Error('La configuración global de mods tiene un valor inesperado.');
    const end = parser.position;
    const start = source.lastIndexOf('<', end - 1);
    const tagText = source.slice(start, end);
    const replacement = tagText.replace(/(\bvalue\s*=\s*["'])(?:true|false)(["'])/i, '$1false$2');
    toggle = { disabled: /^true$/i.test(tag.attributes.value), file, source, next: source.slice(0, start) + replacement + source.slice(end) };
  });
  parser.write(source).close();
  return toggle ?? null;
}

async function listMods(directory) {
  const locations = await paths(directory);
  const groups = await Promise.all([names(locations.active), names(locations.inactive), names(locations.removed), gameSwitch(locations.root).catch(() => null)]);
  const [active, inactive, removed, global] = groups;
  const mods = [
    ...active.map((name) => ({ name, state: 'active', key: name })),
    ...inactive.map((name) => ({ name, state: 'inactive', key: name })),
    ...removed.filter((name) => /^[a-f\d-]{36}$/.test(name)).flatMap((key) => [{ key, state: 'removed' }]),
  ];
  for (const mod of mods.filter((entry) => entry.state === 'removed')) {
    const items = await names(path.join(locations.removed, mod.key));
    if (items.length === 1) mod.name = items[0];
  }
  return { root: locations.root, mods: mods.filter((entry) => entry.name).sort((a, b) => a.name.localeCompare(b.name)), globalDisabled: global?.disabled ?? null };
}

async function enableGameMods(directory) {
  const locations = await paths(directory, true);
  const setting = await gameSwitch(locations.root);
  if (!setting) throw new Error('Inicia el juego una vez para que genere su configuración de mods.');
  if (!setting.disabled) return false;
  if (setting.next === setting.source) throw new Error('No se pudo identificar con precisión el interruptor de mods.');
  const backup = path.join(locations.store, `GCMODSETTINGS-${randomUUID()}.mxml`);
  await fs.writeFile(backup, setting.source, { flag: 'wx' });
  if ((await readBounded(setting.file, 2 * 1024 * 1024)).toString('utf8') !== setting.source) {
    throw new Error('La configuración de mods cambió. Vuelve a intentarlo con el juego cerrado.');
  }
  await writeFileAtomically(setting.file, setting.next);
  return true;
}

function splitPath(relative) {
  const segments = relative.replace(/\/$/, '').split('/');
  if (segments.length > 35 || segments.some((name) => !safeSegment(name))) throw new Error('El mod contiene una ruta que Windows no puede instalar de forma segura.');
  return segments;
}

function checkSize(count, size) {
  if (count > MAX_FILES || size > MAX_BYTES) throw new Error('El mod supera el límite de 12 000 archivos o 2 GB descomprimidos.');
}

async function readFolder(source) {
  const entries = [];
  let size = 0;
  async function scan(parts) {
    if (parts.length > 35) throw new Error('El mod tiene demasiados niveles de carpetas.');
    const dir = path.join(source, ...parts);
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      if (!safeSegment(entry.name) || entry.isSymbolicLink()) throw new Error('La carpeta del mod contiene un nombre inválido o un enlace.');
      const next = [...parts, entry.name];
      if (entry.isDirectory()) {
        await scan(next);
      } else if (entry.isFile()) {
        const file = path.join(dir, entry.name);
        size += (await fs.stat(file)).size;
        checkSize(entries.length + 1, size);
        entries.push({ segments: next, file });
      }
    }
  }
  await scan([]);
  return entries;
}

async function readZip(zip) {
  const entries = [];
  let size = 0;
  for await (const entry of zip.eachEntry()) {
    const segments = splitPath(entry.fileName);
    const fileType = (entry.externalFileAttributes >>> 16) & 0xf000;
    if (fileType && fileType !== 0x4000 && fileType !== 0x8000) throw new Error('El ZIP contiene un enlace o un archivo especial.');
    if (entry.fileName.endsWith('/')) continue;
    if (entry.isEncrypted()) throw new Error('Selecciona un ZIP de mod sin contraseña.');
    size += entry.uncompressedSize;
    checkSize(entries.length + 1, size);
    entries.push({ segments, entry });
  }
  return entries;
}

function packageLayout(entries, suggestedName) {
  const assets = [];
  const wrappers = new Map();
  for (const entry of entries) {
    if (entry.segments[0] === '__MACOSX') continue;
    const rootIndex = entry.segments.findIndex((part) => ROOTS.has(part.toUpperCase()));
    if (rootIndex < 0 || rootIndex >= entry.segments.length - 1) continue;
    const wrapper = entry.segments.slice(0, rootIndex);
    wrappers.set(wrapper.join('/').toLowerCase(), wrapper);
    assets.push({ ...entry, relative: [entry.segments[rootIndex].toUpperCase(), ...entry.segments.slice(rootIndex + 1)] });
  }
  if (!assets.some((entry) => MOD_ASSET.test(entry.relative.at(-1)))) {
    throw new Error(entries.some((entry) => /\.pak$/i.test(entry.segments.at(-1))) ? 'Este paquete usa el formato PAK anterior a Worlds Part II. Elige una versión del mod con carpetas de datos.' : 'No se encontraron recursos de No Man’s Sky en esta carpeta o ZIP.');
  }
  if (wrappers.size !== 1) throw new Error('El paquete contiene varias carpetas de mods. Instala cada carpeta por separado.');
  const wrapper = wrappers.values().next().value;
  const name = wrapper.at(-1) ?? suggestedName;
  if (!safeSegment(name) || /^\./.test(name)) throw new Error('Usa un nombre de carpeta válido para el mod.');
  const seen = new Map();
  for (const entry of assets) {
    if (BINARY.test(entry.relative.at(-1))) throw new Error('El gestor de mods admite recursos del juego y excluye ejecutables.');
    for (let i = 1; i <= entry.relative.length; i++) {
      const location = entry.relative.slice(0, i).join('/');
      const key = location.toLowerCase();
      const full = i === entry.relative.length;
      const prior = seen.get(key);
      if (prior && (prior.location !== location || full || prior.full)) throw new Error('El mod contiene rutas que se pisan en Windows.');
      seen.set(key, { location, full });
    }
  }
  return { name, assets };
}

async function freeName(directory, name) {
  const entries = await fs.readdir(directory);
  if (entries.some((entry) => entry.toLowerCase() === name.toLowerCase())) throw new Error(`Ya hay un mod llamado ${name} en esa ubicación.`);
  return path.join(directory, name);
}

async function extract(zip, entry, target) {
  const source = await zip.openReadStreamPromise(entry);
  let checksum = 0;
  const verify = new Transform({
    transform(chunk, _encoding, done) {
      checksum = crc32(chunk, checksum);
      done(null, chunk);
    },
  });
  await pipeline(source, verify, createWriteStream(target, { flags: 'wx' }));
  if (checksum !== entry.crc32) throw new Error('Un archivo del ZIP está dañado.');
}

async function installMod(directory, source) {
  const locations = await paths(directory, true);
  const info = await inspect(source);
  if (info?.isSymbolicLink() || (!info?.isDirectory() && (!info?.isFile() || !/\.zip$/i.test(source)))) {
    throw new Error('Elige un archivo ZIP o una carpeta con los datos del mod.');
  }
  if (info.isDirectory()) {
    const relative = path.relative(locations.root, await fs.realpath(source));
    if (!relative || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))) {
      throw new Error('Elige una carpeta de origen fuera de la instalación del juego.');
    }
  }
  const zip = info.isFile() ? await yauzl.openPromise(source, { autoClose: false, strictFileNames: true }) : null;
  const stage = await fs.mkdtemp(path.join(locations.store, 'staging-'));
  try {
    const entries = zip ? await readZip(zip) : await readFolder(source);
    const { name, assets } = packageLayout(entries, path.basename(source, zip ? path.extname(source) : ''));
    await freeName(locations.active, name);
    await freeName(locations.inactive, name);
    for (const asset of assets) {
      const file = path.join(stage, ...asset.relative);
      await fs.mkdir(path.dirname(file), { recursive: true });
      if (zip) await extract(zip, asset.entry, file);
      else await fs.copyFile(asset.file, file, require('node:fs').constants.COPYFILE_EXCL);
    }
    await requireDirectory(locations.active);
    await fs.rename(stage, await freeName(locations.active, name));
    return name;
  } finally {
    zip?.close();
    if (path.dirname(path.resolve(stage)) === locations.store && path.basename(stage).startsWith('staging-') && await requireDirectory(stage)) {
      await fs.rm(stage, { recursive: true, force: true });
    }
  }
}

async function moveMod(directory, { key, state, action }) {
  const locations = await paths(directory, true);
  if (!safeSegment(key)) throw new Error('El mod seleccionado ya no está disponible.');
  if (state === 'removed' && action === 'restore') {
    if (!/^[a-f\d-]{36}$/.test(key)) throw new Error('Referencia de copia inválida.');
    const archive = path.join(locations.removed, key);
    const contents = await names(archive);
    if (contents.length !== 1) throw new Error('No se encontró la copia del mod.');
    const [name] = contents;
    await freeName(locations.active, name);
    await fs.rename(path.join(archive, name), await freeName(locations.inactive, name));
    await fs.rmdir(archive).catch(() => {});
    return name;
  }
  if (state !== 'active' && state !== 'inactive') throw new Error('Estado de mod inválido.');
  const source = path.join(locations[state], key);
  if (!await requireDirectory(source)) throw new Error('El mod seleccionado ya no está disponible.');
  if (state === 'active' && action === 'disable') {
    await fs.rename(source, await freeName(locations.inactive, key));
  } else if (state === 'inactive' && action === 'enable') {
    await fs.rename(source, await freeName(locations.active, key));
  } else if (action === 'uninstall') {
    const archive = path.join(locations.removed, randomUUID());
    await fs.mkdir(archive);
    try {
      await fs.rename(source, path.join(archive, key));
    } catch (error) {
      await fs.rmdir(archive).catch(() => {});
      throw error;
    }
  } else {
    throw new Error('La operación no corresponde al estado del mod.');
  }
  return key;
}

module.exports = { validateGame, listMods, installMod, moveMod, enableGameMods };
