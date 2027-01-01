'use strict';

const workspace = document.querySelector('#workspace');
const toolbar = document.querySelector('#top-actions');
const navigation = document.querySelector('#navigation');
const sidebarBottom = document.querySelector('#sidebar-bottom');
const statusbar = document.querySelector('#status');
const notice = document.querySelector('#notice');
const web = window.auralis.web === true;
document.body.classList.toggle('web-edition', web);
const ui = {
  route: 'home', reward: 'twitch', expedition: '', rewardSearch: '', page: 0,
  ship: null, rareDesign: '', corvette: null, part: null, partSearch: '', frigate: null, modState: 'installed',
  settlement: null, inventory: '', techGroup: 'Nave', techSearch: '',
  moduleGroup: '', module: '', moduleSearch: '', seedEntry: '', seedFamily: '', compare: { family: '', left: '', right: '', source: web ? 'observed' : 'pi' },
};
const routes = {
  home: ['Hangar', 'home'], rewards: ['Recompensas', 'gift'], ships: ['Naves', 'ship'],
  corvettes: ['Corbetas', 'blocks'], freighter: ['Carguero', 'hangar'], frigates: ['Fragatas', 'fleet'], mods: ['Mods', 'package'], settings: ['Configuración', 'settings'],
  modules: ['Módulos', 'chip'], technology: ['Tecnologías', 'chip'], settlements: ['Asentamientos', 'home'], seeds: ['Banco de semillas', 'seed'],
};
const sections = [
  ['Editor', ['home', 'rewards', 'ships', 'corvettes', 'freighter', 'frigates', 'settlements', 'technology', 'modules']],
  ['Herramientas', web ? ['seeds', 'settings'] : ['seeds', 'mods', 'settings']],
];
const icons = {
  home: '<path d="m3 10 9-7 9 7v10H3z"/><path d="M8 20v-7h8v7"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9M12 8v13M12 8H8a2.5 2.5 0 1 1 2.5-2.5L12 8Zm0 0h4a2.5 2.5 0 1 0-2.5-2.5L12 8Z"/>',
  ship: '<path d="m12 2 4 10 5 5v3l-9-3-9 3v-3l5-5 4-10Z"/><path d="M12 8v4m-2 9 2-2 2 2"/>',
  blocks: '<path d="m12 2 9 5v10l-9 5-9-5V7l9-5Z"/><path d="m3 7 9 5 9-5m-9 5v10M7.5 4.5l9 5"/>',
  fleet: '<path d="m12 3 4 9-4-2-4 2 4-9Zm-7 8 4 9-4-2-4 2 4-9Zm14 0 4 9-4-2-4 2 4-9Z"/>',
  hangar: '<path d="M5 9 8 5h8l3 4v6l-3 4H8l-3-4zM2 10h3m14 0h3M2 14h3m14 0h3M10 8v8m4-8v8"/>',
  package: '<path d="M4 8 8 3h8l4 5v12H4V8Zm0 0h16m-10 4h4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1Z"/>',
  folder: '<path d="M3 7V5h7l2 2h8l1 3H7l-4 9h15l3-9M3 19V7"/>',
  file: '<path d="M5 3h9l5 5v13H5zM14 3v6h5M8 13h8m-8 4h6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  corner: '<path d="M6 18 18 6M7 6h11v11"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  save: '<path d="M6 4h10l4 4v12H4V4h2Z"/><path d="M8 4v6h8V4m-8 16v-6h8v6"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  refresh: '<path d="M20 8a8 8 0 1 0 0 8m0-12v4h-4"/>',
  live: '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M11 21h2m1-13-3 3h3l-3 3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  chip: '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 9h6v6H9zM8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3m14-8h3m-3 4h3m-3 4h3"/>',
  seed: '<path d="M6 17c-3-3-2-7 1-9 3-3 7-3 12-3 0 5 0 9-3 12-3 3-7 3-10 0Zm0 0-3 3M7 16l7-7"/>',
};
let state;
let pending = false;
let noticeTimer;

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const icon = (name, className = '') => `<svg class="icon ${className}" viewBox="0 0 24 24" aria-hidden="true">${icons[name] ?? ''}</svg>`;
const payload = (body = {}) => esc(JSON.stringify(body));
const plain = (id) => id?.replace(/^\^/, '') ?? '';
const fmtNumber = new Intl.NumberFormat('es').format;
const fmtStat = new Intl.NumberFormat('es', { maximumFractionDigits: 10 });
const fmtDate = new Intl.DateTimeFormat('es', { dateStyle: 'short', timeStyle: 'short' }).format;

function button(label, { action, nav, local, data = {}, glyph, css = '', disabled = false, title = '' } = {}) {
  const target = action ? `data-action="${action}"` : nav ? `data-nav="${nav}"` : local ? `data-ui="${local}"` : '';
  return `<button type="button" class="button ${css}" ${target} data-payload="${payload(data)}" ${disabled ? 'disabled' : ''} ${title ? `title="${esc(title)}"` : ''}>${glyph ? icon(glyph) : ''}${esc(label)}</button>`;
}

function showNotice(message, error = false) {
  if (!message) return;
  clearTimeout(noticeTimer);
  notice.classList.toggle('error', error);
  notice.setAttribute('role', error ? 'alert' : 'status');
  notice.textContent = message;
  notice.hidden = false;
  noticeTimer = setTimeout(() => { notice.hidden = true; }, error ? 8500 : 4400);
}

async function run(command, body = {}) {
  if (pending) return;
  pending = true;
  workspace.setAttribute('aria-busy', 'true');
  statusbar.querySelector('[data-live]')?.replaceChildren('Procesando…');
  try {
    const next = await window.auralis.call(command, body);
    if (next.error) {
      showNotice(next.error, true);
      return;
    }
    state = next.state;
    render();
    showNotice(next.message);
  } catch (error) {
    showNotice(error.message || 'El editor dejó de responder.', true);
  } finally {
    pending = false;
    workspace.removeAttribute('aria-busy');
    if (state) renderStatus();
  }
}

function pageHeading(title, subtitle, actions = '') {
  return `<div class="page-heading"><div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
}

function empty(glyph, title, caption, actions = '') {
  return `<div class="panel empty">${icon(glyph, 'large')}<h2>${esc(title)}</h2><p>${esc(caption)}</p>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
}

function saveButtons(kind) {
  const file = state[kind];
  if (!file) return '';
  if (web) return button('Descargar JSON', { action: 'save:copy', data: { kind }, glyph: 'download', css: 'primary' });
  return `${button('Guardar copia JSON', { action: 'save:copy', data: { kind }, glyph: 'download', css: file.writable ? '' : 'primary' })}${file.writable ? button('Aplicar al archivo', { action: 'save:apply', data: { kind }, glyph: 'save', css: 'primary', disabled: !file.dirty && !file.pendingApply }) : ''}`;
}

function fileStrip(kind) {
  const file = state[kind];
  if (!file) return '';
  const contexts = kind === 'slot' && state.contexts.length > 1 ? `<label class="form-label"><span hidden>Contexto de juego</span><select class="field compact" aria-label="Contexto de juego" id="save-context">${state.contexts.map((context) => option(context.id, context.label, state.context)).join('')}</select></label>` : '';
  return `<div class="panel account-strip"><div class="file-strip">${icon('file')}<strong class="ellipsis" title="${esc(file.filename)}">${esc(file.filename)}</strong><span class="format">${esc(file.demo ? 'Demostración' : file.format)}</span>${file.dirty ? '<span class="flag pending"><i class="dot"></i>Borrador</span>' : ''}</div><div class="actions">${contexts}${saveButtons(kind)}</div></div>`;
}

function option(value, label, selected) {
  return `<option value="${esc(value)}" ${String(value) === String(selected) ? 'selected' : ''}>${esc(label)}</option>`;
}

function field(label, name, value, { type = 'text', cls = '', readonly = false, extra = '' } = {}) {
  return `<label class="${cls}">${esc(label)}<input class="field ${name === 'seed' ? 'mono' : ''}" type="${type}" name="${esc(name)}" value="${esc(value)}" ${readonly ? 'readonly' : ''} ${extra}></label>`;
}

function search(id, label, value) {
  return `<label class="search">${icon('search')}<input id="${id}" type="search" aria-label="${esc(label)}" placeholder="${esc(label)}" value="${esc(value)}"></label>`;
}

function installedCount() {
  return state.mods?.mods.filter((mod) => mod.state === 'active').length ?? null;
}

