const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { setTimeout: delay } = require('node:timers/promises');
const { app, dialog } = require('electron');
const { createDesktop } = require('../app/desktop/main.cjs');
const { gameFixture, zipFixture } = require('./fixtures.cjs');

async function smoke() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'auralis-nms-ui-'));
  app.setPath('userData', directory);
  app.disableHardwareAcceleration();
  const { game } = await gameFixture(directory);
  const zip = path.join(directory, 'Hangar.test.zip');
  const copy = path.join(directory, 'account-exported.json');
  await fs.writeFile(zip, zipFixture('Orbit/METADATA/TEST.MBIN', 'datos de prueba'));
  const win = await createDesktop({ show: false });
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: copy });
  dialog.showMessageBox = async () => ({ response: 1 });
  dialog.showOpenDialog = async (_win, options) => ({ canceled: false, filePaths: [options.properties.includes('openDirectory') ? game : zip] });
  const evaluate = (code) => win.webContents.executeJavaScript(code);
  const failures = [];
  win.webContents.on('console-message', (_event, details) => {
    if (details.level === 'error') failures.push(details.message);
  });

  async function until(expression) {
    for (let attempts = 0; attempts < 70; attempts++) {
      if (await evaluate(expression)) return;
      await delay(75);
    }
    const page = await evaluate('document.body.innerText');
    throw new Error(`La interfaz no llegó al estado esperado (${expression}).\n${page.slice(0, 1600)}`);
  }

  async function click(selector) {
    await until(`Boolean(document.querySelector(${JSON.stringify(selector)})) && !document.querySelector('main').hasAttribute('aria-busy')`);
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  }

  const has = (phrase) => until(`document.body.innerText.includes(${JSON.stringify(phrase)}) && !document.querySelector('main').hasAttribute('aria-busy')`);
  try {
    await has('Tu partida, tu flota y tus mods');
    assert.equal(await evaluate('document.querySelector("h1").textContent'), 'Hangar');
    assert.equal(await evaluate('Boolean(window.require)'), false);
    await click('[data-action="open:demo"]');
    await has('hangar-demostración.json');
    await click('nav [data-nav="rewards"]');
    await has('1 de 435 desbloqueadas');
    await click('[data-action="reward:unlock"].primary');
    await has('435 de 435 desbloqueadas');
    await click('main [data-action="save:copy"]');
    await has('Copia creada');
    assert.equal(JSON.parse(await fs.readFile(copy, 'utf8')).UserSettingsData.UnlockedTwitchRewards.length, 435);

    await click('nav [data-nav="ships"]');
    await has('Piezas de fabricación');
    await evaluate('document.querySelector("#ship-form [name=name]").value = "Caza editado"; document.querySelector("#ship-form").requestSubmit()');
    await has('Caza editado');
    await click('nav [data-nav="corvettes"]');
    await has('Bóveda Boreal');
    await evaluate('document.querySelector("#part-form [name=position]").value = "4"; document.querySelector("#part-form").requestSubmit()');
    await has('Pieza actualizada');
    await click('nav [data-nav="frigates"]');
    await has('Umbral Gris');
    await evaluate('document.querySelector("#frigate-form [name=name]").value = "Fragata editada"; document.querySelector("#frigate-form").requestSubmit()');
    await has('Fragata editada');

    await click('nav [data-nav="mods"]');
    await click('[data-action="mods:game"]');
    await click('[data-action="mods:install"].primary');
    await has('Orbit se instaló');
    await click('[data-action="mods:move"].danger');
    await has('La biblioteca está vacía');
    await click('[data-ui="mod-state"][aria-pressed="false"]');
    await has('Orbit');
    await click('[data-action="mods:move"]');
    await has('Aquí podrás recuperar los mods desinstalados');
    assert.deepEqual(failures, []);
    console.log('Flujos de escritorio verificados: recompensas, naves, corbetas, fragatas y mods.');
  } finally {
    win.destroy();
    if (path.dirname(path.resolve(directory)) === path.resolve(os.tmpdir()) && path.basename(directory).startsWith('auralis-nms-ui-')) {
      await fs.rm(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }).catch(() => {});
    }
  }
}

smoke().then(() => app.exit(0)).catch((error) => {
  console.error(error);
  app.exit(1);
});
