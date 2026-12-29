const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const yauzl = require('yauzl');
const { writeFileAtomically } = require('../app/core/files.cjs');

const execute = promisify(execFile);
const packageName = 'nefarius.vigem.client.1.21.256.nupkg';
const packageDigest = 'ff460031b33e0882cd1166fe2d072d0fe97578480c61ed85dccfa6c930fdb55e';
const libraryName = 'Nefarius.ViGEm.Client.dll';

async function gamepadLibrary(folder, outputDirectory) {
  const archiveFile = path.join(folder, '.cache', 'vigem', packageName);
  let archive = await fs.readFile(archiveFile).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (!archive) {
    const response = await fetch(`https://api.nuget.org/v3-flatcontainer/nefarius.vigem.client/1.21.256/${packageName}`, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`No se pudo obtener el cliente de ViGEm de NuGet (${response.status}).`);
    archive = Buffer.from(await response.arrayBuffer());
  }
  if (createHash('sha256').update(archive).digest('hex') !== packageDigest) throw new Error('El paquete de ViGEm no coincide con la versión fijada.');
  await fs.mkdir(path.dirname(archiveFile), { recursive: true });
  if (!await fs.stat(archiveFile).catch(() => null)) await writeFileAtomically(archiveFile, archive);
  const library = path.join(outputDirectory, libraryName);
  const zip = await yauzl.fromBufferPromise(archive);
  for await (const entry of zip.eachEntry()) {
    if (entry.fileName !== `lib/netstandard2.0/${libraryName}`) continue;
    const stream = await zip.openReadStreamPromise(entry);
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    const data = Buffer.concat(chunks);
    const installed = await fs.readFile(library).catch(() => null);
    if (!installed?.equals(data)) await writeFileAtomically(library, data);
    return library;
  }
  throw new Error('El paquete de ViGEm no contiene la biblioteca esperada.');
}

async function buildGameControls(folder = path.resolve(__dirname, '..')) {
  if (process.platform !== 'win32') throw new Error('Compila los controles en un equipo Windows.');
  const windows = process.env.SystemRoot ?? 'C:\\Windows';
  const compiler = path.join(windows, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  const sources = ['GameControls.cs', 'XboxControls.cs'].map((name) => path.join(folder, 'native', name));
  const output = path.join(folder, '.cache', 'game-controls', 'AuralisGameControls.exe');
  await fs.mkdir(path.dirname(output), { recursive: true });
  const gamepad = await gamepadLibrary(folder, path.dirname(output));
  const sourceTimes = await Promise.all([...sources, gamepad].map(async (file) => (await fs.stat(file)).mtimeMs));
  const current = await fs.stat(output).catch(() => null);
  if (current?.isFile() && current.mtimeMs >= Math.max(...sourceTimes)) return [output, gamepad];
  try {
    const standard = path.join(path.dirname(compiler), 'netstandard.dll');
    await execute(compiler, ['/nologo', '/target:exe', '/platform:x64', '/optimize+', `/out:${output}`, `/reference:${gamepad}`, `/reference:${standard}`, ...sources], { windowsHide: true, timeout: 25000 });
  } catch (error) {
    throw new Error(`No se pudieron compilar los controles de Windows. ${error.stdout?.trim() || error.message}`);
  }
  return [output, gamepad];
}

if (require.main === module) {
  buildGameControls().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { buildGameControls };