function overview() {
  const expeditions = new Set(state.catalog.rewards.filter((entry) => entry.expedition).map((entry) => entry.expedition)).size;
  const twitch = state.catalog.rewards.filter((entry) => entry.kind === 'twitch').length;
  const demoLoaded = state.slot?.demo && state.account?.demo;
  const cards = [
    ['rewards', `${fmtNumber(twitch)} drops · ${fmtNumber(expeditions)} expediciones`],
    ['ships', state.slot ? `${state.ships.length} en la partida` : 'Semillas y piezas de fabricación'],
    ['modules', state.slot ? `${state.modules.length} mejoras procedimentales` : 'Semillas de tecnologías instaladas'],
    web ? ['technology', 'Planos y ranuras supercargadas'] : ['mods', state.mods ? `${installedCount()} instalados` : 'Instalar y desinstalar'],
  ];
  const files = [state.slot, state.account].filter(Boolean);
  const featured = state.featured;
  const origin = state.hangarProfile;
  const photo = featured?.photo ? `<img class="featured-photo" src="${esc(featured.photo)}" alt="${esc(featured.name)}">` : '';
  const artwork = featured && !photo ? `<div class="featured-art" aria-hidden="true">${icon(routes[featured.kind][1])}</div>` : '';
  const details = [featured?.family, featured?.details, featured?.archived ? 'Archivada' : featured?.active ? 'Nave activa' : ''];
  const source = origin ? `<p class="featured-source" title="${esc(origin.label)}">${esc(origin.profile)} · ${esc(origin.name)} · ${esc(fmtDate(origin.modified))}</p>` : '';
  const caption = featured ? `<div class="featured-caption"><p class="eyebrow">${esc(details.filter(Boolean).join(' · '))}</p><h2>${esc(featured.name)}</h2>${source}</div>` : `<p>${web ? 'Elige un guardado HG o JSON y edítalo aquí. El archivo se procesa en tu equipo.' : 'Tu partida, tu flota y tus mods en un mismo espacio.'}</p>`;
  const controls = featured ? `<div class="featured-tools">${origin ? button('Actualizar del juego', { action: 'hangar:refresh', glyph: 'refresh', css: 'quiet small' }) : ''}${web ? '' : button(featured.photo ? 'Cambiar foto' : 'Añadir foto', { action: 'hangar:photo', glyph: 'upload', css: 'quiet small' })}${state.featuredCount > 1 ? button('Ver otra', { action: 'hangar:next', glyph: 'arrow', css: 'quiet small' }) : ''}</div>` : '';
  const open = origin ? button('Abrir perfil del juego', { action: 'hangar:open-profile', glyph: 'folder', css: 'primary' }) : button('Abrir guardado', { action: 'open:file', glyph: 'folder', css: 'primary' });
  return `<div class="hero${featured ? ' featured' : ''}">${photo}${artwork}<div class="hero-content"><h1>Hangar</h1>${caption}<div class="actions">${open}${button(demoLoaded ? 'Ver la flota de ejemplo' : 'Ver demostración', demoLoaded ? { nav: 'ships', css: 'quiet' } : { action: 'open:demo', css: 'quiet' })}</div></div>${controls}</div>
    <div class="section-head"><h2>Espacio de trabajo</h2><div class="actions">${button('Ver carguero', { nav: 'freighter', glyph: 'hangar', css: 'text small' })}${button('Ver fragatas', { nav: 'frigates', glyph: 'arrow', css: 'text small' })}</div></div>
    <div class="tiles">${cards.map(([id, caption]) => `<button type="button" class="tile" data-nav="${id}">${icon(routes[id][1])}<span class="tile-arrow">${icon('corner')}</span><strong>${routes[id][0]}</strong><small>${esc(caption)}</small></button>`).join('')}</div>
    <div class="section-head"><h2>Archivos</h2>${state.backup ? `<span class="flag ok">${icon('check')}Respaldo de ${state.backup.count} ${state.backup.count === 1 ? 'archivo' : 'archivos'} · ${esc(fmtDate(Date.parse(state.backup.created)))}</span>` : ''}</div>${state.backupError ? `<div class="inline-note">${icon('info')}<span>${esc(state.backupError)}</span></div>` : ''}<div class="panel file-panel${web ? ' local-drop' : ''}"><div class="file-panel-stack">${files.length ? files.map((file) => `<strong title="${esc(file.filename)}">${esc(file.filename)} ${file.dirty ? '<span class="flag pending">· Borrador</span>' : ''}</strong>`).join('') : web ? '<strong>Arrastra tus archivos aquí</strong><span class="muted">Una partida y su cuenta, en formato HG o JSON</span>' : '<strong>Elige un perfil o abre una copia local</strong><span class="muted">Partidas de PC y cuentas en formato HG o JSON</span>'}</div><div class="actions">${web ? button('Abrir partida', { action: 'open:file', data: { purpose: 'slot' }, css: 'small' }) : button('Buscar perfiles', { action: 'discover:local', glyph: 'search', css: 'small' }) + button('Elegir carpeta', { action: 'discover:folder', glyph: 'folder', css: 'small quiet' })}${button('Abrir cuenta', { action: 'open:file', data: { purpose: 'account' }, css: 'small quiet' })}</div></div>
    ${web && files.some((file) => !file.demo) ? `<div class="actions file-originals">${['slot', 'account'].filter((kind) => state[kind] && !state[kind].demo).map((kind) => button(kind === 'slot' ? 'Descargar partida original' : 'Descargar cuenta original', { action: 'save:original', data: { kind }, glyph: 'download', css: 'small quiet' })).join('')}</div>` : ''}
    ${state.found.length ? `<div class="panel found-panel"><ul class="data-list">${state.found.map((file) => `<li class="data-row"><div><strong>${esc(file.name)}</strong><small>${esc(file.profile)} · ${esc(file.label)}</small></div><span class="state-dim">${esc(fmtDate(file.modified))}</span>${button('Abrir', { action: 'open:found', data: { id: file.id }, css: 'small' })}</li>`).join('')}</ul></div>` : ''}`;
}

function rewards() {
  const kind = ui.reward;
  const unlocked = new Set(state.unlocked[kind]);
  const total = new Set(state.catalog.rewards.filter((entry) => entry.kind === kind).map((entry) => entry.id));
  const count = [...total].filter((id) => unlocked.has(plain(id))).length;
  const expeditions = [...new Set(state.catalog.rewards.filter((entry) => entry.expedition).map((entry) => entry.expedition))];
  const selection = kind === 'expedition' && ui.expedition ? Number(ui.expedition) : undefined;
  const open = button('Abrir cuenta', { action: 'open:file', data: { purpose: 'account' }, glyph: 'folder', css: state.account ? '' : 'primary' });
  const native = state.mods ? button('Abrir No Man’s Sky', { action: 'game:launch', glyph: 'corner', css: 'quiet' }) : '';
  const source = state.account?.paired ? `<div class="inline-note">${icon('info')}<span>La cuenta tiene metadatos asociados. Las ediciones se guardan en una copia JSON. Los premios registrados se pueden consultar en la Anomalía.</span></div>` : '';
  return `${pageHeading('Recompensas', 'Consulta los premios registrados en la cuenta y los que ya se reclamaron en la partida.', open + native)}
    ${fileStrip('account') || `<div class="inline-note">${icon('info')}<span>Abre <span class="mono">accountdata.hg</span> o un JSON de cuenta para consultar y editar sus recompensas.</span></div>`}${source}
    <div class="panel"><div class="bar"><div class="tabs" aria-label="Tipo de recompensas">${tab('Twitch Drops', 'reward', 'twitch', kind)}${tab('Expediciones', 'reward', 'expedition', kind)}</div><div class="actions"><span class="state-dim">${state.account ? `${fmtNumber(count)} de ${fmtNumber(total.size)} desbloqueadas` : `${fmtNumber(total.size)} en el catálogo`}</span>${button(selection ? `Desbloquear expedición ${selection}` : 'Desbloquear todas', { action: 'reward:unlock', data: { kind, expedition: selection }, glyph: 'check', css: 'primary small', disabled: !state.rewardLists[kind] })}</div></div>
    <div class="bar"><div class="actions">${search('reward-search', 'Buscar recompensas', ui.rewardSearch)}${kind === 'expedition' ? `<select class="field compact" id="reward-expedition" aria-label="Expedición">${option('', 'Todas las expediciones', ui.expedition)}${expeditions.map((id) => option(id, `Expedición ${id}`, ui.expedition)).join('')}</select>` : ''}</div><span class="state-dim">Catálogo ${esc(state.catalog.game)}</span></div>
    <div id="reward-results">${rewardResults()}</div></div>`;
}

function tab(label, group, id, selected) {
  return `<button type="button" aria-pressed="${id === selected}" data-ui="${group}" data-payload="${payload({ id })}">${esc(label)}</button>`;
}

