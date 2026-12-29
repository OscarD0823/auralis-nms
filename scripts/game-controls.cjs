const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execute = promisify(execFile);

async function buildGameControls(folder = path.resolve(__dirname, '..')) {
  if (process.platform !== 'win32') throw new Error('Compila los controles en un equipo Windows.');
  const windows = process.env.SystemRoot ?? 'C:\\Windows';
  const compiler = path.join(windows, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  const source = path.join(folder, 'native', 'GameControls.cs');
  const output = path.join(folder, '.cache', 'game-controls', 'AuralisGameControls.exe');
  const sourceInfo = await fs.stat(source);
  const current = await fs.stat(output).catch(() => null);
  if (current?.isFile() && current.mtimeMs >= sourceInfo.mtimeMs) return output;
  await fs.mkdir(path.dirname(output), { recursive: true });
  try {
    await execute(compiler, ['/nologo', '/target:exe', '/platform:x64', '/optimize+', `/out:${output}`, source], { windowsHide: true, timeout: 25000 });
  } catch (error) {
    throw new Error(`No se pudieron compilar los controles de Windows. ${error.stdout?.trim() || error.message}`);
  }
  return output;
}

if (require.main === module) {
  buildGameControls().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { buildGameControls };
