const fs = require('node:fs/promises');
const path = require('node:path');
const { build } = require('esbuild');

async function buildWeb() {
  const root = path.resolve(__dirname, '..');
  const outdir = path.resolve(root, process.argv[2] || 'dist/web');
  const ui = path.join(root, 'app/ui');
  await fs.mkdir(outdir, { recursive: true });
  await build({
    absWorkingDir: root,
    entryPoints: { browser: 'app/web/browser.cjs', renderer: 'app/ui/renderer.js', styles: 'app/ui/styles.css' },
    outdir, platform: 'browser', format: 'iife', target: ['chrome106', 'firefox110', 'safari16'],
    bundle: true, minify: true, legalComments: 'eof',
    loader: { '.png': 'file' }, assetNames: 'assets/[name]-[hash]',
  });
  const html = await fs.readFile(path.join(ui, 'index.html'), 'utf8');
  await Promise.all([
    fs.writeFile(path.join(outdir, 'index.html'), html
      .replace('<title>Auralis NMS</title>', '<meta name="description" content="Edita guardados de No Man’s Sky en el navegador. Auralis NMS de OscarD0823.">\n    <title>Auralis NMS | Editor web</title>')
      .replace('<script src="renderer.js" defer></script>', '<script src="browser.js" defer></script>\n    <script src="renderer.js" defer></script>')),
    fs.copyFile(path.join(root, 'NOTICE.md'), path.join(outdir, 'NOTICE.md')),
  ]);
  console.log(`Editor web preparado en ${outdir}`);
}

buildWeb().catch((error) => { console.error(error); process.exitCode = 1; });
