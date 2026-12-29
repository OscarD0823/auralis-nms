'use strict';

const status = document.querySelector('#game-status');
const shortcut = document.querySelector('#shortcut');
const refreshButton = document.querySelector('#refresh');
const gameButtons = [...document.querySelectorAll('[data-game]')];
const editorButtons = [...document.querySelectorAll('[data-editor]')];
const selects = [...document.querySelectorAll('[data-binding]')];
const api = window.auralisLive;
let bindings = {};
let ready = false;
let pending = false;

function setStatus(message, state = '') {
  status.textContent = message;
  status.dataset.state = state;
}

function updateControls() {
  for (const button of gameButtons) button.disabled = pending || !ready;
  for (const button of editorButtons) button.disabled = pending;
  for (const select of selects) {
    select.value = bindings[select.dataset.binding] ?? '';
    select.disabled = pending;
  }
  refreshButton.disabled = pending;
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
      setStatus(next.game.message, ready ? 'ready' : '');
    }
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
for (const button of editorButtons) button.addEventListener('click', () => void run('editor', { route: button.dataset.editor }));
refreshButton.addEventListener('click', () => void run('state'));
document.querySelector('#close').addEventListener('click', () => void run('close'));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && event.target.tagName !== 'SELECT') void run('close');
});
api.onShow(() => void run('state'));