function rewardResults() {
  const kind = ui.reward;
  const taken = new Set(state.unlocked[kind]);
  const saved = new Set(state.savedRewards[kind]);
  const redeemed = new Set(state.redeemed[kind]);
  const query = ui.rewardSearch.trim().toLowerCase();
  const matches = state.catalog.rewards.filter((entry) => entry.kind === kind && (kind !== 'expedition' || !ui.expedition || entry.expedition === Number(ui.expedition)) && `${entry.name} ${entry.id}`.toLowerCase().includes(query));
  const size = 25;
  const pages = Math.max(1, Math.ceil(matches.length / size));
  ui.page = Math.min(ui.page, pages - 1);
  const items = matches.slice(ui.page * size, (ui.page + 1) * size);
  return `<ul class="data-list">${items.length ? items.map((entry) => {
    const canonical = plain(entry.id);
    const earned = taken.has(canonical);
    const claimed = redeemed.has(canonical);
    const flag = claimed ? 'Reclamada' : saved.has(canonical) ? 'Desbloqueada' : earned ? 'En borrador' : state.account ? 'Pendiente' : '';
    const phase = entry.expedition ? `Expedición ${entry.expedition}${entry.stage > 0 ? ` · Fase ${entry.stage}` : ''} · ` : '';
    return `<li class="data-row"><div><strong title="${esc(entry.name)}">${esc(entry.name)}</strong><small>${esc(phase)}<span class="mono">${esc(canonical)}</span></small></div><span class="flag ${claimed || saved.has(canonical) ? 'ok' : earned ? 'pending' : ''}">${flag}</span>${button('Desbloquear', { action: 'reward:unlock', data: { kind, id: entry.id }, css: 'small quiet', disabled: earned || !state.rewardLists[kind] })}</li>`;
  }).join('') : '<li class="placeholder-row">No hay recompensas que coincidan.</li>'}</ul>
  <div class="bar footer-bar"><span class="state-dim">${fmtNumber(matches.length)} resultados · Página ${ui.page + 1} de ${pages}</span><div class="actions">${button('Anterior', { local: 'reward-page', data: { delta: -1 }, css: 'small quiet', disabled: ui.page === 0 })}${button('Siguiente', { local: 'reward-page', data: { delta: 1 }, css: 'small quiet', disabled: ui.page + 1 >= pages })}</div></div>`;
}

function openSlot() {
  return state.slot ? '' : button('Abrir partida', { action: 'open:file', data: { purpose: 'slot' }, glyph: 'folder', css: 'primary' });
}

function liveButton(label = 'Abrir panel en vivo') {
  return web ? '' : button(label, { action: 'live:open', glyph: 'live', css: 'quiet' });
}

function pick(label, meta, selected, group, id, trailing = '') {
  return `<button type="button" class="picker-row" aria-pressed="${selected}" data-ui="${group}" data-payload="${payload({ id })}"><span class="picker-copy"><strong>${esc(label)}</strong><small>${esc(meta)}</small></span>${trailing || icon('chevron')}</button>`;
}

function selected(rows, key) {
  const current = rows.find((item) => item.index === ui[key]) ?? rows[0];
  ui[key] = current?.index ?? null;
  return current;
}

function statFields(stats) {
  return stats.map(({ id, label, value }) => field(label, `bonus.${id}`, value, { type: 'number', extra: `min="${Math.min(0, value)}" step="any" required` })).join('');
}

function gradeField(value) {
  return value ? `<label>Clase<select class="field" name="grade">${['C', 'B', 'A', 'S'].map((grade) => option(grade, grade, value)).join('')}</select></label>` : '';
}

function rareShipForm() {
  const { available, designs } = state.rareShips;
  const current = designs.find((design) => design.id === ui.rareDesign) ?? designs[0];
  ui.rareDesign = current.id;
  const donors = state.ships.filter((ship) => current.donors.includes(ship.index));
  const message = !donors.length ? 'Este diseño requiere una nave base de su familia.' : !available
    ? 'Puedes aplicar el diseño a una nave compatible. Para añadir otra nave hace falta una plaza libre.'
    : 'Aplica el aspecto a tu nave o añade una nueva con la tecnología de la nave base y el cargamento vacío.';
  return `<form class="panel panel-pad form-section" id="rare-ship-form">
    <div class="editor-title"><h2>Añadir nave rara</h2><p class="muted tiny">${esc(message)}</p></div>
    ${current.archived.length ? `<p class="inline-note">En tu archivo · ${esc(current.archived.map((ship) => ship.name || current.name).join(', '))}</p>` : ''}
    <div class="form-grid"><label>Diseño<select class="field" name="rare-design" id="rare-design">${designs.map((design) => option(design.id, [design.name, design.detail].filter(Boolean).join(' · '), current.id)).join('')}</select></label>
    <label>Nave base<select class="field" name="donor" required ${donors.length ? '' : 'disabled'}>${donors.length ? donors.map((ship) => option(ship.index, ship.name || ship.family, current.donors.includes(ui.ship) ? ui.ship : donors[0].index)).join('') : '<option value="">Sin nave compatible</option>'}</select></label></div>
    <div class="actions form-submit"><button class="button primary" type="submit" value="add" ${available && donors.length ? '' : 'disabled'}>${icon('plus')}Añadir al hangar</button>
    <button class="button quiet" type="submit" value="apply" ${donors.length ? '' : 'disabled'}>Aplicar apariencia</button></div></form>`;
}

function archivedShips() {
  if (!state.archivedShips.length) return '';
  const rows = state.archivedShips.map(({ index, name, family, seed, grade }) => `<div class="blueprint-row"><span><strong>${esc(name || `Nave archivada ${index + 1}`)}</strong><small class="muted">${esc([family, grade && `Clase ${grade}`, seed].filter(Boolean).join(' · '))}</small></span></div>`).join('');
  return `<section class="panel panel-pad form-section" id="archived-ships"><div class="editor-title"><h2>Archivo de naves</h2><p class="muted tiny">Recupera estas naves en el terminal de gestión de la flota, en el puente de tu carguero.</p></div>
  <div class="actions">${button('Archivo en No Man’s Sky', { action: 'resource:open', data: { id: 'archive' }, glyph: 'corner', css: 'quiet small' })}${button('Buitre de hierro · Adrift', { action: 'resource:open', data: { id: 'adrift' }, glyph: 'corner', css: 'quiet small' })}</div><div class="blueprint-results">${rows}</div></section>`;
}

function ships() {
  const archive = state.archivedShips.length ? button('Archivo de naves', { local: 'archive-jump', glyph: 'fleet' }) : '';
  const title = pageHeading('Naves', 'Edita el aspecto, la clase y las bonificaciones de tu flota.', archive + (state.ships.length ? button('Añadir nave rara', { local: 'rare-jump', glyph: 'plus' }) : '') + liveButton() + openSlot());
  const ship = selected(state.ships, 'ship');
  if (!ship) return title + fileStrip('slot') + archivedShips() + empty('ship', state.slot ? 'Sin naves desplegadas' : 'Abre una partida para ver tus naves', 'El editor usa las naves que aparecen en la ranura seleccionada.', openSlot());
  const compatible = state.catalog.seeds.filter((entry) => entry.scene === ship.scene);
  const parts = ship.slots.map((slot) => `<label>${esc(slot.label)}<select class="field" name="part.${esc(slot.id)}">${option('', 'Conservar pieza actual', slot.selected)}${slot.items.map((item) => option(item.id, item.id, slot.selected)).join('')}</select></label>`).join('');
  const stats = statFields(ship.stats);
  const shipList = state.ships.map((row) => pick(row.name || `${row.family} ${row.index + 1}`, row.family, row.index === ship.index, 'ship', row.index, row.grade ? `<span class="grade">${esc(row.grade)}</span>` : '')).join('');
  return `${title}${fileStrip('slot')}<div class="split"><div class="panel"><div class="panel-header"><h2>Hangar</h2><span class="dim">${state.ships.length}</span></div><div class="item-picker">${shipList}</div></div>
    <form class="panel panel-pad" id="ship-form"><div class="editor-title"><h2>${esc(ship.name || ship.family)}</h2><p class="mono dim">${esc(ship.scene)}</p></div><div class="form-grid">${field('Nombre', 'name', ship.name, { extra: 'maxlength="60"' })}${gradeField(ship.grade)}${ship.seed && ship.family !== 'Corbeta' ? field('Semilla de apariencia', 'seed', ship.seed, { cls: 'span', extra: 'pattern="0[xX][0-9A-Fa-f]{1,16}" required' }) : ''}</div>
    ${ship.family === 'Corbeta' ? `<div class="form-section"><p class="muted tiny">La estructura de esta nave se edita en el taller de corbetas.</p><div class="form-submit">${button('Abrir corbetas', { nav: 'corvettes', glyph: 'blocks', css: 'small' })}</div></div>` : ''}
    ${parts ? `<div class="form-section"><h3>Piezas de fabricación</h3><div class="form-grid three">${parts}</div></div>` : ''}
    ${compatible.length ? `<div class="form-section"><h3>Diseños de esta familia</h3><div class="form-grid"><label>Aplicar semilla<select class="field" name="preset">${option('', 'Mantener la semilla', '')}${compatible.map((entry) => option(entry.id, entry.name, '')).join('')}</select></label></div></div>` : ''}
    ${stats ? `<div class="form-section"><h3>Bonificaciones base</h3><div class="form-grid">${stats}</div></div>` : ''}
    <div class="actions form-submit"><button class="button primary" type="submit">${icon('check')}Actualizar borrador</button>${button('Consultar semillas', { action: 'resource:open', data: { id: 'seeds' }, glyph: 'corner', css: 'quiet' })}${state.inventories.some((item) => item.id === `ship-${ship.index}`) ? button('Ranuras supercargadas', { local: 'open-inventory', data: { id: `ship-${ship.index}` }, glyph: 'chip', css: 'quiet' }) : ''}</div></form></div>${rareShipForm()}${archivedShips()}`;
}

