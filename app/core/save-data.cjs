const { parse, stringify, isLosslessNumber } = require('lossless-json');
const aliases = require('../catalog/fields.json');

const CHUNK_MAGIC = 0xfeeda1e5;
const MAX_CHUNK = 0x80000;
const MAX_DOCUMENT_BYTES = 64 * 1024 * 1024;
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
  const result = new Uint8Array(expected);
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
    result.set(input.subarray(source, source + literals), target);
    source += literals;
    target += literals;
    if (source === input.length) break;
    if (source + 2 > input.length) throw new Error('Referencia LZ4 incompleta.');
    const offset = input[source] | (input[source + 1] << 8);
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
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let cursor = 0;
  let size = 0;
  const blocks = [];
  while (cursor < bytes.length) {
    if (cursor + 16 > bytes.length || header.getUint32(cursor, true) !== CHUNK_MAGIC || header.getUint32(cursor + 12, true) !== 0) {
      throw new Error('Cabecera HG no reconocida.');
    }
    const compressed = header.getUint32(cursor + 4, true);
    const expanded = header.getUint32(cursor + 8, true);
    cursor += 16;
    size += expanded;
    if (!compressed || !expanded || expanded > MAX_CHUNK || size > MAX_DOCUMENT_BYTES || cursor + compressed > bytes.length) {
      throw new Error('Tamaño de bloque HG fuera del formato admitido.');
    }
    blocks.push(decodeLz4(bytes.subarray(cursor, cursor + compressed), expanded));
    cursor += compressed;
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const block of blocks) {
    result.set(block, offset);
    offset += block.length;
  }
  return result;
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
  if (/(?:^|[\\/])mf_.*\.hg$/i.test(filename)) throw new Error('Abre el archivo de datos de la cuenta o de la partida.');
  if (bytes.byteLength > MAX_DOCUMENT_BYTES) throw new Error('El archivo supera los 64 MiB.');
  const compressed = bytes.byteLength >= 4 && new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, true) === CHUNK_MAGIC;
  const payload = compressed ? decompressHg(bytes) : bytes;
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


function serialiseDocument(document) {
  const compact = stringify(document.root);
  const json = compact.length >= 12 * 1024 * 1024 ? compact : stringify(document.root, null, 2);
  const output = new TextEncoder().encode(`${json}\n`);
  if (output.length > MAX_DOCUMENT_BYTES) throw new Error('La copia JSON superaría el tamaño admitido.');
  if (stringify(decodeDocument(output).root) !== compact) throw new Error('La copia no pasó la verificación JSON.');
  return output;
}


module.exports = { CHUNK_MAGIC, MAX_CHUNK, MAX_DOCUMENT_BYTES, decodeLz4, decompressHg, decodeDocument, serialiseDocument, read, write, list, text, integer, isRecord, fieldKey, playerContext, applyEdits };
