const path = require('node:path');
const fs = require('node:fs/promises');
const { createHash, randomUUID } = require('node:crypto');
const { TextDecoder } = require('node:util');
const { parse, stringify, isLosslessNumber } = require('lossless-json');
const { inspect, readBounded, publishCopy, writeFileAtomically, MAX_DOCUMENT_BYTES } = require('./files.cjs');
const aliases = require('../catalog/fields.json');

const CHUNK_MAGIC = 0xfeeda1e5;
const MAX_CHUNK = 0x80000;
const decoder = new TextDecoder('utf-8', { fatal: true });

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && !isLosslessNumber(value);
}

function fieldKey(record, field) {
  if (!isRecord(record)) return undefined;
  const short = aliases[field];
  const readable = Object.hasOwn(record, field);
  if (short && Object.hasOwn(record, short)) {
    if (readable) throw new Error(`El campo ${field} aparece dos veces con nombres distintos.`);
    return short;
  }
  return readable ? field : undefined;
}

function read(record, field) {
  const key = fieldKey(record, field);
  return key === undefined ? undefined : record[key];
}

function write(record, field, value) {
  const key = fieldKey(record, field);
  if (!key) throw new Error(`El archivo carece del campo ${field}.`);
  if (stringify(record[key]) === stringify(value)) return false;
  record[key] = value;
  return true;
}

function list(record, field) {
  const value = read(record, field);
  return Array.isArray(value) ? value : [];
}

function text(value) {
  return typeof value === 'string' ? value : '';
}

function integer(value) {
  if (isLosslessNumber(value)) value = Number(value.value);
  if (typeof value === 'string' && /^(?:0x[0-9a-f]+|\d+)$/i.test(value)) value = Number(value);
  return Number.isSafeInteger(value) ? value : null;
}

function playerContext(document, id) {
  const context = document?.contexts?.find((entry) => entry.id === id);
  if (!context) throw new Error('Abre una partida para editar su hangar.');
  return context.player;
}

function applyEdits(document, edits) {
  for (const [record, field] of edits) {
    if (!fieldKey(record, field)) throw new Error(`Este formato no permite editar ${field}.`);
  }
  let changed = false;
  for (const [record, field, value] of edits) {
    if (write(record, field, value)) changed = true;
  }
  document.dirty ||= changed;
  return changed;
}

function decodeLz4(input, expected) {
  const result = Buffer.alloc(expected);
  let source = 0;
  let target = 0;

  function length(initial) {
    let count = initial;
    if (initial === 15) {
      let next;
      do {
        if (source === input.length) throw new Error('Longitud LZ4 incompleta.');
        next = input[source++];
        count += next;
      } while (next === 255);
    }
    return count;
  }

  while (source < input.length) {
    const token = input[source++];
    const literals = length(token >> 4);
    if (source + literals > input.length || target + literals > expected) throw new Error('Bloque LZ4 dañado.');
    input.copy(result, target, source, source + literals);
    source += literals;
    target += literals;
    if (source === input.length) break;
    if (source + 2 > input.length) throw new Error('Referencia LZ4 incompleta.');
    const offset = input.readUInt16LE(source);
    source += 2;
    const match = length(token & 15) + 4;
    if (!offset || offset > target || target + match > expected) throw new Error('Referencia LZ4 fuera del bloque.');
    for (let index = 0; index < match; index++) {
      result[target] = result[target - offset];
      target++;
    }
  }
  if (target !== expected) throw new Error('El bloque LZ4 tiene un tamaño inesperado.');
  return result;
}

function decompressHg(bytes) {
  let cursor = 0;
  let size = 0;
  const blocks = [];
  while (cursor < bytes.length) {
    if (cursor + 16 > bytes.length || bytes.readUInt32LE(cursor) !== CHUNK_MAGIC || bytes.readUInt32LE(cursor + 12) !== 0) {
      throw new Error('Cabecera HG no reconocida.');
    }
    const compressed = bytes.readUInt32LE(cursor + 4);
    const expanded = bytes.readUInt32LE(cursor + 8);
    cursor += 16;
    size += expanded;
    if (!compressed || !expanded || expanded > MAX_CHUNK || size > MAX_DOCUMENT_BYTES || cursor + compressed > bytes.length) {
      throw new Error('Tamaño de bloque HG fuera del formato admitido.');
    }
    blocks.push(decodeLz4(bytes.subarray(cursor, cursor + compressed), expanded));
    cursor += compressed;
  }
  return Buffer.concat(blocks, size);
}

function classify(root) {
  const settings = read(root, 'UserSettingsData') ?? root;
  if (fieldKey(settings, 'UnlockedTwitchRewards') || fieldKey(settings, 'UnlockedSeasonRewards')) {
    return { kind: 'account', settings };
  }
  const contexts = [];
  for (const [id, key, label] of [['base', 'BaseContext', 'Partida principal'], ['expedition', 'ExpeditionContext', 'Expedición activa']]) {
    const player = read(read(root, key), 'PlayerStateData');
    if (isRecord(player) && ['ShipOwnership', 'FleetFrigates', 'PersistentPlayerBases'].some((name) => fieldKey(player, name))) {
      contexts.push({ id, label, player });
    }
  }
  const legacy = read(root, 'PlayerStateData');
  if (!contexts.length && isRecord(legacy) && ['ShipOwnership', 'FleetFrigates', 'PersistentPlayerBases'].some((name) => fieldKey(legacy, name))) {
    contexts.push({ id: 'base', label: 'Partida principal', player: legacy });
  }
  if (contexts.length) return { kind: 'slot', contexts };
  throw new Error('No se encontró una partida ni una cuenta de No Man’s Sky en este archivo.');
}