function partList(corvette, catalog) {
  const filter = ui.partSearch.trim().toLowerCase();
  const items = corvette.parts.filter((part) => `${part.part} ${catalog.get(plain(part.part))?.name ?? ''}`.toLowerCase().includes(filter));
  return items.map((part) => pick(catalog.get(plain(part.part))?.name ?? (part.part || `Pieza ${part.id + 1}`), `${part.id + 1} · ${plain(part.part)}`, part.id === ui.part, 'part', part.id)).join('') || '<div class="placeholder-row">No hay piezas que coincidan.</div>';
}

function corvettes() {
  const title = pageHeading('Corbetas', 'Edita módulos y coordenadas de la corbeta o transfiere su diseño a otra corbeta existente.', liveButton() + openSlot());
  const corvette = selected(state.corvettes, 'corvette');
  if (!corvette) return title + fileStrip('slot') + empty('blocks', state.slot ? 'Aún no hay una corbeta guardada' : 'Abre una partida con corbetas', 'Construye y guarda una corbeta en el juego para editar sus módulos.', openSlot());
  const part = corvette.parts.find((item) => item.id === ui.part) ?? corvette.parts[0];
  ui.part = part?.id ?? null;
  const catalog = new Map(state.catalog.corvetteParts.map((entry) => [entry.id, entry]));
  const partModel = catalog.get(plain(part?.part));
  const compatible = partModel ? state.catalog.corvetteParts.filter((entry) => entry.group === partModel.group) : [];
  const items = state.corvettes.map((row) => pick(row.name, `${row.parts.length} módulos`, row.index === corvette.index, 'corvette', row.index)).join('');
  return `${title}${fileStrip('slot')}<div class="split"><div class="panel"><div class="panel-header"><h2>Taller</h2><span class="dim">${state.corvettes.length}</span></div><div class="item-picker">${items}</div></div>
    <div class="panel panel-pad"><div class="editor-title"><h2>${esc(corvette.name)}</h2><p class="muted tiny">${corvette.slot === null ? 'Diseño del taller' : `Ranura ${corvette.slot + 1}`} · ${corvette.parts.length} módulos</p></div><div class="actions">${button('Importar plano', { action: 'corvette:import', data: { index: corvette.index }, glyph: 'upload', css: 'small' })}${button('Exportar plano', { action: 'corvette:export', data: { index: corvette.index }, glyph: 'download', css: 'small quiet', disabled: !part })}</div>
    ${part ? `<div class="form-section"><div class="part-search">${search('part-search', 'Buscar una pieza', ui.partSearch)}</div><div class="part-picker item-picker" id="part-list">${partList(corvette, catalog)}</div><form class="part-form" id="part-form"><label class="form-label">Pieza<select class="field" name="part">${compatible.length ? compatible.map((entry) => option(entry.id, `${entry.name} · ${entry.id}`, plain(part.part))).join('') : option(part.part, part.part || 'Pieza sin identificador', part.part)}</select></label>${part.position ? `<div class="form-grid three">${part.position.map((coordinate, axis) => field(['Posición X', 'Posición Y', 'Posición Z'][axis], 'position', coordinate, { type: 'number', extra: 'step="any" min="-100000" max="100000" required' })).join('')}</div>` : ''}<div class="actions"><button class="button primary" type="submit" ${part.part ? '' : 'disabled'}>${icon('check')}Actualizar pieza</button></div></form></div>` : '<div class="form-section muted">El diseño todavía no tiene piezas.</div>'}</div></div>`;
}

function freighter() {
  const title = pageHeading('Carguero', 'Edita la clase, el aspecto y las bonificaciones de tu carguero.', liveButton() + openSlot());
  const freighter = state.freighter;
  if (!freighter) return title + fileStrip('slot') + empty('hangar', state.slot ? 'Este contexto no tiene carguero' : 'Abre una partida con carguero', 'El carguero se lee del contexto seleccionado.', openSlot());
  const name = freighter.canRename ? field('Nombre', 'name', freighter.name, { extra: 'maxlength="60" placeholder="Nombre generado por el juego"' }) : '';
  const seedField = (label, key) => freighter[key] ? field(label, key, freighter[key], { extra: 'pattern="0[xX][0-9A-Fa-f]{1,16}" required' }) : '';
  const stats = statFields(freighter.stats);
  const capacity = [freighter.cargo && `${freighter.cargo} ranuras de carga`, freighter.technology && `${freighter.technology} de tecnología`].filter(Boolean).join(' · ');
  const charge = state.inventories.some((item) => item.id === 'freighter') ? button('Ranuras supercargadas', { local: 'open-inventory', data: { id: 'freighter' }, glyph: 'chip', css: 'quiet' }) : '';
  return `${title}${fileStrip('slot')}<div class="panel panel-pad"><form id="freighter-form"><div class="editor-title"><h2>${esc(freighter.name || freighter.family)}</h2><p class="muted tiny">${esc(capacity)}</p></div><div class="form-grid">${name}${gradeField(freighter.grade)}${seedField('Semilla de apariencia', 'seed')}${seedField('Semilla del sistema de origen', 'homeSeed')}</div>
  ${stats ? `<div class="form-section"><h3>Bonificaciones base</h3><div class="form-grid">${stats}</div></div>` : ''}<div class="actions form-submit"><button class="button primary" type="submit">${icon('check')}Actualizar borrador</button>${charge}${button('Ver tecnologías del carguero', { local: 'freighter-modules', glyph: 'chip', css: 'quiet' })}${button('Ver fragatas', { nav: 'frigates', glyph: 'fleet', css: 'quiet' })}</div></form></div>`;
}

function frigates() {
  const title = pageHeading('Fragatas', 'Consulta y edita los datos de las fragatas de tu carguero.', openSlot());
  const frigate = selected(state.frigates, 'frigate');
  if (!frigate) return title + fileStrip('slot') + empty('fleet', state.slot ? 'Esta partida no tiene fragatas' : 'Abre una partida con una flota', 'Las fragatas reclutadas aparecerán aquí.', openSlot());
  const label = { Combat: 'Combate', Exploration: 'Exploración', Mining: 'Industria', Trade: 'Comercio', Support: 'Apoyo' };
  const items = state.frigates.map((row) => pick(row.name || `Fragata ${row.index + 1}`, label[row.kind] ?? row.kind, row.index === frigate.index, 'frigate', row.index,
    row.grade ? `<span class="grade">${esc(row.grade)}</span>` : '')).join('');
  const traits = frigate.traits.map((id, position) => field(`Rasgo ${position + 1}`, 'trait', id, { extra: 'maxlength="65"' })).join('');
  const editable = frigate.stats.length > 0 && frigate.stats.every((value) => value !== null);
  const stats = editable ? frigate.stats.map((value, position) => field(`Estadística ${position + 1}`, 'stat', value, { type: 'number', extra: 'step="1" required' })).join('') : '';
  const history = Object.entries({ expeditions: 'Expediciones completadas', successes: 'Eventos exitosos', failures: 'Eventos fallidos' }).map(([id, name]) => frigate[id] == null ? '' : field(name, id, frigate[id], { type: 'number', extra: 'min="0" max="2147483647" step="1" required' })).join('');
  const damage = frigate.damage === null ? '' : frigate.damage === 0 ? 'Sin daños registrados' : 'Con daños registrados';
  return `${title}${fileStrip('slot')}<div class="split"><div class="panel"><div class="panel-header"><h2>Flota</h2><span class="dim">${state.frigates.length}</span></div><div class="item-picker">${items}</div></div><form class="panel panel-pad" id="frigate-form"><div class="editor-title"><h2>${esc(frigate.name || `Fragata ${frigate.index + 1}`)}</h2><p class="muted tiny">${esc([label[frigate.kind] ?? frigate.kind, frigate.race, damage].filter(Boolean).join(' · '))}</p></div><div class="form-grid">${field('Nombre', 'name', frigate.name, { extra: 'maxlength="60"' })}${gradeField(frigate.grade)}${frigate.seed ? field('Semilla de aspecto', 'seed', frigate.seed, { extra: 'required pattern="0[xX][0-9A-Fa-f]{1,16}"' }) : ''}</div>
    ${history ? `<div class="form-section"><h3>Historial de expediciones</h3><div class="form-grid three">${history}</div></div>` : ''}${traits ? `<div class="form-section"><h3>Rasgos guardados</h3><div class="form-grid three">${traits}</div></div>` : ''}${stats ? `<div class="form-section"><h3>Estadísticas base</h3><div class="form-grid three">${stats}</div></div>` : ''}<div class="actions form-submit"><button class="button primary" type="submit">${icon('check')}Actualizar borrador</button></div></form></div>`;
}

