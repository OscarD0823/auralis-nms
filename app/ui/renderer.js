'use strict';

const workspace = document.querySelector('#workspace');
const toolbar = document.querySelector('#top-actions');
const navigation = document.querySelector('#navigation');
const sidebarBottom = document.querySelector('#sidebar-bottom');
const statusbar = document.querySelector('#status');
const notice = document.querySelector('#notice');
const ui = {
  route: 'home', reward: 'twitch', expedition: '', rewardSearch: '', page: 0,
  ship: null, corvette: null, part: null, partSearch: '', frigate: null, modState: 'installed',
};
const routes = {
  home: ['Hangar', 'home'], rewards: ['Recompensas', 'gift'], ships: ['Naves', 'ship'],
  corvettes: ['Corbetas', 'blocks'], frigates: ['Fragatas', 'fleet'], mods: ['Mods', 'package'], settings: ['Configuración', 'settings'],
};
const icons = {
  home: '<path d="m3 10 9-7 9 7v10H3z"/><path d="M8 20v-7h8v7"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9M12 8v13M12 8H8a2.5 2.5 0 1 1 2.5-2.5L12 8Zm0 0h4a2.5 2.5 0 1 0-2.5-2.5L12 8Z"/>',
  ship: '<path d="m12 2 4 10 5 5v3l-9-3-9 3v-3l5-5 4-10Z"/><path d="M12 8v4m-2 9 2-2 2 2"/>',
  blocks: '<path d="m12 2 9 5v10l-9 5-9-5V7l9-5Z"/><path d="m3 7 9 5 9-5m-9 5v10M7.5 4.5l9 5"/>',
  fleet: '<path d="m12 3 4 9-4-2-4 2 4-9Zm-7 8 4 9-4-2-4 2 4-9Zm14 0 4 9-4-2-4 2 4-9Z"/>',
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
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
};
let state;
let pending = false;
let noticeTimer;

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const icon = (name, className = '') => `<svg class="icon ${className}" viewBox="0 0 24 24" aria-hidden="true">${icons[name] ?? ''}</svg>`;
const payload = (body = {}) => esc(JSON.stringify(body));
const plain = (id) => id?.replace(/^\^/, '') ?? '';
const fmtNumber = (value) => new Intl.NumberFormat('es').format(value);
const fmtDate = (value) => new Intl.DateTimeFormat('es', { dateStyle: 'short', timeStyle: 'short' }).format(value);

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
    ['corvettes', state.slot ? `${state.corvettes.length} diseños guardados` : 'Módulos y planos'],
    ['mods', state.mods ? `${installedCount()} instalados` : 'Instalar y desinstalar'],
  ];
  const files = [state.slot, state.account].filter(Boolean);
  return `<div class="hero"><div class="hero-content"><div class="eyebrow">No Man’s Sky</div><h1>Hangar</h1><p>Tu partida, tu flota y tus mods en un mismo espacio.</p><div class="actions">${button('Abrir guardado', { action: 'open:file', glyph: 'folder', css: 'primary' })}${button(demoLoaded ? 'Ver la flota de ejemplo' : 'Ver demostración', demoLoaded ? { nav: 'ships', css: 'quiet' } : { action: 'open:demo', css: 'quiet' })}</div></div></div>
    <div class="section-head"><h2>Espacio de trabajo</h2>${button('Ver fragatas', { nav: 'frigates', glyph: 'arrow', css: 'text small' })}</div>
    <div class="tiles">${cards.map(([id, caption]) => `<button type="button" class="tile" data-nav="${id}">${icon(routes[id][1])}<span class="tile-arrow">${icon('corner')}</span><strong>${routes[id][0]}</strong><small>${esc(caption)}</small></button>`).join('')}</div>
    <div class="section-head"><h2>Archivos</h2></div><div class="panel file-panel"><div class="file-panel-stack">${files.length ? files.map((file) => `<strong title="${esc(file.filename)}">${esc(file.filename)} ${file.dirty ? '<span class="flag pending">· Borrador</span>' : ''}</strong>`).join('') : '<strong>Elige un perfil o abre una copia local</strong><span class="muted">Partidas de PC y cuentas en formato HG o JSON</span>'}</div><div class="actions">${button('Buscar perfiles', { action: 'discover:local', glyph: 'search', css: 'small' })}${button('Elegir carpeta', { action: 'discover:folder', glyph: 'folder', css: 'small quiet' })}${button('Abrir cuenta', { action: 'open:file', data: { purpose: 'account' }, css: 'small quiet' })}</div></div>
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
  return `${pageHeading('Recompensas', 'Twitch Drops y recompensas de expediciones reclamables en el juego.', open)}
    ${fileStrip('account') || `<div class="inline-note">${icon('info')}<span>Abre <span class="mono">accountdata.hg</span> o un JSON de cuenta para añadir recompensas a un borrador.</span></div>`}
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
  const query = ui.rewardSearch.trim().toLowerCase();
  const matches = state.catalog.rewards.filter((entry) => entry.kind === kind && (kind !== 'expedition' || !ui.expedition || entry.expedition === Number(ui.expedition)) && `${entry.name} ${entry.id}`.toLowerCase().includes(query));
  const size = 25;
  const pages = Math.max(1, Math.ceil(matches.length / size));
  ui.page = Math.min(ui.page, pages - 1);
  const items = matches.slice(ui.page * size, (ui.page + 1) * size);
  return `<ul class="data-list">${items.length ? items.map((entry) => {
    const earned = taken.has(plain(entry.id));
    const phase = entry.expedition ? `Expedición ${entry.expedition}${entry.stage > 0 ? ` · Fase ${entry.stage}` : ''} · ` : '';
    return `<li class="data-row"><div><strong title="${esc(entry.name)}">${esc(entry.name)}</strong><small>${esc(phase)}<span class="mono">${esc(plain(entry.id))}</span></small></div><span class="flag ${earned ? 'ok' : ''}">${earned ? icon('check') + 'Desbloqueada' : state.account ? 'Pendiente' : ''}</span>${button('Desbloquear', { action: 'reward:unlock', data: { kind, id: entry.id }, css: 'small quiet', disabled: earned || !state.rewardLists[kind] })}</li>`;
  }).join('') : '<li class="placeholder-row">No hay recompensas que coincidan.</li>'}</ul>
  <div class="bar footer-bar"><span class="state-dim">${fmtNumber(matches.length)} resultados · Página ${ui.page + 1} de ${pages}</span><div class="actions">${button('Anterior', { local: 'reward-page', data: { delta: -1 }, css: 'small quiet', disabled: ui.page === 0 })}${button('Siguiente', { local: 'reward-page', data: { delta: 1 }, css: 'small quiet', disabled: ui.page + 1 >= pages })}</div></div>`;
}

