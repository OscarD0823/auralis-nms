const fs = require('node:fs/promises');
const path = require('node:path');
const { crc32 } = require('node:zlib');
const { CHUNK_MAGIC } = require('../app/core/save.cjs');

async function gameFixture(root) {
  const game = path.join(root, 'game');
  const settings = path.join(game, 'Binaries', 'SETTINGS');
  await fs.mkdir(settings, { recursive: true });
  await fs.mkdir(path.join(game, 'GAMEDATA', 'PCBANKS'), { recursive: true });
  await fs.writeFile(path.join(game, 'Binaries', 'NMS.exe'), 'test fixture');
  return { game, settings };
}

function hgBlock(contents) {
  const bytes = Buffer.from(contents);
  const lengths = [Math.min(bytes.length, 15) << 4];
  if (bytes.length >= 15) {
    let remainder = bytes.length - 15;
    while (remainder >= 255) {
      lengths.push(255);
      remainder -= 255;
    }
    lengths.push(remainder);
  }
  const payload = Buffer.concat([Buffer.from(lengths), bytes]);
  const header = Buffer.alloc(16);
  header.writeUInt32LE(CHUNK_MAGIC);
  header.writeUInt32LE(payload.length, 4);
  header.writeUInt32LE(bytes.length, 8);
  return Buffer.concat([header, payload]);
}

function zipFixture(name, value) {
  const entryName = Buffer.from(name);
  const data = Buffer.from(value);
  const checksum = crc32(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50);
  local.writeUInt16LE(20, 4);
  local.writeUInt32LE(checksum, 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(entryName.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt32LE(checksum, 16);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(entryName.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + entryName.length, 12);
  end.writeUInt32LE(local.length + entryName.length + data.length, 16);
  return Buffer.concat([local, entryName, data, central, entryName, end]);
}

module.exports = { gameFixture, hgBlock, zipFixture };
