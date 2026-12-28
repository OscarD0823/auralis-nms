const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { inspect, readBounded } = require('./files.cjs');
const { validateGame } = require('./mods.cjs');

const execute = promisify(execFile);

async function profileFiles(folder, profile = 'Carpeta seleccionada') {
  const files = [];
  const items = await fs.readdir(folder, { withFileTypes: true });
  for (const item of items) {
    if (!item.isFile() || !/^(?:accountdata|save\d*)\.hg$|\.json$/i.test(item.name)) continue;
    const file = path.join(folder, item.name);
    const stats = await fs.stat(file).catch(() => null);
    if (!stats?.isFile()) continue;
    const match = /^save(\d*)\.hg$/i.exec(item.name);
    const number = match ? Number(match[1] || 1) : 0;
    const label = /^accountdata\./i.test(item.name) ? 'Cuenta' : number ? `Ranura ${Math.ceil(number / 2)} · ${number % 2 ? 'Autoguardado' : 'Punto de restauración'}` : 'Copia JSON';
    files.push({ name: item.name, file, profile, label, modified: stats.mtimeMs });
  }
  return files.sort((a, b) => b.modified - a.modified);
}

async function detectProfiles() {
  if (!process.env.APPDATA) return [];
  const root = path.join(process.env.APPDATA, 'HelloGames', 'NMS');
  if (!(await inspect(root))?.isDirectory()) return [];
  const directories = await fs.readdir(root, { withFileTypes: true });
  const groups = await Promise.all(directories.filter((item) => item.isDirectory()).slice(0, 50).map((item, index) => {
    const type = item.name.startsWith('st_') ? 'Steam' : 'PC';
    return profileFiles(path.join(root, item.name), `${type} · Perfil ${index + 1}`).catch(() => []);
  }));
  return groups.flat().sort((a, b) => b.modified - a.modified);
}

async function detectGame() {
  const registry = process.platform === 'win32' ? await execute('reg.exe', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'], { windowsHide: true, timeout: 4000 }).catch(() => null) : null;
  const steam = registry?.stdout.match(/^\s*SteamPath\s+REG_SZ\s+(.+)$/mi)?.[1].trim();
  const libraries = new Set([steam, process.env['ProgramFiles(x86)'] ? path.join(process.env['ProgramFiles(x86)'], 'Steam') : null].filter(Boolean));
  for (const directory of [...libraries]) {
    const vdf = await readBounded(path.join(directory, 'steamapps', 'libraryfolders.vdf'), 2 * 1024 * 1024).catch(() => null);
    for (const match of vdf?.toString('utf8').matchAll(/"path"\s+"([^"]+)"/gi) ?? []) {
      libraries.add(match[1].replace(/\\\\/g, '\\'));
    }
  }
  const gameFolders = [...libraries].map((library) => path.join(library, 'steamapps', 'common', 'No Man\'s Sky'));
  for (const folder of gameFolders) {
    const game = await validateGame(folder).catch(() => null);
    if (game) return game;
  }
  return null;
}

async function requireClosedGame() {
  if (process.platform !== 'win32') return;
  const { stdout } = await execute('tasklist.exe', ['/FI', 'IMAGENAME eq NMS.exe', '/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 5000 });
  if (/^"NMS\.exe",/mi.test(stdout)) throw new Error('Cierra No Man’s Sky antes de aplicar este cambio.');
}

module.exports = { profileFiles, detectProfiles, detectGame, requireClosedGame };
