const { execFile, spawn } = require('node:child_process');
const { promisify } = require('node:util');
const { createInterface } = require('node:readline');
const { setTimeout: delay } = require('node:timers/promises');
const path = require('node:path');
const { inspect } = require('../core/files.cjs');

const execute = promisify(execFile);
const MESSAGES = {
  10: 'No Man’s Sky está cerrado o aún está cargando.',
  11: 'Windows no pudo enfocar el juego. Haz clic en el juego y vuelve a abrir el panel.',
  12: 'Windows no entregó la tecla al juego.',
  13: 'Suelta las teclas modificadoras y vuelve a pulsar el botón del panel.',
  14: 'Hay más de una ventana de esa instalación abierta.',
  15: 'No se pudo conectar con ViGEmBus. Puedes volver a los controles del juego con el teclado.',
};
const PAD_BUTTONS = new Set([
  'view', 'a', 'a-hold', 'b', 'x', 'y', 'lb', 'rb',
  'up', 'down', 'left', 'right',
  'stick-up', 'stick-down', 'stick-left', 'stick-right',
  'walk-up', 'walk-down', 'walk-left', 'walk-right',
  'fine-up', 'fine-down', 'fine-left', 'fine-right',
  'right-stick-up', 'right-stick-down', 'right-stick-left', 'right-stick-right',
]);

function gameBindings(input = {}) {
  const value = (key) => typeof key === 'string' && /^[0-9]$/.test(key) ? key : '';
  const method = ['automatic', 'gamepad'].includes(input?.input) ? input.input : 'manual';
  return { recharge: value(input?.recharge), ship: value(input?.ship), freighter: value(input?.freighter), input: method };
}

function gameKey(action, bindings) {
  if (action === 'inventory') return 'TAB';
  if (['recharge', 'ship', 'freighter'].includes(action)) return gameBindings(bindings)[action] || 'X';
  throw new Error('Acción del juego desconocida.');
}

function createGameControls({ resources, packaged }) {
  const helper = packaged ? path.join(resources, 'AuralisGameControls.exe') : path.join(__dirname, '../../.cache/game-controls/AuralisGameControls.exe');
  let controller;
  let idle;

  async function call(root, key) {
    if (process.platform !== 'win32') return { ok: false, ready: false, message: 'El panel en vivo está disponible en Windows.' };
    if (!root) return { ok: false, ready: false, message: 'Selecciona la instalación en la sección Mods.' };
    if (!(await inspect(helper))?.isFile()) return { ok: false, ready: false, message: 'Este paquete no contiene los controles de Windows.' };
    try {
      await execute(helper, [path.join(root, 'Binaries', 'NMS.exe'), key], { windowsHide: true, timeout: 7000 });
      const messages = { probe: 'No Man’s Sky abierto', focus: 'No Man’s Sky tiene el foco.' };
      return { ok: true, ready: true, message: messages[key] ?? `Windows envió la tecla ${key === 'TAB' ? 'Tab' : key}.` };
    } catch (error) {
      return { ok: false, ready: [11, 12, 13].includes(error.code), message: MESSAGES[error.code] ?? 'No se pudo completar la operación con el juego.' };
    }
  }

  async function perform(root, key) {
    const result = await call(root, key);
    if (!result.ok) throw new Error(result.message);
    return result.message;
  }

  function stopPad() {
    clearTimeout(idle);
    const previous = controller;
    controller = null;
    previous?.child.stdin.end();
  }

  async function readPadStatus(session) {
    let timer;
    try {
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('El mando virtual dejó de responder.')), 5000);
      });
      const line = await Promise.race([session.lines.next(), timeout]);
      const code = line.done ? session.child.exitCode || 15 : Number(line.value);
      if (code !== 0) throw new Error(MESSAGES[code] ?? 'El mando virtual rechazó el comando.');
    } finally {
      clearTimeout(timer);
    }
  }

  async function connectPad(root) {
    if (!root) throw new Error('Selecciona la instalación en la sección Mods.');
    if (controller?.root !== root || controller.child.exitCode != null) {
      stopPad();
      const child = spawn(helper, [path.join(root, 'Binaries', 'NMS.exe'), 'pad-session'], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
      const reader = createInterface({ input: child.stdout, crlfDelay: Infinity });
      child.on('error', () => reader.close());
      child.stdin.on('error', () => reader.close());
      const session = { root, child, lines: reader[Symbol.asyncIterator](), readyAt: 0 };
      controller = session;
      try {
        await readPadStatus(session);
        session.readyAt = performance.now() + 1000;
      } catch (error) {
        stopPad();
        throw error;
      }
    }
    clearTimeout(idle);
    idle = setTimeout(stopPad, 120000);
    return 'Mando conectado.';
  }

  async function pressPad(root, button, { focus = true } = {}) {
    if (!focus && !(await call(root, 'probe-foreground')).ok) return;
    await connectPad(root);
    const session = controller;
    if (!session) throw new Error('El mando virtual se desconectó.');
    const remaining = session.readyAt - performance.now();
    if (remaining > 0) await delay(remaining);
    if (focus) await perform(root, 'focus');
    if (controller !== session) throw new Error('El mando virtual se desconectó.');
    session.child.stdin.write(`pad-${button}\n`);
    try {
      await readPadStatus(session);
    } catch (error) {
      stopPad();
      throw error;
    }
    return 'Pulso del mando enviado.';
  }

  return {
    probe: (root) => call(root, 'probe'),
    probePad: async (root) => (await call(root, 'probe-pad')).ok,
    focus: (root) => perform(root, 'focus'),
    send: perform,
    pressPad,
    connectPad,
    stopPad,
  };
}

module.exports = { createGameControls, gameBindings, gameKey, PAD_BUTTONS };