function openSlot() {
  return button('Abrir partida', { action: 'open:file', data: { purpose: 'slot' }, glyph: 'folder', css: state.slot ? '' : 'primary' });
}

function pick(label, meta, selected, group, id, trailing = '') {
  return `<button type="button" class="picker-row" aria-pressed="${selected}" data-ui="${group}" data-payload="${payload({ id })}"><span class="picker-copy"><strong>${esc(label)}</strong><small>${esc(meta)}</small></span>${trailing || icon('chevron')}</button>`;
}

function selected(rows, key) {
  const current = rows.find((item) => item.index === ui[key]) ?? rows[0];
  ui[key] = current?.index ?? null;
  return current;
}

function ships() {
  const title = pageHeading('Naves', 'Edita la apariencia de una nave existente, cambia su semilla o reemplaza piezas compatibles.', openSlot());
  const ship = selected(state.ships, 'ship');
  if (!ship) return title + fileStrip('slot') + empty('ship', state.slot ? 'Este guardado no tiene naves disponibles' : 'Abre una partida para ver tus naves', 'El editor usa las naves que aparecen en la ranura seleccionada.', openSlot());
  const compatible = state.catalog.seeds.filter((entry) => entry.scene === ship.scene);
  const parts = ship.slots.map((slot) => `<label>${esc(slot.label)}<select class="field" name="part.${esc(slot.id)}">${option('', 'Conservar pieza actual', slot.selected)}${slot.items.map((item) => option(item.id, item.id, slot.selected)).join('')}</select></label>`).join('');
  const shipList = state.ships.map((row) => pick(row.name || `${row.family} ${row.index + 1}`, row.family, row.index === ship.index, 'ship', row.index, row.grade ? `<span class="grade">${esc(row.grade)}</span>` : '')).join('');
  return `${title}${fileStrip('slot')}<div class="split"><div class="panel"><div class="panel-header"><h2>Hangar</h2><span class="dim">${state.ships.length}</span></div><div class="item-picker">${shipList}</div></div>
    <form class="panel panel-pad" id="ship-form"><div class="editor-title"><h2>${esc(ship.name || ship.family)}</h2><p class="mono dim">${esc(ship.scene)}</p></div><div class="form-grid">${field('Nombre', 'name', ship.name, { extra: 'maxlength="60"' })}${ship.grade ? `<label>Clase<select class="field" name="grade">${['C', 'B', 'A', 'S'].map((grade) => option(grade, grade, ship.grade)).join('')}</select></label>` : ''}${ship.seed && ship.family !== 'Corbeta' ? field('Semilla de apariencia', 'seed', ship.seed, { cls: 'span', extra: 'pattern="0[xX][0-9A-Fa-f]{1,16}" required' }) : ''}</div>
    ${ship.family === 'Corbeta' ? `<div class="form-section"><p class="muted tiny">La estructura de esta nave se edita en el taller de corbetas.</p><div class="form-submit">${button('Abrir corbetas', { nav: 'corvettes', glyph: 'blocks', css: 'small' })}</div></div>` : ''}
    ${parts ? `<div class="form-section"><h3>Piezas de fabricación</h3><div class="form-grid three">${parts}</div></div>` : ''}
    <div class="form-section"><h3>Diseños de naves raras</h3>${compatible.length ? `<div class="form-grid"><label>Usar un diseño de esta familia<select class="field" name="preset">${option('', 'Mantener la semilla', '')}${compatible.map((entry) => option(entry.id, entry.name, '')).join('')}</select></label></div>` : '<p class="muted tiny">Los diseños incluidos se aplican a una nave Exótica. Busca otras semillas por modelo e introdúcelas en el campo de apariencia.</p>'}<div class="form-submit">${button('Consultar semillas', { action: 'resource:open', data: { id: 'seeds' }, glyph: 'corner', css: 'small quiet' })}</div></div>
    <div class="actions form-submit"><button class="button primary" type="submit">${icon('check')}Actualizar borrador</button></div></form></div>`;
}

