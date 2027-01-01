const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { setTimeout: delay } = require('node:timers/promises');
const { app, BrowserWindow, dialog } = require('electron');
const { createDesktop } = require('../app/desktop/main.cjs');
const { gameFixture, zipFixture } = require('./fixtures.cjs');

async function smoke() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'auralis-nms-ui-'));
  app.setPath('userData', directory);
  app.disableHardwareAcceleration();
  const { game } = await gameFixture(directory);
  const zip = path.join(directory, 'Hangar.test.zip');
  const copy = path.join(directory, 'account-exported.json');
  const profile = path.join(directory, 'perfil');
  const original = path.join(profile, 'accountdata.hg');
  const verifyOriginal = '{"UnlockedTwitchRewards":["^TWITCH_001"],"UnlockedSeasonRewards":[]}';
  await fs.mkdir(profile);
  await fs.writeFile(original, verifyOriginal);
  await fs.writeFile(path.join(profile, 'mf_accountdata.hg'), 'metadatos de prueba');
  await fs.writeFile(path.join(directory, 'recent-saves.json'), JSON.stringify({ account: original }));
  await fs.writeFile(zip, zipFixture('Orbit/METADATA/TEST.MBIN', 'datos de prueba'));
  const sent = [];
  const focused = [];
  const padEvents = [];
  const win = await createDesktop({
    show: false, discoverLocal: false, ensureGameClosed: async () => {},
    liveControls: {
      probe: async (root) => ({ ready: root === game, message: root === game ? 'Juego de prueba abierto' : 'Sin juego' }),
      probePad: async (root) => root === game,
      focus: async (root) => { focused.push(root); },
      send: async (root, key) => { sent.push({ root, key }); },
      pressPad: async (root, key, { focus = true } = {}) => {
        padEvents.push({ root, key, focus });
        return `Mando de prueba ${key}`;
      },
      connectPad: async () => {},
      stopPad: () => {},
    },
  });
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: copy });
  dialog.showMessageBox = async () => ({ response: 1 });
  dialog.showOpenDialog = async (_win, options) => ({ canceled: false, filePaths: [options.properties.includes('openDirectory') ? game : options.filters[0].extensions.includes('hg') ? original : zip] });
  const evaluate = (code) => win.webContents.executeJavaScript(code);
  const failures = [];
  win.webContents.on('console-message', (_event, details) => {
    if (details.level === 'error') failures.push(details.message);
  });

  async function until(expression, evaluatePage = evaluate) {
    for (let attempts = 0; attempts < 70; attempts++) {
      if (await evaluatePage(expression)) return;
      await delay(75);
    }
    const page = await evaluatePage('document.body.innerText');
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
    await has('Respaldo de 2 archivos');
    await click('main [data-action="open:file"][data-payload*=account]');
    await has('Se abrió accountdata.hg con un respaldo de 2 archivos.');
    await click('nav [data-nav="rewards"]');
    await has('La cuenta tiene metadatos asociados.');
    assert.equal(await evaluate('Boolean(document.querySelector("[data-action=\\"save:apply\\"]"))'), false);
    assert.equal((await fs.readdir(path.join(directory, 'backups'))).length, 2);
    assert.equal(await fs.readFile(original, 'utf8'), verifyOriginal);
    await click('nav [data-nav="home"]');
    await click('[data-action="open:demo"]');
    await has('hangar-demostración.json');
    await has('Correo de Cobre');
    await click('[data-action="hangar:next"]');
    await has('Vigía de Ámbar');
    await click('nav [data-nav="freighter"]');
    await has('Bonificaciones base');
    await evaluate(`{
      const form = document.querySelector('#freighter-form');
      form.elements.name.value = 'Carguero de prueba';
      form.elements['bonus.FREI_FLEET'].value = '52.5';
      form.requestSubmit();
    }`);
    await has('Carguero actualizado en el borrador.');
    assert.equal(await evaluate('document.querySelector("#freighter-form").elements["bonus.FREI_FLEET"].value'), '52.5');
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
    await has('Historial de expediciones');
    await evaluate(`{
      const form = document.querySelector('#frigate-form');
      form.elements.name.value = 'Fragata editada';
      form.elements.grade.value = 'A';
      form.elements.expeditions.value = '20';
      form.requestSubmit();
    }`);
    await has('Fragata editada');
    assert.equal(await evaluate('document.querySelector("#frigate-form").elements.grade.value'), 'A');
    assert.equal(await evaluate('document.querySelector("#frigate-form").elements.expeditions.value'), '20');

    await click('nav [data-nav="modules"]');
    await has('UP_JETX');
    await evaluate('document.querySelector("#module-form [name=seed]").value = "400"; document.querySelector("#module-form").requestSubmit()');
    await has('Semilla actualizada en el borrador.');
    await click('[data-action="seed:from-module"]');
    await has('Semilla guardada en el banco.');
    assert.equal(JSON.parse(await fs.readFile(path.join(directory, 'semillas.json'), 'utf8')).entries[0].key, 'UP_JETX#400');
    await click('[data-action="seed:from-slot"]');
    await has('3 nuevas y 0 actualizadas');
    await click('nav [data-nav="seeds"]');
    for (const [seed, value] of [[45, 210], [46, 195]]) {
      await click('[data-ui="seed-new"]');
      await evaluate(`{
        const form = document.querySelector('#seed-form');
        form.elements.family.value = 'UP_HYPX';
        form.elements.seed.value = '${seed}';
        form.elements.game.value = '7.16';
        form.elements.metric.value = 'Alcance de salto';
        form.elements['metric-value'].value = '${value}';
        form.elements['metric-unit'].value = 'al';
        form.requestSubmit();
      }`);
      await has(`UP_HYPX #${seed}`);
    }
    await evaluate(`{
      const form = document.querySelector('#compare-form');
      form.elements.family.value = 'UP_HYPX';
      form.elements.left.value = '45';
      form.elements.right.value = '46';
      form.elements.source.value = 'observed';
      form.requestSubmit();
    }`);
    await has('A obtiene el mejor resultado');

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

    await click('nav [data-nav="settings"]');
    await click('main [data-action="live:open"]');
    await until('!document.querySelector("main").hasAttribute("aria-busy")');
    const panel = BrowserWindow.getAllWindows().find((window) => window.webContents.getURL().endsWith('/live.html'));
    assert.ok(panel?.isAlwaysOnTop());
    assert.equal(panel.isFocusable(), true);
    const live = (code) => panel.webContents.executeJavaScript(code);
    panel.webContents.on('console-message', (_event, details) => {
      if (details.level === 'error') failures.push(details.message);
    });
    await until('document.querySelector("#game-status").dataset.state === "ready"', live);
    assert.equal(await live('Boolean(window.require || window.auralis)'), false);
    if (panel.getContentSize()[1] >= 520) assert.equal(await live('document.documentElement.scrollHeight <= window.innerHeight'), true);
    assert.ok((await live('window.auralisLive.call("game", { action: "Escape" })')).error);
    assert.deepEqual(sent, []);
    await live('document.querySelector("[data-game=inventory]").click()');
    await until('!document.querySelector("[data-game]").disabled', live);
    assert.deepEqual(focused, [game]);
    assert.deepEqual(sent, []);
    await live(`{
      const mode = document.querySelector('#input-mode');
      mode.value = 'automatic';
      mode.dispatchEvent(new Event('change'));
    }`);
    await until('!document.querySelector("[data-game]").disabled', live);
    await live(`{
      const select = document.querySelector('[data-binding="recharge"]');
      select.value = '0';
      select.dispatchEvent(new Event('change'));
    }`);
    await until('!document.querySelector("[data-game]").disabled', live);
    assert.deepEqual(JSON.parse(await fs.readFile(path.join(directory, 'live-controls.json'), 'utf8')), { recharge: '0', ship: '', freighter: '', input: 'automatic' });
    for (const action of ['recharge', 'inventory', 'ship', 'freighter']) {
      await live(`document.querySelector('[data-game="${action}"]').click()`);
      await until('!document.querySelector("[data-game]").disabled', live);
    }
    assert.deepEqual(sent, [{ root: game, key: '0' }, { root: game, key: 'TAB' }, { root: game, key: 'X' }, { root: game, key: 'X' }]);
    await live(`{
      const mode = document.querySelector('#input-mode');
      mode.value = 'gamepad';
      mode.dispatchEvent(new Event('change'));
    }`);
    await until('!document.querySelector("[data-pad=rb]").disabled', live);
    assert.equal(panel.isFocusable(), false);
    if (panel.getContentSize()[1] >= 609) assert.equal(await live('document.documentElement.scrollHeight <= window.innerHeight'), true);
    await live('document.querySelector("[data-game=inventory]").click()');
    await until('!document.querySelector("[data-pad=rb]").disabled', live);
    await live('document.querySelector("[data-pad=rb]").click()');
    await until('!document.querySelector("[data-pad=rb]").disabled', live);
    await live('document.querySelector("[data-pad-mode=right-stick]").click()');
    assert.equal(await live('document.querySelector("[data-pad-mode=right-stick]").getAttribute("aria-pressed")'), 'true');
    await live('document.querySelector("[data-pad=down]").click()');
    await until('!document.querySelector("[data-pad=rb]").disabled', live);
    await live('document.querySelector("[data-pad-mode=fine]").click()');
    panel.webContents.send('auralis:live-hotkey', 'up');
    await until('document.querySelector("#game-status").textContent === "Mando de prueba fine-up"', live);
    await live('document.querySelector("[data-pad=a-hold]").click()');
    await until('document.querySelector("#game-status").textContent === "Mando de prueba a-hold"', live);
    panel.webContents.send('auralis:live-hotkey', 'a');
    await until('document.querySelector("#game-status").textContent === "Mando de prueba a"', live);
    panel.webContents.send('auralis:live-hotkey', 'a-hold');
    await until('document.querySelector("#game-status").textContent === "Mando de prueba a-hold"', live);
    assert.deepEqual(padEvents, [
      { root: game, key: 'view', focus: true }, { root: game, key: 'rb', focus: true },
      { root: game, key: 'right-stick-down', focus: true }, { root: game, key: 'fine-up', focus: false },
      { root: game, key: 'a-hold', focus: true }, { root: game, key: 'a', focus: false },
      { root: game, key: 'a-hold', focus: false },
    ]);
    await live('document.querySelector("[data-editor=modules]").click()');
    await has('UP_JETX');
    await click('nav [data-nav="settlements"]');
    await has('Puerto de Ámbar');
    assert.equal(await evaluate('document.body.innerText.includes("Estación visitante")'), false);
    await evaluate('document.querySelector("#settlement-form [name=production]").value = "400000"; document.querySelector("#settlement-form").requestSubmit()');
    await has('Asentamiento actualizado en el borrador.');
    await click('nav [data-nav="ships"]');
    await click('#rare-ship-form button[value=add]');
    await has('Diseño añadido en la plaza 4 del hangar.');
    await click('nav [data-nav="technology"]');
    await has('Ranuras supercargadas');
    assert.equal(await evaluate('document.querySelector(".charge-cell.original").disabled'), true);
    await click('.charge-cell.available');
    await has('Ranura actualizada en el borrador.');
    await click('[data-action="technology:unlock"][data-payload*="SHIPSCAN_ECON"]');
    await has('1 plano añadido al borrador.');
    const editedSave = path.join(directory, 'copia-de-hangar.json');
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: editedSave });
    await click('main [data-action="save:copy"]');
    await has('Copia creada en copia-de-hangar.json.');
    const player = JSON.parse(await fs.readFile(editedSave, 'utf8')).BaseContext.PlayerStateData;
    assert.equal(player.SettlementStatesV2[0].Stats[2], 400000);
    assert.equal(player.ShipOwnership[3].Name, 'Golden Vector');
    assert.ok(player.KnownTech.includes('^SHIPSCAN_ECON'));
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [editedSave] });
    await click('main [data-action="open:file"]');
    await has('Se abrió copia-de-hangar.json');
    assert.equal(await evaluate('document.querySelector(".charge-cell.original").disabled'), true);
    await click('.charge-cell.added');
    await has('Ranura actualizada en el borrador.');
    assert.equal(await evaluate('Boolean(document.querySelector(".charge-cell.added"))'), false);
    assert.deepEqual(failures, []);
    console.log('Flujos de escritorio verificados: recompensas, naves, corbetas, fragatas, respaldos, semillas, mods y panel en vivo.');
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