function settlements() {
  const title = pageHeading('Asentamientos', 'Administra la población, la felicidad y la economía de los asentamientos de tu partida.', openSlot());
  const settlement = selected(state.settlements, 'settlement');
  if (!settlement) return title + fileStrip('slot') + empty('home', 'Sin asentamientos propios detectados', 'Los asentamientos vinculados al registro local de esta partida aparecerán aquí.', openSlot());
  const race = { Explorers: 'Korvax', Warriors: 'Vy’keen', Traders: 'Gek', Robots: 'Autófagos' };
  const name = (entry) => entry.name || `Asentamiento ${entry.index + 1}`;
  const choices = state.settlements.map((entry) => pick(name(entry), entry.population === null ? '' : `${entry.population} habitantes`, entry.index === settlement.index, 'settlement', entry.index)).join('');
  const labels = { population: 'Población', happiness: 'Felicidad', production: 'Productividad diaria', upkeep: 'Mantenimiento diario', debt: 'Deuda' };
  const inputs = Object.entries(labels).map(([id, label]) => {
    const value = settlement[id];
    return value === null ? '' : field(label, id, value, { type: 'number', extra: 'step="1" required' });
  }).join('');
  return `${title}${fileStrip('slot')}<div class="split">
    <div class="panel"><div class="panel-header"><h2>Mis asentamientos</h2></div><div class="item-picker">${choices}</div></div>
    <form class="panel panel-pad" id="settlement-form"><div class="editor-title"><h2>${esc(name(settlement))}</h2><p class="muted tiny">${esc(race[settlement.race] ?? settlement.race)}</p></div>
    <div class="form-grid">${inputs}</div><div class="actions form-submit"><button class="button primary" type="submit" ${inputs ? '' : 'disabled'}>${icon('check')}Actualizar borrador</button></div></form></div>`;
}

const chargeLabels = { original: 'Supercargada original', added: 'Supercargada añadida', available: 'Disponible', locked: 'Bloqueada' };
const chargeSymbols = { original: '◆', added: '✦', available: '+', locked: '·' };

function inventoryGrid() {
  const inventory = state.inventories.find((item) => item.id === ui.inventory) ?? state.inventories[0];
  if (!inventory) return '';
  ui.inventory = inventory.id;
  const options = state.inventories.map(({ id, label }) => option(id, label, inventory.id)).join('');
  const rows = inventory.cells.map((row) => `<tr>${row.map((cell) => {
    const { x, y, module, state: status } = cell;
    const caption = `${chargeLabels[status]} · Columna ${x + 1}, fila ${y + 1}${module ? ` · ${plain(module)}` : ''}`;
    return `<td><button type="button" class="charge-cell ${status}" aria-label="${esc(caption)}" title="${esc(caption)}"
      data-action="slot:supercharge" data-payload="${payload({ id: inventory.id, x, y, charged: status !== 'added' })}"
      ${['original', 'locked'].includes(status) ? 'disabled' : ''}>${chargeSymbols[status]}</button></td>`;
  }).join('')}</tr>`).join('');
  return `<section class="panel panel-pad"><div class="editor-title"><h2>Ranuras supercargadas</h2><p class="muted tiny">Pulsa una casilla disponible para supercargarla. Las ranuras originales están protegidas.</p></div>
    <div class="form-grid"><label>Inventario<select class="field" id="tech-inventory">${options}</select></label></div>
    <div class="charge-grid"><table aria-label="Ranuras de tecnología"><tbody>${rows}</tbody></table></div>
    <div class="charge-key">${Object.entries(chargeLabels).map(([id, label]) => `<span class="${id}">${chargeSymbols[id]} ${label}</span>`).join('')}</div></section>`;
}

function blueprintResults() {
  const search = ui.techSearch.trim().toLocaleLowerCase('es');
  const rows = state.blueprints.filter((entry) => (!ui.techGroup || entry.group === ui.techGroup) && `${entry.label} ${entry.id}`.toLocaleLowerCase('es').includes(search));
  return rows.map((entry) => `<div class="blueprint-row"><span><strong>${esc(entry.label)}</strong><small class="muted mono">${esc(`${entry.group} · ${entry.id}`)}</small></span>
    ${entry.known ? `<span class="flag ok">${icon('check')}Conocido</span>` : button('Desbloquear', { action: 'technology:unlock', data: { id: entry.id }, css: 'small' })}</div>`).join('') || '<p class="placeholder-row">No hay planos que coincidan.</p>';
}

function technologies() {
  const title = pageHeading('Tecnologías', 'Edita las ranuras supercargadas y desbloquea planos de tecnología en el borrador.', openSlot());
  if (!state.inventories.length && !state.blueprints) return title + fileStrip('slot') + empty('chip', 'Sin datos de tecnología compatibles', 'Abre una partida que incluya sus inventarios de tecnología o sus planos.', openSlot());
  const grid = inventoryGrid();
  if (!state.blueprints) return title + fileStrip('slot') + grid;
  const groups = [...new Set(state.blueprints.map((entry) => entry.group))];
  const remaining = state.blueprints.some((entry) => !entry.known && (!ui.techGroup || entry.group === ui.techGroup));
  const unlock = button(ui.techGroup ? 'Desbloquear categoría' : 'Desbloquear catálogo', { action: 'technology:unlock', data: { group: ui.techGroup || 'all' }, glyph: 'plus', disabled: !remaining });
  return `${title}${fileStrip('slot')}${grid}<section class="panel panel-pad form-section"><div class="editor-title"><h2>Planos de tecnología</h2><p class="muted tiny">Los planos desbloqueados se añaden a la lista de fabricación del juego.</p></div>
    <div class="bar"><label>Categoría <select class="field" id="tech-group">${option('', 'Todas', ui.techGroup)}${groups.map((group) => option(group, group, ui.techGroup)).join('')}</select></label>
    ${field('Buscar plano', 'tech-search', ui.techSearch, { extra: 'id="tech-search"' })}${unlock}</div>
    <div id="blueprint-results" class="blueprint-results">${blueprintResults()}</div></section>`;
}

function modulePicker() {
  const searchTerm = ui.moduleSearch.trim().toLowerCase();
  const rows = state.modules.filter((item) => (!ui.moduleGroup || ui.moduleGroup === item.group) &&
    (!searchTerm || `${item.family} ${item.label} #${item.seed}`.toLowerCase().includes(searchTerm)));
  return rows.map((item) => pick(item.family, `${item.label} · #${item.seed}`, item.key === ui.module, 'module', item.key)).join('') ||
    '<div class="placeholder-row">No hay módulos que coincidan.</div>';
}

function techModules() {
  const addAll = button('Guardar todos en el banco', { action: 'seed:from-slot', glyph: 'save', css: 'quiet', disabled: !state.slot });
  const title = pageHeading('Módulos', 'Cambia la semilla de una mejora instalada o guárdala para compararla después.', liveButton() + addAll + openSlot());
  if (!state.modules.length) return title + fileStrip('slot') + empty('chip', state.slot ? 'Esta partida no tiene módulos procedimentales instalados' : 'Abre una partida para ver sus módulos', 'Las semillas se leen de las ranuras de tecnología de cada equipo.', openSlot());
  const groups = new Map(state.modules.map((item) => [item.group, item.label]));
  if (ui.moduleGroup && !groups.has(ui.moduleGroup)) ui.moduleGroup = '';
  const items = state.modules.filter((item) => !ui.moduleGroup || item.group === ui.moduleGroup);
  const module = items.find((item) => item.key === ui.module) ?? items[0];
  ui.module = module.key;
  const saved = state.seeds.filter((item) => item.family === module.family);
  const slot = module.x === null || module.y === null ? '' : ` · Ranura ${module.x + 1}, ${module.y + 1}`;
  const status = state.slot?.paired ? `<div class="inline-note">${icon('info')}<span>Esta partida tiene metadatos asociados. Las semillas editadas aquí se guardan en una copia JSON.</span></div>` : '';
  return `${title}${fileStrip('slot')}${status}<div class="split"><section class="panel"><div class="panel-header"><h2>Tecnología</h2><span class="dim">${items.length}</span></div><div class="bar list-filters"><select class="field" id="module-group" aria-label="Equipo">${option('', 'Todos los equipos', ui.moduleGroup)}${[...groups].map(([id, name]) => option(id, name, ui.moduleGroup)).join('')}</select>${search('module-search', 'Buscar módulo o semilla', ui.moduleSearch)}</div><div id="module-list" class="item-picker">${modulePicker()}</div></section>
    <div class="panel panel-pad"><div class="editor-title"><h2>${esc(module.family)}</h2><p class="muted tiny">${esc(module.label + slot)}</p></div><form id="module-form"><div class="form-grid">${field('Semilla del módulo', 'seed', module.seed, { type: 'number', extra: 'min="0" max="99999" step="1" required' })}${saved.length ? `<label>Usar una semilla del banco<select id="module-saved-seed" class="field">${option('', 'Elige una semilla', '')}${saved.map((entry) => option(entry.seed, `#${entry.seed}${entry.label ? ` · ${entry.label}` : ''}`, '')).join('')}</select></label>` : ''}</div><div class="form-submit"><button class="button primary" type="submit">${icon('check')}Actualizar semilla</button></div></form><div class="form-section actions">${button('Guardar en el banco', { action: 'seed:from-module', data: { key: module.key, id: module.id }, glyph: 'save', css: 'quiet' })}${button('Comparar semilla', { local: 'module-compare', data: { family: module.family, seed: module.seed }, glyph: 'corner', css: 'quiet' })}</div></div></div>`;
}

