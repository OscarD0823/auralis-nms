const path = require('node:path');
const fs = require('node:fs/promises');
const { createHash, randomUUID } = require('node:crypto');
const { stringify } = require('lossless-json');
const { inspect, readBounded, publishCopy, writeFileAtomically } = require('./files.cjs');
const data = require('./save-data.cjs');
const { CHUNK_MAGIC, MAX_CHUNK, MAX_DOCUMENT_BYTES, decodeDocument, decompressHg, serialiseDocument } = data;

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


module.exports = { ...data, openDocument, exportDocument, applyDocument, decodeLz4: (input, expected) => Buffer.from(data.decodeLz4(input, expected)) };