function partList(corvette, catalog) {
  const filter = ui.partSearch.trim().toLowerCase();
  const items = corvette.parts.filter((part) => `${part.part} ${catalog.get(plain(part.part))?.name ?? ''}`.toLowerCase().includes(filter));
  return items.map((part) => pick(catalog.get(plain(part.part))?.name ?? (part.part || `Pieza ${part.id + 1}`), `${part.id + 1} · ${plain(part.part)}`, part.id === ui.part, 'part', part.id)).join('') || '<div class="placeholder-row">No hay piezas que coincidan.</div>';
}

function corvettes() {
  const title = pageHeading('Corbetas', 'Edita módulos y coordenadas de la corbeta o transfiere su diseño a otra corbeta existente.', openSlot());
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

function frigates() {
  const title = pageHeading('Fragatas', 'Consulta y edita los datos de las fragatas de tu carguero.', openSlot());
  const frigate = selected(state.frigates, 'frigate');
  if (!frigate) return title + fileStrip('slot') + empty('fleet', state.slot ? 'Esta partida no tiene fragatas' : 'Abre una partida con una flota', 'Las fragatas reclutadas aparecerán aquí.', openSlot());
  const label = { Combat: 'Combate', Exploration: 'Exploración', Mining: 'Industria', Trade: 'Comercio', Support: 'Apoyo' };
  const items = state.frigates.map((row) => pick(row.name || `Fragata ${row.index + 1}`, label[row.kind] ?? row.kind, row.index === frigate.index, 'frigate', row.index)).join('');
  const traits = frigate.traits.map((id, position) => field(`Rasgo ${position + 1}`, 'trait', id, { extra: 'maxlength="65"' })).join('');
  const editable = frigate.stats.length > 0 && frigate.stats.every((value) => value !== null);
  const stats = editable ? frigate.stats.map((value, position) => field(`Estadística ${position + 1}`, 'stat', value, { type: 'number', extra: 'step="1" required' })).join('') : '';
  return `${title}${fileStrip('slot')}<div class="split"><div class="panel"><div class="panel-header"><h2>Flota</h2><span class="dim">${state.frigates.length}</span></div><div class="item-picker">${items}</div></div><form class="panel panel-pad" id="frigate-form"><div class="editor-title"><h2>${esc(frigate.name || `Fragata ${frigate.index + 1}`)}</h2><p class="muted tiny">${esc([label[frigate.kind] ?? frigate.kind, frigate.race, frigate.expeditions == null ? '' : `${frigate.expeditions} expediciones de flota`].filter(Boolean).join(' · '))}</p></div><div class="form-grid">${field('Nombre', 'name', frigate.name, { extra: 'maxlength="60"' })}${frigate.seed ? field('Semilla de aspecto', 'seed', frigate.seed, { extra: 'required pattern="0[xX][0-9A-Fa-f]{1,16}"' }) : ''}</div>${traits ? `<div class="form-section"><h3>Rasgos guardados</h3><div class="form-grid three">${traits}</div></div>` : ''}${stats ? `<div class="form-section"><h3>Estadísticas base</h3><div class="form-grid three">${stats}</div></div>` : ''}<div class="actions form-submit"><button class="button primary" type="submit">${icon('check')}Actualizar borrador</button></div></form></div>`;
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
  return `${pageHeading('Configuración', 'Catálogo de contenido y archivos locales de Auralis NMS.')}
  <div class="settings-grid"><div class="panel panel-pad controls-card"><h2>Catálogo del juego</h2><div class="file-strip"><strong>Versión ${esc(catalog.game)}</strong><span class="format">${fmtNumber(catalog.rewards.length)} recompensas</span></div><p>${esc(catalog.origin)}. Importa un catálogo Auralis o una tabla <span class="mono">Rewards.json</span> después de actualizar el juego.</p><form id="catalog-form"><div class="form-grid">${field('Versión para Rewards.json', 'version', catalog.game, { extra: 'placeholder="7.16" pattern="[0-9]{1,2}\\.[0-9]{1,2}(\\.[0-9]{1,2})?" required' })}</div><div class="actions form-submit"><button class="button primary" type="submit">${icon('upload')}Importar catálogo</button>${button('Restaurar catálogo incluido', { action: 'catalog:reset', css: 'quiet', glyph: 'refresh' })}</div></form><div class="actions">${button('Ver parches de Hello Games', { action: 'resource:open', data: { id: 'patches' }, css: 'text', glyph: 'corner' })}</div></div>
  <div class="panel panel-pad controls-card"><h2>Archivos y respaldos</h2><p>Los guardados HG comprimidos se pueden abrir y exportar como JSON. Al aplicar cambios a un origen compatible, se guarda una copia de respaldo.</p><div class="actions">${button('Abrir respaldos', { action: 'save:backups', glyph: 'folder', css: 'quiet' })}</div></div></div>`;
}

function renderStatus() {
  const dirty = state.slot?.dirty || state.account?.dirty;
  const connected = state.slot || state.account || state.mods;
  const text = dirty ? 'Hay cambios en el borrador' : state.slot?.demo || state.account?.demo ? 'Demostración' : connected ? 'Espacio local conectado' : 'Sin guardado abierto';
  const dot = dirty ? 'pending' : connected ? 'connected' : '';
  statusbar.innerHTML = `<span data-live><i class="dot ${dot}"></i>${text}</span><span>Catálogo ${esc(state.catalog.game)} <span aria-hidden="true">·</span> v${esc(state.appVersion)} <span aria-hidden="true">·</span> OscarD0823</span>`;
}

function render() {
  const top = ui.route === 'rewards' ? 'account' : state.slot ? 'slot' : 'account';
  toolbar.innerHTML = `${button('Abrir archivo', { action: 'open:file', glyph: 'folder', css: 'quiet' })}${state[top] ? button('Exportar JSON', { action: 'save:copy', data: { kind: top }, glyph: 'download' }) : ''}`;
  navigation.innerHTML = [['Editor', ['home', 'rewards', 'ships', 'corvettes', 'frigates']], ['Herramientas', ['mods', 'settings']]].map(([title, items]) => `<div class="nav-group"><div class="nav-label">${title}</div>${items.map((id) => `<button type="button" class="nav-item" data-nav="${id}" ${ui.route === id ? 'aria-current="page"' : ''}>${icon(routes[id][1])}${routes[id][0]}</button>`).join('')}</div>`).join('');
  const active = state.slot ?? state.account;
  sidebarBottom.innerHTML = `<div class="profile-card">${icon('file')}<div><strong>${esc(active?.filename ?? 'Perfil local')}</strong><small>${esc(active?.demo ? 'Datos de ejemplo' : active ? active.format : 'Sin archivos abiertos')}</small></div></div>`;
  const scroll = workspace.scrollTop;
  const views = { home: overview, rewards, ships, corvettes, frigates, mods: modHome, settings };
  workspace.innerHTML = `<div class="page">${views[ui.route]()}</div>`;
  workspace.scrollTop = scroll;
  renderStatus();
}

document.addEventListener('click', (event) => {
  const target = event.target.closest('button[data-action], button[data-ui], button[data-nav]');
  if (!target || target.disabled || !state || pending) return;
  const data = JSON.parse(target.dataset.payload || '{}');
  if (target.dataset.nav && Object.hasOwn(routes, target.dataset.nav)) {
    ui.route = target.dataset.nav;
    workspace.scrollTop = 0;
    render();
    workspace.focus({ preventScroll: true });
  } else if (target.dataset.action) {
    void run(target.dataset.action, data);
  } else {
    const local = target.dataset.ui;
    if (local === 'reward') { ui.reward = data.id; ui.page = 0; ui.rewardSearch = ''; }
    if (local === 'reward-page') ui.page += data.delta;
    if (local === 'ship') ui.ship = data.id;
    if (local === 'corvette') { ui.corvette = data.id; ui.part = null; ui.partSearch = ''; }
    if (local === 'part') ui.part = data.id;
    if (local === 'frigate') ui.frigate = data.id;
    if (local === 'mod-state') ui.modState = data.id;
    render();
    if (local === 'part') document.querySelector('.part-picker [aria-pressed="true"]')?.focus({ preventScroll: true });
  }
});

document.addEventListener('input', (event) => {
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
  if (event.target.id === 'reward-expedition') { ui.expedition = event.target.value; ui.page = 0; render(); }
  if (event.target.id === 'save-context') void run('context:select', { id: event.target.value });
});

document.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || pending) return;
  const data = new FormData(form);
  if (form.id === 'ship-form') {
    const parts = Object.fromEntries([...data.entries()].filter(([key]) => key.startsWith('part.')).map(([key, value]) => [key.slice(5), value]));
    void run('ship:update', { index: ui.ship, name: data.get('name'), grade: data.get('grade'), seed: data.get('seed'), preset: data.get('preset') || undefined, parts });
  } else if (form.id === 'part-form') {
    const position = data.getAll('position').map(Number);
    void run('corvette:update', { index: ui.corvette, partIndex: ui.part, part: data.get('part'), position: position.length ? position : undefined });
  } else if (form.id === 'frigate-form') {
    const traits = data.getAll('trait');
    const stats = data.getAll('stat').map(Number);
    void run('frigate:update', { index: ui.frigate, name: data.get('name'), seed: data.get('seed'), traits: traits.length ? traits : undefined, stats: stats.length ? stats : undefined });
  } else if (form.id === 'catalog-form') {
    void run('catalog:import', { version: data.get('version') });
  }
});

void run('state');
