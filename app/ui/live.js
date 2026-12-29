'use strict';

const status = document.querySelector('#game-status');
const shortcut = document.querySelector('#shortcut');
const refreshButton = document.querySelector('#refresh');
const connectButton = document.querySelector('#connect-pad');
const inputMode = document.querySelector('#input-mode');
const gameHint = document.querySelector('#game-hint');
const keyboardHint = document.querySelector('#keyboard-hint');
const padKeys = [...document.querySelectorAll('.pad-key')];
const padSurface = document.querySelector('#pad-surface');
const padDirection = document.querySelector('#pad-direction');
const padButtons = [...padSurface.querySelectorAll('button')];
const directions = new Set(['up', 'down', 'left', 'right']);
const gameButtons = [...document.querySelectorAll('[data-game]')];
const editorButtons = [...document.querySelectorAll('[data-editor]')];
const selects = [...document.querySelectorAll('[data-binding]')];
const api = window.auralisLive;
let bindings = {};
let ready = false;
let gamepad = false;
let pending = false;

function setStatus(message, state = '') {
  status.textContent = message;
  status.dataset.state = state;
}

function updateControls() {
  const usingPad = bindings.input === 'gamepad';
  const automatic = bindings.input === 'automatic';
  for (const button of gameButtons) button.disabled = pending || !ready || (usingPad && !gamepad);
  for (const button of padButtons) button.disabled = pending || !ready || !gamepad;
  for (const button of editorButtons) button.disabled = pending;
  for (const select of selects) {
    select.value = bindings[select.dataset.binding] ?? '';
    select.disabled = pending;
    select.hidden = usingPad;
  }
  refreshButton.disabled = pending;
  connectButton.hidden = !usingPad;
  connectButton.disabled = pending || !gamepad;
  inputMode.value = bindings.input ?? 'manual';
  inputMode.disabled = pending;
  inputMode.querySelector('[value=gamepad]').disabled = !gamepad;
  gameHint.textContent = usingPad ? (gamepad ? 'Elige la acción en el juego con los botones del mando.' : 'El mando virtual no está disponible en esta sesión.') : automatic ? 'Windows envía la tecla. La respuesta depende de la sesión del juego.' : 'El botón vuelve al juego. Pulsa allí la tecla indicada.';
  keyboardHint.hidden = usingPad;
  padSurface.hidden = !usingPad;
  for (const key of padKeys) key.hidden = !usingPad;
  document.querySelector('#inventory-key').textContent = usingPad ? 'Vista' : 'Tab';
  for (const button of gameButtons) {
    const detail = button.querySelector('small');
    const action = button.dataset.game;
    const key = action === 'inventory' ? 'Tab' : bindings[action] || 'X';
    detail.textContent = automatic || usingPad ? detail.dataset.description : `Pulsa ${key} en el juego · ${detail.dataset.description}`;
  }
}

async function run(command, data) {
  if (pending) return;
  pending = true;
  updateControls();
  try {
    const next = await api.call(command, data);
    if (next.error) throw new Error(next.error);
    if (next.bindings) bindings = next.bindings;
    if (next.game) {
      ready = next.game.ready;
      gamepad = next.gamepad;
      setStatus(next.game.message, ready ? 'ready' : '');
    }
    if (bindings.input === 'gamepad' && next.message) setStatus(next.message, 'ready');
    if (command === 'state') shortcut.hidden = !next.shortcut;
  } catch (error) {
    if (command === 'state') ready = false;
    setStatus(error.message || 'El panel dejó de responder.', 'error');
  } finally {
    pending = false;
    updateControls();
  }
}

for (const select of selects) {
  select.add(new Option('X', ''));
  for (let digit = 0; digit < 10; digit++) select.add(new Option(String(digit), String(digit)));
  select.addEventListener('change', () => void run('bindings', { ...bindings, [select.dataset.binding]: select.value }));
}
for (const button of gameButtons) button.addEventListener('click', () => void run('game', { action: button.dataset.game }));
for (const button of padButtons) {
  button.addEventListener('click', () => {
    const key = button.dataset.pad;
    const command = padDirection.value === 'stick' && directions.has(key) ? `stick-${key}` : key;
    void run('pad', { button: command });
  });
}
for (const button of editorButtons) button.addEventListener('click', () => void run('editor', { route: button.dataset.editor }));
refreshButton.addEventListener('click', () => void run('state'));
connectButton.addEventListener('click', () => void run('pad-connect'));
inputMode.addEventListener('change', () => void run('bindings', { ...bindings, input: inputMode.value }));
document.querySelector('#close').addEventListener('click', () => void run('close'));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && event.target.tagName !== 'SELECT') void run('close');
});
api.onShow(() => void run('state'));
