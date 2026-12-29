const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const { inspect } = require('../core/files.cjs');

const execute = promisify(execFile);
const MESSAGES = {
  10: 'No Man’s Sky está cerrado o aún está cargando.',
  11: 'Windows no pudo enfocar el juego. Haz clic en el juego y vuelve a abrir el panel.',
  12: 'Windows no entregó la tecla al juego.',
  13: 'Suelta las teclas modificadoras y vuelve a pulsar el botón del panel.',
  14: 'Hay más de una ventana de esa instalación abierta.',
};

function gameBindings(input = {}) {
  const value = (key) => typeof key === 'string' && /^[0-9]$/.test(key) ? key : '';
  return { recharge: value(input?.recharge), ship: value(input?.ship) };
}

function gameKey(action, bindings) {
  if (action === 'inventory') return 'TAB';
  if (action === 'recharge' || action === 'ship') return gameBindings(bindings)[action] || 'X';
  throw new Error('Acción del juego desconocida.');
}

function createGameControls({ resources, packaged }) {
  const helper = packaged ? path.join(resources, 'AuralisGameControls.exe') : path.join(__dirname, '../../.cache/game-controls/AuralisGameControls.exe');

  async function call(root, key) {
    if (process.platform !== 'win32') return { ok: false, ready: false, message: 'El panel en vivo está disponible en Windows.' };
    if (!root) return { ok: false, ready: false, message: 'Selecciona la instalación en la sección Mods.' };
    if (!(await inspect(helper))?.isFile()) return { ok: false, ready: false, message: 'Este paquete no contiene los controles de Windows.' };
    try {
      await execute(helper, [path.join(root, 'Binaries', 'NMS.exe'), key], { windowsHide: true, timeout: 6000 });
      return { ok: true, ready: true, message: key === 'probe' ? 'No Man’s Sky abierto' : `Tecla ${key === 'TAB' ? 'Tab' : key} enviada a No Man’s Sky.` };
    } catch (error) {
      return { ok: false, ready: [11, 12, 13].includes(error.code), message: MESSAGES[error.code] ?? 'No se pudo completar la operación con el juego.' };
    }
  }

  return {
    probe: (root) => call(root, 'probe'),
    send: (root, key) => call(root, key).then((result) => {
      if (!result.ok) throw new Error(result.message);
      return result.message;
    }),
  };
}

module.exports = { createGameControls, gameBindings, gameKey };
