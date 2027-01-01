const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { createServer } = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { app, BrowserWindow } = require('electron');
const { read, list, decodeDocument } = require('../app/core/save.cjs');
const { hgBlock } = require('./fixtures.cjs');

async function smoke() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'auralis-web-test-'));
  app.setPath('userData', directory);
  app.disableHardwareAcceleration();
  const root = path.resolve(__dirname, '../dist/web');
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
  const requests = [];
  const server = createServer(async (request, response) => {
    requests.push(request.method);
    try {
      const name = request.url === '/' ? 'index.html' : request.url.slice(1);
      if (request.method !== 'GET' || !/^(?:assets\/)?[\w.-]+$/.test(name)) { response.writeHead(404).end(); return; }
      const type = mime[path.extname(name)];
      if (!type) { response.writeHead(404).end(); return; }
      response.writeHead(200, { 'Content-Type': type }).end(await fs.readFile(path.join(root, name)));
    } catch {
      response.end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  await app.whenReady();
  const win = new BrowserWindow({
    width: 390, height: 800, show: false, useContentSize: true,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  const page = (code) => win.webContents.executeJavaScript(code);
  async function until(expression) {
    for (let index = 0; index < 75; index++) {
      if (await page(`(${expression}) && !document.querySelector('main').hasAttribute('aria-busy')`)) return;
      await delay(70);
    }
    throw new Error(`No se cumplió la condición: ${expression}.\n${await page('document.body.innerText.slice(0, 900)')}`);
  }
  const click = (selector) => page(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const text = (phrase) => until(`document.body.innerText.includes(${JSON.stringify(phrase)})`);
  const drop = (bytes, name) => page(`{
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([Uint8Array.from(${JSON.stringify(Array.from(bytes))})], ${JSON.stringify(name)}));
    document.querySelector('main').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));
  }`);
  const getCopy = async (selector) => {
    const target = path.join(directory, `copia-${Date.now()}.json`);
    const saved = new Promise((resolve, reject) => {
      win.webContents.session.once('will-download', (_event, item) => {
        item.setSavePath(target);
        item.once('done', (_event, status) => status === 'completed' ? resolve() : reject(new Error(status)));
      });
    });
    await click(selector);
    await saved;
    return fs.readFile(target);
  };

  try {
    await win.loadURL(`http://127.0.0.1:${server.address().port}/`);
    await text('El archivo se procesa en tu equipo.');
    assert.equal(await page('Boolean(window.require)'), false);
    assert.equal(await page('document.documentElement.scrollWidth <= window.innerWidth'), true);
    assert.equal(await page('Boolean(document.querySelector("[data-action=\\"live:open\\"]"))'), false);
    const source = Buffer.from('{"Version":4735,"BaseContext":{"PlayerStateData":{"ShipOwnership":[],"KnownTech":["^JET1"],"Inventory_TechOnly":{"Width":2,"Height":1,"Slots":[],"ValidSlotIndices":[{"X":0,"Y":0},{"X":1,"Y":0}],"SpecialSlots":[{"Type":{"InventorySpecialSlotType":"TechBonus"},"Index":{"X":0,"Y":0}}]},"KeepExactly":18446744073709551615}}}');
    await drop(hgBlock(source), 'prueba.hg');
    await text('prueba.hg');
    await page(`{
      const menu = document.querySelector('#section-select');
      menu.value = 'technology';
      menu.dispatchEvent(new Event('change', { bubbles: true }));
    }`);
    await text('Ranuras supercargadas');
    assert.equal(await page('document.querySelector(".charge-cell.original").disabled'), true);
    await click('.charge-cell.available');
    await until('Boolean(document.querySelector(".charge-cell.added"))');
    const bytes = await getCopy('main [data-action="save:copy"]');
    assert.match(bytes.toString('utf8'), /18446744073709551615/);
    const draft = decodeDocument(bytes);
    assert.equal(list(read(draft.contexts[0].player, 'Inventory_TechOnly'), 'SpecialSlots').length, 2);
    await drop(bytes, 'copia-auralis.json');
    await text('copia-auralis.json');
    assert.equal(await page('document.querySelector(".charge-cell.original").disabled'), true);
    await click('.charge-cell.added');
    await until('Boolean(document.querySelector(".charge-cell.available"))');
    const after = decodeDocument(await getCopy('main [data-action="save:copy"]'));
    assert.equal(list(read(after.contexts[0].player, 'Inventory_TechOnly'), 'SpecialSlots').length, 1);

    await click('button.brand');
    await click('[data-action="open:demo"]');
    await text('Correo de Cobre');
    await click('main [data-nav="modules"]');
    await text('UP_JETX');
    await page(`{
      const search = document.querySelector('#module-search');
      search.value = '1470';
      search.dispatchEvent(new Event('input', { bubbles: true }));
    }`);
    assert.equal(await page('document.querySelectorAll("#module-list .picker-row").length'), 1);
    await click('#module-list .picker-row');
    await page(`{
      const form = document.querySelector('#module-form');
      form.elements.seed.value = '2000';
      form.requestSubmit();
    }`);
    await text('Semilla actualizada en el borrador.');
    const changed = await getCopy('main [data-action="save:copy"]');
    assert.match(changed.toString('utf8'), /UP_JETX#2000/);
    assert.ok(requests.length && requests.every((method) => method === 'GET'));
  } finally {
    win.destroy();
    server.close();
  }
}

smoke().then(() => app.exit(0)).catch((error) => { console.error(error); app.exit(1); });
