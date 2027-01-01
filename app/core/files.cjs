const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const { MAX_DOCUMENT_BYTES } = require('./save-data.cjs');

async function readBounded(file, limit = MAX_DOCUMENT_BYTES) {
  const handle = await fs.open(file, 'r');
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.size > limit) {
      throw new Error('El archivo supera el tamaño admitido o no es un archivo regular.');
    }
    const bytes = Buffer.alloc(info.size);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await handle.read(bytes, { offset, length: bytes.length - offset });
      if (!bytesRead) break;
      offset += bytesRead;
    }
    const current = await handle.stat();
    if (offset !== info.size || current.size !== info.size || current.mtimeMs !== info.mtimeMs) {
      throw new Error('El archivo cambió mientras se leía. Vuelve a abrirlo.');
    }
    return bytes;
  } finally {
    await handle.close();
  }
}

async function writeFileAtomically(file, data, { exclusive = false } = {}) {
  const temp = path.join(path.dirname(file), `.auralis-${randomUUID()}.tmp`);
  const handle = await fs.open(temp, 'wx');
  try {
    try {
      await handle.writeFile(data);
      await handle.sync();
    } finally {
      await handle.close();
    }
    if (exclusive) {
      await fs.link(temp, file);
    } else {
      await fs.rename(temp, file);
    }
  } finally {
    await fs.unlink(temp).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}

async function publishCopy(file, data) {
  try {
    await writeFileAtomically(file, data, { exclusive: true });
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error('Ya existe un archivo con ese nombre. Elige otro para la copia.');
    if (['EPERM', 'ENOTSUP', 'EXDEV', 'EOPNOTSUPP'].includes(error.code)) {
      // Some removable drives do not support hard links. Reserve a new name before writing.
      const handle = await fs.open(file, 'wx');
      try {
        await handle.writeFile(data);
        await handle.sync();
      } catch (writeError) {
        await handle.close();
        await fs.unlink(file);
        throw writeError;
      }
      await handle.close();
      return;
    }
    throw error;
  }
}

async function inspect(target) {
  try {
    return await fs.lstat(target);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

module.exports = { MAX_DOCUMENT_BYTES, readBounded, writeFileAtomically, publishCopy, inspect };