function statInputs(stat = {}) {
  return `<div class="seed-metric">${field('Estadística', 'metric', stat.label, { extra: 'maxlength="60" placeholder="Alcance de salto"' })}${field('Valor', 'metric-value', stat.value, { type: 'number', extra: 'step="any"' })}${field('Unidad', 'metric-unit', stat.unit, { extra: 'maxlength="16" placeholder="al"' })}<label class="form-label">Preferencia<select class="field" name="metric-goal">${option('higher', 'Mayor', stat.goal ?? 'higher')}${option('lower', 'Menor', stat.goal)}</select></label></div>`;
}

function compareResults(result) {
  if (!result || result.method !== ui.compare.source || result.family !== ui.compare.family.toUpperCase() || String(result.left) !== ui.compare.left || String(result.right) !== ui.compare.right) return '';
  const number = (value) => value == null ? '—' : fmtStat.format(value);
  const phrase = { left: 'A obtiene el mejor resultado', right: 'B obtiene el mejor resultado', tie: 'Empate', mixed: 'Cada semilla destaca en estadísticas distintas' };
  const piPhrase = { left: 'A tiene la mayor puntuación de Pi', right: 'B tiene la mayor puntuación de Pi', tie: 'Empate en la puntuación de Pi' };
  const summary = (result.score ? piPhrase[result.score.winner] : phrase[result.outcome]) ?? 'Resultados de las dos semillas';
  const score = result.score ? `<tr><th scope="row">Puntuación comparable</th><td class="${result.score.winner === 'left' ? 'comparison-winner' : ''}">${number(result.score.left)} %</td><td class="${result.score.winner === 'right' ? 'comparison-winner' : ''}">${number(result.score.right)} %</td></tr>` : '';
  const rows = result.rows.map((row) => `<tr><th scope="row">${esc(row.label)}</th><td class="${row.winner === 'left' ? 'comparison-winner' : ''}">${number(row.left)}${row.left == null || !row.unit ? '' : ` ${esc(row.unit)}`}</td><td class="${row.winner === 'right' ? 'comparison-winner' : ''}">${number(row.right)}${row.right == null || !row.unit ? '' : ` ${esc(row.unit)}`}</td></tr>`).join('');
  return `<div class="form-section"><h3>${esc(summary)}</h3><p class="muted tiny">${esc(result.source)}${result.game ? ` · Referencia registrada hasta ${esc(result.game)}` : result.matchingVersion === false ? ' · Las versiones observadas son distintas' : ''}</p><table class="comparison-table"><thead><tr><th scope="col">Estadística</th><th scope="col">A · #${result.left}</th><th scope="col">B · #${result.right}</th></tr></thead><tbody>${score}${rows}</tbody></table></div>`;
}

function seedBank() {
  const title = pageHeading('Banco de semillas', 'Guarda tus hallazgos y compara estadísticas dentro de una misma familia.', button('Importar lista de semillas', { action: 'seed:import-text', glyph: 'upload', css: 'quiet' }) + button('Ver módulos instalados', { nav: 'modules', glyph: 'chip', css: 'quiet' }));
  const selectedEntry = state.seeds.find((entry) => entry.key === ui.seedEntry);
  const provenance = selectedEntry?.sources?.length ? `<p class="muted tiny">${esc(selectedEntry.sources.join(' · '))}</p>` : '';
  const families = [...new Set(state.seeds.map((entry) => entry.family))].sort();
  const filtered = state.seeds.filter((entry) => !ui.seedFamily || entry.family === ui.seedFamily);
  const listRows = filtered.map((entry) => pick(entry.label || `${entry.family} #${entry.seed}`, `${entry.family} · #${entry.seed}${entry.stats.length ? ` · ${entry.stats.length} estadísticas` : ''}`, entry.key === ui.seedEntry, 'seed-entry', entry.key)).join('');
  const types = [...new Set([...families, ...state.piFamilies])].sort();
  const compareSource = web ? '<input type="hidden" name="source" value="observed">' : `<label>Fuente<select class="field" name="source">${option('pi', 'Tablas de Pi', ui.compare.source)}${option('observed', 'Datos del banco', ui.compare.source)}</select></label>`;
  const typeList = `<datalist id="seed-families">${types.map((id) => `<option value="${esc(id)}"></option>`).join('')}</datalist>`;
  const bankOptions = state.seeds.filter((row) => row.family === ui.compare.family.toUpperCase()).map((row) => `<option value="${row.seed}" label="${esc(row.label || row.key)}"></option>`).join('');
  const stats = selectedEntry?.stats.length ? selectedEntry.stats.map(statInputs).join('') : statInputs();
  return `${title}${typeList}${state.seedError ? `<div class="inline-note">${icon('info')}<span>${esc(state.seedError)}</span></div>` : ''}<div class="split"><section class="panel"><div class="panel-header"><h2>Mis semillas</h2>${button('Nueva', { local: 'seed-new', glyph: 'plus', css: 'small quiet' })}</div><div class="bar"><select class="field" id="bank-family" aria-label="Filtrar banco por módulo">${option('', 'Todas las familias', ui.seedFamily)}${families.map((id) => option(id, id, ui.seedFamily)).join('')}</select></div><div class="item-picker">${listRows || '<div class="placeholder-row">Todavía no has guardado semillas aquí.</div>'}</div></section>
    <div><section class="panel panel-pad"><div class="editor-title"><h2>${selectedEntry ? 'Editar semilla guardada' : 'Registrar semilla'}</h2>${provenance}</div><form id="seed-form"><div class="form-grid">${field('Familia del módulo', 'family', selectedEntry?.family, { readonly: Boolean(selectedEntry), extra: 'list="seed-families" maxlength="64" placeholder="UP_HYPX" required' })}${field('Semilla', 'seed', selectedEntry?.seed, { type: 'number', readonly: Boolean(selectedEntry), extra: 'min="0" max="99999" step="1" required' })}${field('Etiqueta', 'label', selectedEntry?.label, { extra: 'maxlength="80"' })}${field('Versión observada', 'game', selectedEntry?.game, { extra: 'maxlength="16" placeholder="7.16"' })}<label class="span">Notas<textarea class="field" name="notes" rows="2" maxlength="700">${esc(selectedEntry?.notes)}</textarea></label></div><div class="form-section"><div class="seed-stat-heading"><h3>Estadísticas registradas</h3>${button('Añadir fila', { local: 'seed-metric', glyph: 'plus', css: 'small quiet' })}</div><div id="seed-metrics">${stats}</div></div><div class="form-submit actions"><button class="button primary" type="submit">${icon('save')}Guardar semilla</button>${selectedEntry ? button('Quitar del banco', { action: 'seed:remove', data: { key: selectedEntry.key }, css: 'quiet danger' }) + button('Usar en comparación', { local: 'module-compare', data: { family: selectedEntry.family, seed: selectedEntry.seed }, css: 'quiet' }) : ''}</div></form></section>
    <section class="panel panel-pad" id="compare-panel"><div class="editor-title"><h2>Comparar dos semillas</h2><p class="muted tiny">${web ? 'Compara las estadísticas registradas en este navegador.' : `Elige una familia y compara con los datos del banco o las tablas de Pi hasta ${esc(state.piVersion)}.`}</p></div><form id="compare-form"><datalist id="compare-seeds">${bankOptions}</datalist><div class="form-grid">${field('Familia del módulo', 'family', ui.compare.family, { extra: 'list="seed-families" maxlength="64" placeholder="UP_HYPX" required' })}${compareSource}${field('Semilla A', 'left', ui.compare.left, { type: 'number', extra: 'list="compare-seeds" min="0" max="99999" step="1" required' })}${field('Semilla B', 'right', ui.compare.right, { type: 'number', extra: 'list="compare-seeds" min="0" max="99999" step="1" required' })}</div><div class="form-submit actions"><button class="button primary" type="submit">${icon('search')}Comparar</button>${web ? '' : button('Datos de Pi', { action: 'resource:open', data: { id: 'pi' }, glyph: 'corner', css: 'text' })}</div></form>${compareResults(state.comparison)}</section></div></div>`;
}