function decodeDocument(bytes, filename = 'copia.json') {
  const compressed = bytes.length >= 4 && bytes.readUInt32LE(0) === CHUNK_MAGIC;
  const payload = compressed ? decompressHg(bytes) : bytes;
  if (!compressed && path.extname(filename).toLowerCase() === '.hg' && /^mf_/i.test(path.basename(filename))) {
    throw new Error('Abre el archivo de datos de la cuenta o de la partida.');
  }
  let root;
  try {
    const contents = decoder.decode(payload).replace(/\0+$/, '');
    root = parse(contents);
  } catch {
    throw new Error('El archivo no contiene JSON UTF-8 de No Man’s Sky ni bloques HG compatibles.');
  }
  if (!isRecord(root)) throw new Error('El documento de guardado debe contener un objeto.');
  return { root, ...classify(root), format: compressed ? 'HG · LZ4' : /\.hg$/i.test(filename) ? 'HG · JSON' : 'JSON' };
}

async function openDocument(file) {
  if (!/\.(hg|json)$/i.test(file)) throw new Error('Elige un archivo HG o JSON.');
  const bytes = await readBounded(file);
  const document = decodeDocument(bytes, file);
  const paired = document.format.startsWith('HG') && Boolean(await inspect(companionFor(file)));
  return { ...document, file, filename: path.basename(file), hash: checksum(bytes), paired, writable: await canWrite(file, document.format), dirty: false, savedAs: '' };
}

function checksum(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function companionFor(file) {
  return path.join(path.dirname(file), `mf_${path.basename(file)}`);
}

async function canWrite(file, format) {
  if (!(await inspect(file))?.isFile()) return false;
  if (format === 'JSON') return true;
  return /^HG · (JSON|LZ4)$/.test(format) && !await inspect(companionFor(file));
}

function encodeHg(payload) {
  const blocks = [];
  for (let offset = 0; offset < payload.length; offset += MAX_CHUNK) {
    const data = payload.subarray(offset, offset + MAX_CHUNK);
    const length = [Math.min(data.length, 15) << 4];
    if (data.length >= 15) {
      let rest = data.length - 15;
      while (rest >= 255) {
        length.push(255);
        rest -= 255;
      }
      length.push(rest);
    }
    const header = Buffer.alloc(16);
    header.writeUInt32LE(CHUNK_MAGIC, 0);
    header.writeUInt32LE(data.length + length.length, 4);
    header.writeUInt32LE(data.length, 8);
    blocks.push(header, Buffer.from(length), data);
  }
  return Buffer.concat(blocks);
}

function serialiseDocument(document) {
  const compact = stringify(document.root);
  const json = compact.length >= 12 * 1024 * 1024 ? compact : stringify(document.root, null, 2);
  const output = Buffer.from(`${json}\n`, 'utf8');
  if (output.length > MAX_DOCUMENT_BYTES) throw new Error('La copia JSON superaría el tamaño admitido.');
  if (stringify(decodeDocument(output).root) !== compact) throw new Error('La copia no pasó la verificación JSON.');
  return output;
}

async function exportDocument(document, target, { beforeWrite } = {}) {
  if (!/\.json$/i.test(target)) throw new Error('Utiliza la extensión .json para la copia.');
  if (await inspect(target)) throw new Error('Ya existe un archivo con ese nombre. Elige otro para la copia.');
  const result = serialiseDocument(document);
  if (beforeWrite) await beforeWrite(checksum(result));
  await publishCopy(target, result);
  document.pendingApply ||= document.dirty;
  document.dirty = false;
  document.savedAs = path.basename(target);
}

async function applyDocument(document, backups, { beforeWrite } = {}) {
  if (!document?.writable || !await canWrite(document.file, document.format)) throw new Error('Usa Guardar copia JSON para este formato.');
  if (!document.dirty && !document.pendingApply) return null;
  const original = await readBounded(document.file);
  if (checksum(original) !== document.hash) throw new Error('El archivo cambió en disco. Guarda una copia o vuelve a abrirlo.');
  let result = serialiseDocument(document);
  if (document.format !== 'JSON') {
    const data = document.format === 'HG · LZ4' ? decompressHg(original) : original;
    let ending = data.length;
    while (ending > 0 && data[ending - 1] === 0) ending--;
    const payload = Buffer.concat([Buffer.from(stringify(document.root)), data.subarray(ending)]);
    result = document.format === 'HG · LZ4' ? encodeHg(payload) : payload;
    if (payload.length > MAX_DOCUMENT_BYTES || result.length > MAX_DOCUMENT_BYTES || stringify(decodeDocument(result, document.file).root) !== stringify(document.root)) {
      throw new Error('La copia HG no pasó la verificación.');
    }
  }
  const nextHash = checksum(result);
  if (beforeWrite) await beforeWrite(nextHash);
  await fs.mkdir(backups, { recursive: true });
  const date = new Date().toISOString().replace(/[:.]/g, '-');
  const backup = path.join(backups, `${date}-${randomUUID().slice(0, 8)}-${document.filename}`);
  await publishCopy(backup, original);
  if (!await canWrite(document.file, document.format) || checksum(await readBounded(document.file)) !== document.hash) {
    throw new Error('El origen cambió después de crear el respaldo.');
  }
  await writeFileAtomically(document.file, result);
  document.hash = nextHash;
  document.dirty = false;
  document.pendingApply = false;
  document.savedAs = document.filename;
  return path.basename(backup);
}

module.exports = { CHUNK_MAGIC, decodeLz4, decodeDocument, openDocument, exportDocument, applyDocument, read, write, list, text, integer, isRecord, fieldKey, playerContext, applyEdits };
