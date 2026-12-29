const path = require('node:path');
const { packager } = require('@electron/packager');
const { buildGameControls } = require('./game-controls.cjs');

async function build() {
  const folder = path.resolve(__dirname, '..');
  const controls = await buildGameControls(folder);
  const outputs = await packager({
    dir: folder, name: 'Auralis NMS', out: path.join(folder, 'dist'),
    platform: 'win32', arch: 'x64', asar: true, overwrite: true,
    extraResource: [...controls, path.join(folder, 'licenses')],
    icon: path.join(folder, 'app/ui/assets/auralis.ico'),
    ignore: /^\/(?:\.cache|\.git(?:attributes|ignore)?|dist|native|tests|scripts)(?:\/|$)/,
    win32metadata: { CompanyName: 'OscarD0823', FileDescription: 'Auralis NMS', ProductName: 'Auralis NMS', InternalName: 'Auralis NMS' },
    appCopyright: 'Copyright © 2026 OscarD0823',
  });
  outputs.forEach((output) => console.log(path.join(output, 'Auralis NMS.exe')));
}

build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