function modHome() {
  const folder = button('Elegir instalación', { action: 'mods:game', glyph: 'folder', css: state.mods ? '' : 'primary' });
  const detect = button('Detectar Steam', { action: 'mods:auto', glyph: 'search', css: 'quiet' });
  const title = pageHeading('Mods', 'Instala mods de datos en No Man’s Sky y administra los que ya tienes.', state.mods ? folder : '');
  if (!state.mods) return title + empty('package', 'Conecta la instalación del juego', 'Selecciona la carpeta del juego para instalar ZIP o carpetas de mods en GAMEDATA/MODS.', folder + detect);
  const removed = ui.modState === 'removed';
  const items = state.mods.mods.filter((mod) => removed ? mod.state === 'removed' : mod.state !== 'removed');
  const install = button('Instalar ZIP', { action: 'mods:install', data: { method: 'zip' }, glyph: 'plus', css: 'primary' }) + button('Instalar carpeta', { action: 'mods:install', data: { method: 'folder' }, glyph: 'folder' });
  const row = (mod) => {
    const action = (label, mode, css = 'quiet') => button(label, { action: 'mods:move', data: { state: mod.state, key: mod.key, action: mode }, css: `small ${css}` });
    return `<li class="data-row"><div><strong title="${esc(mod.name)}">${esc(mod.name)}</strong></div><span class="flag ${mod.state === 'active' && !state.mods.globalDisabled ? 'ok' : ''}"><i class="dot"></i>${mod.state === 'active' ? 'Instalado' : mod.state === 'inactive' ? 'Desactivado' : 'Desinstalado'}</span><div class="actions">${removed ? action('Recuperar', 'restore') : (mod.state === 'active' ? action('Desactivar', 'disable') : action('Activar', 'enable')) + action('Desinstalar', 'uninstall', 'quiet danger')}</div></li>`;
  };
  return `${title}<div class="panel account-strip"><div class="file-strip">${icon('folder')}<span class="mono ellipsis" title="${esc(state.mods.root)}">${esc(state.mods.root)}</span></div><div class="actions">${button('Actualizar lista', { action: 'mods:refresh', glyph: 'refresh', css: 'small quiet' })}</div></div>${state.mods.globalDisabled ? `<div class="inline-note">${icon('info')}<span>La carga de mods está desactivada en la configuración del juego.</span>${button('Habilitar carga', { action: 'mods:enable-all', css: 'small' })}</div>` : ''}<div class="panel"><div class="bar"><div class="tabs" aria-label="Estado del mod">${tab('Biblioteca', 'mod-state', 'installed', ui.modState)}${tab('Desinstalados', 'mod-state', 'removed', ui.modState)}</div><div class="actions">${install}</div></div><ul class="data-list">${items.length ? items.map(row).join('') : `<li class="placeholder-row">${removed ? 'Aquí podrás recuperar los mods desinstalados.' : 'La biblioteca está vacía. Instala un mod para empezar.'}</li>`}</ul></div>`;
}

function settings() {
  const catalog = state.catalog;
  const livePanel = web ? '' : `<section class="panel panel-pad controls-card live-settings"><h2>Panel en vivo</h2><p>Abre la superposición encima de la partida. También puedes mostrarla u ocultarla con <kbd>Ctrl + Mayús + F10</kbd>.</p><div class="actions">${liveButton()}</div></section>`;
  const subtitle = web ? 'Catálogo del juego y archivos abiertos en el navegador.' : 'Panel en vivo, catálogo y archivos locales de Auralis NMS.';
  return `${pageHeading('Configuración', subtitle)}${livePanel}
  <div class="settings-grid"><div class="panel panel-pad controls-card"><h2>Catálogo del juego</h2><div class="file-strip"><strong>Versión ${esc(catalog.game)}</strong><span class="format">${fmtNumber(catalog.rewards.length)} recompensas</span></div><p>${esc(catalog.origin)}. Importa un catálogo Auralis o una tabla <span class="mono">Rewards.json</span> después de actualizar el juego.</p><form id="catalog-form"><div class="form-grid">${field('Versión para Rewards.json', 'version', catalog.game, { extra: 'placeholder="7.16" pattern="[0-9]{1,2}\\.[0-9]{1,2}(\\.[0-9]{1,2})?" required' })}</div><div class="actions form-submit"><button class="button primary" type="submit">${icon('upload')}Importar catálogo</button>${button('Restaurar catálogo incluido', { action: 'catalog:reset', css: 'quiet', glyph: 'refresh' })}</div></form><div class="actions">${button('Ver parches de Hello Games', { action: 'resource:open', data: { id: 'patches' }, css: 'text', glyph: 'corner' })}</div></div>
  ${web ? '<div class="panel panel-pad controls-card"><h2>Tus archivos</h2><p>Se procesan en este navegador. Puedes descargar el original desde el Hangar y guardar una copia de tu edición en JSON.</p><div class="actions"><a class="button quiet" href="https://github.com/OscarD0823/auralis-nms/releases/latest" target="_blank" rel="noopener noreferrer">Descargar para Windows</a><a class="button text" href="./NOTICE.md">Créditos</a></div></div>' : `<div class="panel panel-pad controls-card"><h2>Archivos y respaldos</h2><p>Auralis respalda los perfiles recientes y el perfil de Steam único al iniciar. También crea un respaldo al abrir un guardado real o aplicar cambios al archivo.</p>${state.backup ? `<span class="flag ok">${icon('check')}Último respaldo · ${state.backup.count} ${state.backup.count === 1 ? 'archivo' : 'archivos'} · ${esc(fmtDate(Date.parse(state.backup.created)))}</span>` : ''}<div class="actions">${button('Crear respaldo', { action: 'save:backup-now', glyph: 'save' })}${button('Abrir respaldos', { action: 'save:backups', glyph: 'folder', css: 'quiet' })}${button('Twitch y la Anomalía', { action: 'resource:open', data: { id: 'twitch' }, glyph: 'corner', css: 'text' })}</div></div>`}</div>`;
}

function renderStatus() {
  const dirty = state.slot?.dirty || state.account?.dirty;
  const connected = state.slot || state.account || state.mods;
  const text = dirty ? 'Hay cambios en el borrador' : state.slot?.demo || state.account?.demo ? 'Demostración' : connected ? (web ? 'Edición local en el navegador' : 'Espacio local conectado') : 'Sin guardado abierto';
  const dot = dirty ? 'pending' : connected ? 'connected' : '';
  statusbar.innerHTML = `<span data-live><i class="dot ${dot}"></i>${text}</span><span class="status-version">Catálogo ${esc(state.catalog.game)} <span aria-hidden="true">·</span> v${esc(state.appVersion)} <span aria-hidden="true">·</span> OscarD0823</span>`;
}

function render() {
  const top = ui.route === 'rewards' ? 'account' : state.slot ? 'slot' : 'account';
  const open = button('Abrir archivo', { action: 'open:file', glyph: 'folder', css: web ? 'primary' : 'quiet' });
  const save = state[top] ? button(web ? 'Descargar JSON' : 'Exportar JSON', { action: 'save:copy', data: { kind: top }, glyph: 'download' }) : '';
  toolbar.innerHTML = (web ? '' : button('En vivo', { action: 'live:open', glyph: 'live', css: 'primary' })) + open + save;
  const select = `<select class="field section-select" id="section-select" aria-label="Ir a una sección">${sections.flatMap(([, items]) => items.map((id) => option(id, routes[id][0], ui.route))).join('')}</select>`;
  navigation.innerHTML = select + sections.map(([title, items]) => `<div class="nav-group"><div class="nav-label">${title}</div>${items.map((id) => `<button type="button" class="nav-item" data-nav="${id}" ${ui.route === id ? 'aria-current="page"' : ''}>${icon(routes[id][1])}${routes[id][0]}</button>`).join('')}</div>`).join('');
  const active = state.slot ?? state.account;
  sidebarBottom.innerHTML = `<div class="profile-card">${icon('file')}<div><strong>${esc(active?.filename ?? 'Perfil local')}</strong><small>${esc(active?.demo ? 'Datos de ejemplo' : active ? active.format : 'Sin archivos abiertos')}</small></div></div>`;
  renderPage();
  renderStatus();
}

let displayedRoute;
function renderPage() {
  const lists = '.item-picker, .part-picker';
  const positions = displayedRoute === ui.route ? [...workspace.querySelectorAll(lists)].map((list) => list.scrollTop) : [];
  const scroll = workspace.scrollTop;
  const views = { home: overview, rewards, ships, corvettes, freighter, frigates, settlements, technology: technologies, modules: techModules, seeds: seedBank, mods: modHome, settings };
  workspace.innerHTML = `<div class="page">${views[ui.route]()}</div>`;
  workspace.scrollTop = scroll;
  workspace.querySelectorAll(lists).forEach((list, index) => { list.scrollTop = positions[index] ?? 0; });
  displayedRoute = ui.route;
}

function navigate(route) {
  ui.route = route;
  if (!state) return;
  workspace.scrollTop = 0;
  render();
  workspace.focus({ preventScroll: true });
}

document.addEventListener('click', (event) => {
  const target = event.target.closest('button[data-action], button[data-ui], button[data-nav]');
  if (!target || target.disabled || !state || pending) return;
  const data = JSON.parse(target.dataset.payload || '{}');
  if (target.dataset.nav && Object.hasOwn(routes, target.dataset.nav)) {
    navigate(target.dataset.nav);
  } else if (target.dataset.action) {
    void run(target.dataset.action, data);
  } else {
    const local = target.dataset.ui;
    if (local === 'reward') { ui.reward = data.id; ui.page = 0; ui.rewardSearch = ''; }
    if (local === 'reward-page') ui.page += data.delta;
    if (local === 'ship') ui.ship = data.id;
    if (local === 'rare-jump') { document.querySelector('#rare-design')?.focus(); return; }
    if (local === 'archive-jump') { document.querySelector('#archived-ships')?.scrollIntoView({ block: 'start' }); return; }
    if (local === 'settlement') ui.settlement = data.id;
    if (local === 'open-inventory') { ui.inventory = data.id; navigate('technology'); return; }
    if (local === 'corvette') { ui.corvette = data.id; ui.part = null; ui.partSearch = ''; }
    if (local === 'part') ui.part = data.id;
    if (local === 'frigate') ui.frigate = data.id;
    if (local === 'mod-state') ui.modState = data.id;
    if (local === 'module') ui.module = data.id;
    if (local === 'freighter-modules') { ui.moduleGroup = 'freighter'; ui.module = ''; ui.moduleSearch = ''; navigate('modules'); return; }
    if (local === 'seed-entry') ui.seedEntry = data.id;
    if (local === 'seed-new') ui.seedEntry = '';
    if (local === 'seed-metric') {
      const metrics = document.querySelector('#seed-metrics');
      if (metrics && metrics.children.length < 20) metrics.insertAdjacentHTML('beforeend', statInputs());
      return;
    }
    if (local === 'module-compare') {
      const sameFamily = ui.compare.family.toUpperCase() === data.family;
      ui.compare = { family: data.family, left: String(data.seed), right: sameFamily ? ui.compare.right : '', source: ui.compare.source };
      navigate('seeds');
      document.querySelector('#compare-panel')?.scrollIntoView({ block: 'nearest' });
      return;
    }
    renderPage();
    if (target.hasAttribute('aria-pressed')) {
      const refreshed = [...workspace.querySelectorAll('button[data-ui][aria-pressed="true"]')]
        .find((button) => button.dataset.ui === local && button.dataset.payload === target.dataset.payload);
      refreshed?.focus({ preventScroll: true });
    }
  }
});

document.addEventListener('input', (event) => {
  if (event.target.id === 'module-search') {
    ui.moduleSearch = event.target.value;
    const list = document.querySelector('#module-list');
    list.innerHTML = modulePicker();
    list.scrollTop = 0;
  }
  if (event.target.id === 'tech-search') {
    ui.techSearch = event.target.value;
    document.querySelector('#blueprint-results').innerHTML = blueprintResults();
  }
  if (event.target.id === 'reward-search') {
    ui.rewardSearch = event.target.value;
    ui.page = 0;
    document.querySelector('#reward-results').innerHTML = rewardResults();
  }
  if (event.target.id === 'part-search') {
    ui.partSearch = event.target.value;
    const corvette = state.corvettes.find((entry) => entry.index === ui.corvette);
    const catalog = new Map(state.catalog.corvetteParts.map((entry) => [entry.id, entry]));
    document.querySelector('#part-list').innerHTML = partList(corvette, catalog);
  }
});

document.addEventListener('change', (event) => {
  if (event.target.id === 'section-select') { navigate(event.target.value); document.querySelector('#section-select')?.focus(); }
  if (event.target.id === 'rare-design') { ui.rareDesign = event.target.value; renderPage(); document.querySelector('#rare-design')?.focus(); }
  if (event.target.id === 'tech-group') { ui.techGroup = event.target.value; renderPage(); document.querySelector('#tech-group')?.focus(); }
  if (event.target.id === 'tech-inventory') { ui.inventory = event.target.value; renderPage(); document.querySelector('#tech-inventory')?.focus(); }
  if (event.target.id === 'reward-expedition') { ui.expedition = event.target.value; ui.page = 0; renderPage(); }
  if (event.target.id === 'save-context') void run('context:select', { id: event.target.value });
  if (event.target.id === 'module-group') { ui.moduleGroup = event.target.value; ui.module = ''; renderPage(); }
  if (event.target.id === 'bank-family') { ui.seedFamily = event.target.value; renderPage(); }
  if (event.target.id === 'module-saved-seed' && event.target.value !== '') document.querySelector('#module-form [name="seed"]').value = event.target.value;
  if (event.target.name === 'family' && event.target.form?.id === 'compare-form') {
    const datalist = document.querySelector('#compare-seeds');
    const matching = state.seeds.filter((row) => row.family === event.target.value.trim().replace(/^\^/, '').toUpperCase());
    datalist.innerHTML = matching.map((row) => `<option value="${row.seed}" label="${esc(row.label || row.key)}"></option>`).join('');
  }
});

document.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || pending) return;
  const data = new FormData(form);
  const statsBonus = () => Object.fromEntries([...data.entries()].filter(([key]) => key.startsWith('bonus.')).map(([key, value]) => [key.slice(6), Number(value)]));
  if (form.id === 'ship-form') {
    const parts = Object.fromEntries([...data.entries()].filter(([key]) => key.startsWith('part.')).map(([key, value]) => [key.slice(5), value]));
    void run('ship:update', { index: ui.ship, name: data.get('name'), grade: data.get('grade'), seed: data.get('seed'), preset: data.get('preset') || undefined, parts, stats: statsBonus() });
  } else if (form.id === 'rare-ship-form') {
    const donor = data.get('donor');
    if (donor != null && donor !== '') {
      const action = event.submitter?.value === 'apply' ? 'ship:apply-design' : 'ship:add-rare';
      void run(action, { id: data.get('rare-design'), donor: Number(donor) });
    }
  } else if (form.id === 'settlement-form') {
    const values = Object.fromEntries([...data.entries()].map(([key, value]) => [key, Number(value)]));
    void run('settlement:update', { index: ui.settlement, values });
  } else if (form.id === 'freighter-form') {
    void run('freighter:update', { name: data.get('name'), grade: data.get('grade'), seed: data.get('seed'), homeSeed: data.get('homeSeed'), stats: statsBonus() });
  } else if (form.id === 'part-form') {
    const position = data.getAll('position').map(Number);
    void run('corvette:update', { index: ui.corvette, partIndex: ui.part, part: data.get('part'), position: position.length ? position : undefined });
  } else if (form.id === 'frigate-form') {
    const traits = data.getAll('trait');
    const stats = data.getAll('stat').map(Number);
    const history = Object.fromEntries(['expeditions', 'successes', 'failures'].filter((key) => data.has(key)).map((key) => [key, Number(data.get(key))]));
    void run('frigate:update', { index: ui.frigate, name: data.get('name'), grade: data.get('grade'), seed: data.get('seed'), traits: traits.length ? traits : undefined, stats: stats.length ? stats : undefined, ...history });
  } else if (form.id === 'catalog-form') {
    void run('catalog:import', { version: data.get('version') });
  } else if (form.id === 'module-form') {
    const module = state.modules.find((entry) => entry.key === ui.module);
    if (module) void run('module:update', { key: module.key, id: module.id, seed: data.get('seed') });
  } else if (form.id === 'seed-form') {
    const values = data.getAll('metric-value');
    const units = data.getAll('metric-unit');
    const goals = data.getAll('metric-goal');
    const stats = data.getAll('metric').flatMap((label, index) => label || values[index] ? [{ label, value: values[index] === '' ? null : Number(values[index]), unit: units[index], goal: goals[index] }] : []);
    const family = data.get('family').trim().replace(/^\^/, '').toUpperCase();
    const seed = Number(data.get('seed'));
    const editKey = form.elements.family.readOnly ? ui.seedEntry : '';
    ui.seedEntry = `${family}#${seed}`;
    void run('seed:save', { family, seed, editKey, label: data.get('label'), game: data.get('game'), notes: data.get('notes'), stats });
  } else if (form.id === 'compare-form') {
    ui.compare = { family: data.get('family').trim().replace(/^\^/, '').toUpperCase(), left: String(Number(data.get('left'))), right: String(Number(data.get('right'))), source: data.get('source') };
    void run('seed:compare', ui.compare);
  }
});

window.auralis.onRoute((route) => {
  if (Object.hasOwn(routes, route)) navigate(route);
});

document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'o') {
    event.preventDefault();
    void run('open:file');
  }
});

if (web) {
  document.addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    const target = event.target.closest('.local-drop');
    if (target) target.classList.add('dragging');
  });
  document.addEventListener('dragleave', (event) => {
    const target = event.target.closest('.local-drop');
    if (target && !target.contains(event.relatedTarget)) target.classList.remove('dragging');
  });
  document.addEventListener('drop', (event) => {
    if (!event.dataTransfer?.files.length) return;
    event.preventDefault();
    workspace.querySelector('.dragging')?.classList.remove('dragging');
    void run('open:drop', { files: Array.from(event.dataTransfer.files) });
  });
}

void run('state');
