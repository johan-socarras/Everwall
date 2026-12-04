'use strict';
// Everwall's settings window. It asks the app for its state (invoke) and
// draws it; every change is saved at once, with no Save button. Opened in an
// ordinary browser (no Tauri) it uses sample data, so it can be reviewed.
// Every visible text comes in both languages: tr('español', 'English').

const TAURI = window.__TAURI__;
const invoke = TAURI ? TAURI.core.invoke : demoInvoke;
const listen = TAURI ? TAURI.event.listen : async () => {};

// index.html is written in English; translateStatic() switches it to Spanish.
let LANG = 'en';
const tr = (es, en) => (LANG === 'en' ? en : es);

const EVERY = () => [
  ['5', tr('Cada 5 minutos', 'Every 5 minutes')],
  ['15', tr('Cada 15 minutos', 'Every 15 minutes')],
  ['30', tr('Cada 30 minutos', 'Every 30 minutes')],
  ['60', tr('Cada hora', 'Every hour')],
  ['180', tr('Cada 3 horas', 'Every 3 hours')],
  ['360', tr('Cada 6 horas', 'Every 6 hours')],
  ['daily', tr('Una vez al día', 'Once a day')],
  ['start', tr('Sólo al encender la PC', 'Only when the PC starts')],
  ['manual', tr('Sólo cuando yo lo pida', 'Only when I ask')],
];
const FIT = () => ({
  auto: tr('Automática (recomendada)', 'Automatic (recommended)'),
  fill: tr('Llenar la pantalla (recorta)', 'Fill the screen (crops)'),
  blur: tr('Imagen entera con fondo difuminado', 'Whole image on a blurred background'),
  triptych: tr('Tríptico: tres imágenes juntas', 'Triptych: three images together'),
});
const FIT_HELP = () => ({
  auto: tr('Cada imagen se coloca según su forma: si encaja, llena la pantalla; si tiene la otra forma, se juntan tres en un tríptico (verticales lado a lado en una pantalla ancha, horizontales apiladas en una vertical).',
    'Each image is placed by its shape: if it fits, it fills the screen; if it has the other shape, three go together in a triptych (portraits side by side on a wide screen, landscapes stacked on a tall one).'),
  fill: tr('Elige imágenes con la misma forma que la pantalla y las recorta lo justo para llenarla.',
    'Picks images with the same shape as the screen and crops just enough to fill it.'),
  blur: tr('Siempre la imagen entera, sin recortar, sobre una copia difuminada de sí misma.',
    'Always the whole image, uncropped, over a blurred copy of itself.'),
  triptych: tr('Siempre tres imágenes de la otra forma: verticales lado a lado en una pantalla ancha, horizontales apiladas en una vertical.',
    'Always three images of the other shape: portraits side by side on a wide screen, landscapes stacked on a tall one.'),
});
const LAYOUT = () => ({
  fill: tr('Pantalla completa', 'Full screen'),
  blur: tr('Entera, con difuminado', 'Whole, blurred behind'),
  triptych: tr('Tríptico', 'Triptych'),
});
const SLOT = () => ({ morning: tr('mañana', 'morning'), afternoon: tr('tarde', 'afternoon'), night: tr('noche', 'night') });
const SLOTS = ['morning', 'afternoon', 'night'];
// GNOME already uses Ctrl + Alt + Shift + arrows, and it does not tell apps
// where the mouse is: on Linux the shortcuts act on the main screen.
const LINUX = () => S && S.system === 'linux';
const KEYS = () => (LINUX() ? 'Super + Ctrl + Alt' : tr('Ctrl + Alt + Mayús', 'Ctrl + Alt + Shift'));
const HOTKEYS = () => {
  const keys = KEYS();
  return [
    [`${keys} + →`, LINUX()
      ? tr('Siguiente fondo en la pantalla principal', 'Next wallpaper on the main screen')
      : tr('Siguiente fondo en la pantalla del ratón', 'Next wallpaper on the screen under the mouse')],
    [`${keys} + ←`, tr('Volver al fondo anterior en esa pantalla', 'Back to the previous wallpaper on that screen')],
    [`${keys} + ↑`, tr('Marcar como favorito (con tres imágenes, abre la ventana para elegir)', 'Mark as favourite (with three images, opens the window to choose)')],
    [`${keys} + ↓`, tr('No volver a mostrarlo (con tres imágenes, abre la ventana para elegir)', 'Never show it again (with three images, opens the window to choose)')],
  ];
};

let S = null;
let view = 'screens';
let selScreen = null;
let selColl = null;
const previews = new Map();
const counts = new Map();

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'svg') el.innerHTML = v;
    // property by property: the window's CSP blocks style attributes
    else if (k === 'style') {
      for (const rule of v.split(';')) {
        const colon = rule.indexOf(':');
        if (colon > 0) el.style.setProperty(rule.slice(0, colon).trim(), rule.slice(colon + 1).trim());
      }
    }
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
const $ = (id) => document.getElementById(id);
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const base = (p) => p.split(/[\\/]/).pop();
const hour12 = (hr) => `${hr % 12 || 12}:00 ${hr < 12 ? tr('a. m.', 'AM') : tr('p. m.', 'PM')}`;

const ICON = {
  hide: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M3 3l18 18"/><path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a16 16 0 0 1-2.6 3.2M6.1 7.6C4.1 9.1 3 12 3 12s4 6 9 6a8.7 8.7 0 0 0 4-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  folder: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
};

/** The texts written in index.html carry their Spanish in data-es. */
function translateStatic() {
  document.documentElement.lang = LANG;
  for (const el of document.querySelectorAll('[data-es]')) {
    if (!el.dataset.en) el.dataset.en = el.textContent;
    el.textContent = LANG === 'en' ? el.dataset.en : el.dataset.es;
  }
  for (const el of document.querySelectorAll('[data-title-es]')) {
    if (!el.dataset.titleEn) el.dataset.titleEn = el.title;
    el.title = LANG === 'en' ? el.dataset.titleEn : el.dataset.titleEs;
  }
}

function toast(message) {
  const t = $('toast');
  t.textContent = message;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 2800);
}

// The app sends each collection's name in the window's language (label): the
// names Everwall gave itself are kept in English and translated there.
const displayName = (c) => c.label || c.name;

function collName(id) {
  if (id === 'favorites') return `★ ${S.favorites_label}`;
  const c = S.collections.find((x) => x.id === id);
  return c ? displayName(c) : id;
}

function position(p) {
  const n = S.screens.length;
  const i = S.screens.indexOf(p);
  if (n === 2) return [tr('izquierda', 'left'), tr('derecha', 'right')][i];
  if (n === 3) return [tr('izquierda', 'left'), tr('centro', 'centre'), tr('derecha', 'right')][i];
  return n > 1 ? tr(`${i + 1}.ª desde la izquierda`, `#${i + 1} from the left`) : '';
}

// Two identical monitors share a name; their position tells them apart.
function fullName(p) {
  const twins = S.screens.filter((q) => q.name === p.name).length > 1;
  return twins ? `${p.name} (${position(p)})` : p.name;
}

const describe = (p) => `${p.w}×${p.h} · ${p.w >= p.h ? tr('horizontal', 'landscape') : tr('vertical', 'portrait')}${p.primary ? tr(' · principal', ' · main') : ''}`;

let refreshTimer = null;
function refreshSoon() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(refresh, 120);
}

async function refresh() {
  S = await invoke('state');
  if (S.general.language !== LANG) {
    LANG = S.general.language === 'en' ? 'en' : 'es';
    translateStatic();
  }
  if (S.focus) {
    selScreen = S.focus;
    show('screens');
  }
  if (!S.screens.some((p) => p.id === selScreen)) {
    selScreen = (S.screens.find((p) => p.primary) || S.screens[0] || {}).id;
  }
  if (selColl !== 'favorites' && !S.collections.some((c) => c.id === selColl)) {
    selColl = S.collections[0] && S.collections[0].id;
  }
  renderFoot();
  renderScreens();
  renderCollections();
  renderGeneral();
  renderAbout();
}

function renderFoot() {
  const state = S.busy
    ? ['busy', tr('Preparando fondo…', 'Preparing wallpaper…')]
    : S.paused ? ['paused', tr('En pausa', 'Paused')] : ['', tr('Cambiando solo', 'Changing on its own')];
  $('status').replaceChildren(
    h('span', { class: 'pill' }, h('span', { class: `dot ${state[0]}` }), state[1]),
    h('span', {}, `${tr('Ahora', 'Now')}: ${SLOT()[S.slot]}`),
    h('span', {}, `${S.favorites} ${S.favorites === 1 ? tr('favorito', 'favourite') : tr('favoritos', 'favourites')}`),
  );
  $('pause').checked = S.paused;
}

/* ---------- Screens ---------- */

function renderScreens() {
  const error = $('error');
  error.hidden = !S.error;
  error.textContent = S.error || '';
  renderMap();
  renderDetail();
}

function renderMap() {
  const map = $('map');
  const ps = S ? S.screens : [];
  if (!ps.length) {
    map.style.width = map.style.height = '';
    map.replaceChildren(h('p', { class: 'muted' }, tr('Buscando pantallas…', 'Looking for screens…')));
    return;
  }
  const minX = Math.min(...ps.map((p) => p.x));
  const minY = Math.min(...ps.map((p) => p.y));
  const width = Math.max(...ps.map((p) => p.x + p.w)) - minX;
  const height = Math.max(...ps.map((p) => p.y + p.h)) - minY;
  const room = map.parentElement.clientWidth - 44;
  const k = Math.min((room > 0 ? room : 700) / width, 240 / height);
  const gap = 6;
  map.style.width = `${width * k}px`;
  map.style.height = `${height * k}px`;
  map.replaceChildren(...ps.map((p) => {
    const el = h('div', {
      class: `mon${p.id === selScreen ? ' sel' : ''}`,
      title: `${fullName(p)} · ${describe(p)}`,
      onclick: () => { selScreen = p.id; renderScreens(); },
    },
    p.current && p.current.mini ? h('img', { src: p.current.mini, alt: '' }) : h('div', { class: 'empty' }),
    p.primary ? h('span', { class: 'badge' }, tr('Principal', 'Main')) : null,
    h('span', { class: 'tag' }, fullName(p)));
    Object.assign(el.style, {
      left: `${(p.x - minX) * k + gap / 2}px`,
      top: `${(p.y - minY) * k + gap / 2}px`,
      width: `${p.w * k - gap}px`,
      height: `${p.h * k - gap}px`,
    });
    return el;
  }));
}

function collectionOptions(value) {
  return [
    ...S.collections.map((c) => h('option', { value: c.id, selected: c.id === value }, displayName(c))),
    h('option', { value: 'favorites', selected: value === 'favorites' }, collName('favorites')),
  ];
}

function switchRow(text, checked, onchange, help) {
  return h('label', { class: 'row', style: 'cursor:pointer' },
    h('div', {}, h('div', {}, text), help ? h('div', { class: 'muted small' }, help) : null),
    h('span', { class: 'switch' }, h('input', { type: 'checkbox', checked, onchange: (e) => onchange(e.target.checked) }), h('span')));
}

function renderDetail() {
  const box = $('detail');
  const p = S.screens.find((q) => q.id === selScreen);
  if (!p) {
    box.replaceChildren();
    return;
  }
  const a = { ...p.settings };
  const save = async () => {
    await invoke('save_screen', { id: p.id, settings: a });
    refreshSoon();
  };
  const select = (key, options) => h('select', { onchange: (e) => { a[key] = e.target.value; save(); } }, options);
  const fit = FIT();
  const help = FIT_HELP();

  const settings = h('div', { class: 'card' },
    h('div', { class: 'card-head' }, h('h2', {}, fullName(p)), h('span', { class: 'muted small' }, describe(p))),
    switchRow(tr('Distintas según la hora del día', 'Different by time of day'), a.by_time, (on) => { a.by_time = on; save(); },
      tr('Mañana, tarde y noche con su propia colección. Las horas se cambian en General.',
        'Morning, afternoon and night each with their own collection. The hours are set in General.')),
    a.by_time
      ? h('div', { class: 'slots' }, SLOTS.map((s) => h('div', { class: 'field' },
        h('label', {}, `${cap(SLOT()[s])} (${hour12(S.general[`${s}_from`])})`), select(s, collectionOptions(a[s])))))
      : h('div', { class: 'field' }, h('label', {}, tr('Imágenes de', 'Images from')), select('collection', collectionOptions(a.collection))),
    h('div', { class: 'field' }, h('label', {}, tr('Cambiar', 'Change')),
      select('every', EVERY().map(([v, t]) => h('option', { value: v, selected: v === a.every }, t)))),
    h('div', { class: 'field' }, h('label', {}, tr('Colocación', 'Placement')),
      select('fit', Object.entries(fit).map(([v, t]) => h('option', { value: v, selected: v === a.fit }, t))),
      h('p', { class: 'muted small' }, help[a.fit] || '')),
  );

  const current = p.current;
  const source = collName(a.by_time ? a[S.slot] : a.collection);
  const now = h('div', { class: 'card' },
    h('div', { class: 'card-head' }, h('h2', {}, tr('Ahora en pantalla', 'On screen now')),
      current ? h('span', { class: 'layout-name' }, LAYOUT()[current.layout]) : null),
    current
      ? h('div', { class: 'sources' }, current.sources.map(sourceRow))
      : h('p', { class: 'muted' }, S.busy
        ? tr('Preparando el primer fondo…', 'Preparing the first wallpaper…')
        : tr('Todavía no tiene fondo de Everwall.', 'No wallpaper from Everwall yet.')),
    h('div', { class: 'buttons' },
      h('button', { class: 'btn', disabled: !p.back, onclick: () => act('previous', { id: p.id }) }, tr('← Anterior', '← Previous')),
      h('button', { class: 'btn primary', onclick: () => act('next', { id: p.id }) }, tr('Siguiente →', 'Next →'))),
    h('p', { class: 'muted small' }, LINUX()
      ? tr(`De «${source}». ${KEYS()} + → pasa al siguiente en la pantalla principal.`,
        `From “${source}”. ${KEYS()} + → moves to the next one on the main screen.`)
      : tr(`De «${source}». Con el ratón sobre esta pantalla, ${KEYS()} + → pasa al siguiente.`,
        `From “${source}”. With the mouse on this screen, ${KEYS()} + → moves to the next one.`)),
  );
  box.replaceChildren(settings, now);
}

function sourceRow(f) {
  const img = h('img', { class: 'thumb', alt: '' });
  loadPreview(f.path, img);
  return h('div', { class: 'source' },
    img,
    h('div', { class: 'name', title: f.path }, f.name),
    h('div', { class: 'acts' },
      h('button', {
        class: `btn ghost icon star${f.favorite ? ' on' : ''}`,
        title: f.favorite ? tr('Quitar de favoritos', 'Remove from favourites') : tr('Marcar como favorito', 'Mark as favourite'),
        onclick: async () => {
          await invoke('favorite', { path: f.path, on: !f.favorite });
          toast(f.favorite ? tr('Quitada de favoritos', 'Removed from favourites') : tr('Añadida a favoritos', 'Added to favourites'));
          refresh();
        },
      }, f.favorite ? '★' : '☆'),
      h('button', {
        class: 'btn ghost icon', title: tr('No volver a mostrarla', 'Never show it again'), svg: ICON.hide,
        onclick: async () => {
          await invoke('hide', { path: f.path });
          toast(tr('No volverá a salir. Se puede recuperar en General.', 'It will not show again. You can bring it back in General.'));
          refreshSoon();
        },
      }),
      h('button', { class: 'btn ghost icon', title: tr('Ver en su carpeta', 'Show in its folder'), svg: ICON.folder, onclick: () => invoke('reveal', { path: f.path }) }),
    ));
}

async function loadPreview(path, img) {
  if (previews.has(path)) {
    img.src = previews.get(path);
    return;
  }
  const url = await invoke('thumbnail', { path });
  if (url) {
    previews.set(path, url);
    img.src = url;
  }
}

async function act(command, args) {
  await invoke(command, args);
  refreshSoon();
}

/* ---------- Collections ---------- */

function renderCollections() {
  const item = (id, name) => {
    const n = counts.get(id);
    if (!counts.has(id)) loadCount(id);
    return h('button', {
      class: `list-item${id === selColl ? ' sel' : ''}`,
      onclick: () => { selColl = id; renderCollections(); },
    }, h('span', {}, name), h('span', { class: 'count' }, n ? String(n.total) : ''));
  };
  $('collection-list').replaceChildren(
    ...S.collections.map((c) => item(c.id, displayName(c))),
    h('hr'),
    item('favorites', collName('favorites')),
  );
  renderEditor();
}

async function loadCount(id) {
  counts.set(id, null);
  const n = await invoke('count', { id });
  counts.set(id, n);
  if (view === 'collections') renderCollections();
}

function stats(id) {
  const n = counts.get(id);
  const stat = (v, label) => h('div', { class: 'stat' }, h('b', {}, v == null ? '…' : String(v)), h('span', {}, label));
  return h('div', { class: 'stats' },
    stat(n && n.total, tr('imágenes', 'images')),
    stat(n && n.portrait, tr('verticales', 'portrait')),
    stat(n && n.landscape, tr('horizontales', 'landscape')));
}

function usedBy(id) {
  const uses = (a) => a.collection === id || (a.by_time && SLOTS.some((s) => a[s] === id));
  const names = S.screens.filter((p) => uses(p.settings)).map(fullName);
  return h('p', { class: 'muted small' }, names.length
    ? tr(`La usa: ${names.join(', ')}.`, `Used by: ${names.join(', ')}.`)
    : tr('Ninguna pantalla la usa ahora.', 'No screen uses it right now.'));
}

function confirmButton(label, question, onYes, cls) {
  const wrap = h('span', { class: 'buttons' });
  const first = h('button', {
    class: cls || 'btn',
    onclick: () => wrap.replaceChildren(
      h('span', { class: 'muted', style: 'align-self:center' }, question),
      h('button', { class: 'btn danger', onclick: onYes }, tr('Sí', 'Yes')),
      h('button', { class: 'btn', onclick: () => wrap.replaceChildren(first) }, 'No')),
  }, label);
  wrap.append(first);
  return wrap;
}

function renderEditor() {
  const box = $('collection-editor');
  const typing = document.activeElement && box.contains(document.activeElement) && document.activeElement.type === 'text';
  if (typing) return;
  if (selColl === 'favorites') {
    box.replaceChildren(
      h('h2', {}, collName('favorites')),
      h('p', { class: 'muted' }, tr(
        'Las imágenes marcadas con la estrella. Una pantalla puede sacar sus fondos de aquí como de cualquier colección, y en las demás colecciones salen tres veces más a menudo.',
        'The images marked with the star. A screen can take its wallpapers from here like from any collection, and in the other collections they come up three times as often.')),
      stats('favorites'), usedBy('favorites'));
    return;
  }
  const c = S.collections.find((x) => x.id === selColl);
  if (!c) {
    box.replaceChildren(h('p', { class: 'muted' }, tr('Elige una colección.', 'Pick a collection.')));
    return;
  }
  const draft = JSON.parse(JSON.stringify(c));
  const save = async (recount) => {
    await invoke('save_collection', { collection: draft });
    if (recount) counts.delete(draft.id);
    await refresh();
  };
  let nameTimer = null;
  box.replaceChildren(
    h('div', { class: 'field' }, h('label', {}, tr('Nombre', 'Name')),
      h('input', {
        type: 'text', value: displayName(c), maxlength: '60',
        oninput: (e) => {
          // an empty box keeps the name it had: a collection needs one
          draft.name = e.target.value.trim() || c.name;
          clearTimeout(nameTimer);
          nameTimer = setTimeout(() => invoke('save_collection', { collection: draft }), 400);
        },
        onblur: (e) => {
          clearTimeout(nameTimer);
          if (draft.name !== c.name) save(false);
          else e.target.value = displayName(c);
        },
        onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
      })),
    h('div', { class: 'field' }, h('span', { class: 'label' }, tr('Carpetas', 'Folders')),
      draft.folders.length
        ? h('div', { class: 'folders' }, draft.folders.map((f, i) => h('div', { class: 'folder' },
          h('div', { style: 'flex:1;min-width:0' }, h('div', {}, base(f) || f), h('div', { class: 'muted small name', title: f }, f)),
          h('button', { class: 'btn ghost icon', title: tr('Quitar esta carpeta', 'Remove this folder'), onclick: () => { draft.folders.splice(i, 1); save(true); } }, '✕'))))
        : h('p', { class: 'muted' }, tr('Todavía no tiene carpetas.', 'No folders yet.')),
      h('div', { class: 'buttons' }, h('button', {
        class: 'btn',
        onclick: async () => {
          const folder = await invoke('pick_folder');
          if (folder && !draft.folders.includes(folder)) {
            draft.folders.push(folder);
            save(true);
          }
        },
      }, tr('Añadir carpeta…', 'Add folder…')))),
    switchRow(tr('Incluir las subcarpetas', 'Include subfolders'), c.recursive, (on) => { draft.recursive = on; save(true); }),
    stats(c.id),
    usedBy(c.id),
    S.collections.length > 1
      ? confirmButton(tr('Borrar colección', 'Delete collection'),
        tr(`¿Borrar «${displayName(c)}»? Las imágenes no se tocan.`, `Delete “${displayName(c)}”? The images are not touched.`),
        async () => {
          try {
            await invoke('delete_collection', { id: c.id });
            counts.delete(c.id);
            selColl = null;
            await refresh();
          } catch (e) {
            toast(String(e));
          }
        }, 'btn danger')
      : null,
  );
}

/* ---------- General ---------- */

function renderGeneral() {
  const g = { ...S.general };
  const save = async () => {
    await invoke('save_general', { general: g });
    refreshSoon();
  };
  const slot = SLOT();
  const hourSelect = (key) => h('select', {
    onchange: (e) => {
      const next = { ...g, [key]: Number(e.target.value) };
      if (!(next.morning_from < next.afternoon_from && next.afternoon_from < next.night_from)) {
        toast(tr('Tienen que ir en orden: mañana, tarde y noche.', 'They have to go in order: morning, afternoon, night.'));
        e.target.value = g[key];
        return;
      }
      g[key] = next[key];
      save();
    },
  }, Array.from({ length: 24 }, (_, i) => h('option', { value: String(i), selected: i === g[key] }, hour12(i))));

  $('general').replaceChildren(
    h('div', { class: 'card' }, h('h2', {}, tr('Idioma', 'Language')),
      h('label', { class: 'row' },
        h('div', {}, h('div', {}, tr('Idioma de Everwall', 'Everwall language')),
          h('div', { class: 'muted small' }, tr('La ventana, el menú del icono junto al reloj y los avisos.', 'The window, the menu of the icon by the clock and the messages.'))),
        h('select', {
          style: 'max-width:200px',
          onchange: (e) => { g.language = e.target.value; save(); },
        },
        h('option', { value: 'es', selected: g.language !== 'en' }, 'Español'),
        h('option', { value: 'en', selected: g.language === 'en' }, 'English')))),
    h('div', { class: 'card' }, h('h2', {}, tr('Funcionamiento', 'Behaviour')),
      switchRow(LINUX() ? tr('Arrancar al iniciar sesión', 'Start when I log in') : tr('Arrancar con Windows', 'Start with Windows'), g.start_with_system, (on) => { g.start_with_system = on; save(); },
        tr('Everwall se queda junto al reloj y cambia los fondos aunque esta ventana esté cerrada.',
          'Everwall stays by the clock and changes wallpapers even with this window closed.')),
      switchRow(tr('Esperar si hay un juego o un vídeo a pantalla completa', 'Wait while a game or video is full screen'), g.pause_fullscreen, (on) => { g.pause_fullscreen = on; save(); },
        LINUX()
          ? tr('GNOME no avisa de la pantalla completa: el cambio espera mientras algo pida no apagar la pantalla. Los navegadores lo piden mientras suena un vídeo, y algunas apps todo el rato; por eso viene apagado.',
            'GNOME does not say what is full screen: the change waits while something asks to keep the screen on. Browsers ask while a video plays, and some apps ask all the time, so it starts off.')
          : tr('El cambio se hace al salir de la pantalla completa.', 'The change happens when full screen ends.'))),
    updatesCard(),
    h('div', { class: 'card' }, h('h2', {}, tr('Color de acento', 'Accent colour')),
      LINUX()
        ? switchRow(tr('Tomar el color de acento de GNOME del fondo', 'Take the GNOME accent colour from the wallpaper'), g.accent, (on) => { g.accent = on; save(); },
          tr('GNOME tiene nueve colores de acento: usa el más parecido al color más vivo del fondo. Al apagarlo vuelve el color que tenías.',
            'GNOME has nine accent colours: it uses the one closest to the most vivid colour of the wallpaper. Turning it off brings back the colour you had.'))
        : switchRow(tr('Tomar el color de acento de Windows del fondo', 'Take the Windows accent colour from the wallpaper'), g.accent, (on) => { g.accent = on; save(); },
          tr('Usa el color más vivo del fondo. Al apagarlo vuelve el color que tenías. Cada cambio de color hace que Windows repinte todas las ventanas durante uno o dos minutos, por eso no cambia con cada fondo.',
            'Uses the most vivid colour of the wallpaper. Turning it off brings back the colour you had. Each colour change makes Windows repaint every window for a minute or two, so it does not change with every wallpaper.')),
      g.accent ? h('label', { class: 'row' }, h('span', {}, tr('Del fondo de', 'From the wallpaper of')),
        h('select', { style: 'max-width:280px', onchange: (e) => { g.accent_screen = e.target.value; save(); } },
          h('option', { value: '', selected: !g.accent_screen }, tr('La pantalla principal', 'The main screen')),
          S.screens.map((p) => h('option', { value: p.id, selected: g.accent_screen === p.id }, fullName(p))))) : null,
      g.accent ? h('label', { class: 'row' }, h('span', {}, tr('Cambiar el color como mucho', 'Change the colour at most')),
        h('select', { style: 'max-width:280px', onchange: (e) => { g.accent_every = Number(e.target.value); save(); } },
          [[1, tr('Cada hora', 'Every hour')], [3, tr('Cada 3 horas', 'Every 3 hours')], [6, tr('Cada 6 horas', 'Every 6 hours')], [24, tr('Una vez al día', 'Once a day')]]
            .map(([v, t]) => h('option', { value: String(v), selected: v === g.accent_every }, t)))) : null),
    h('div', { class: 'card' }, h('h2', {}, tr('Horas del día', 'Times of day')),
      h('p', { class: 'muted small' }, tr(
        `Para las pantallas con fondos distintos según la hora. Ahora es de ${slot[S.slot]}.`,
        `For screens with different wallpapers by time of day. It is ${slot[S.slot]} now.`)),
      h('div', { class: 'slots' }, SLOTS.map((s) => h('div', { class: 'field' },
        h('label', {}, tr(`${cap(slot[s])} desde`, `${cap(slot[s])} from`)), hourSelect(`${s}_from`))))),
    h('div', { class: 'card' }, h('h2', {}, tr('Atajos de teclado', 'Keyboard shortcuts')),
      h('p', { class: 'muted small' }, LINUX()
        ? tr('Funcionan en cualquier momento, sobre la pantalla principal: GNOME no dice a las apps dónde está el ratón. Están en Configuración › Teclado › Atajos personalizados.',
          'They work at any time, on the main screen: GNOME does not tell apps where the mouse is. They are in Settings › Keyboard › Custom Shortcuts.')
        : tr('Funcionan en cualquier momento, sobre la pantalla donde está el ratón.',
          'They work at any time, on the screen where the mouse is.')),
      h('div', { class: 'keys' }, HOTKEYS().map(([keys, what], i) => [
        h('kbd', {}, keys), h('span', {}, what),
        S.hotkeys[i]
          ? h('span', { class: 'ok' }, tr('Activo', 'Active'))
          : h('span', { class: 'bad' }, tr('Lo usa otra app', 'Taken by another app')),
      ]))),
    h('div', { class: 'card' }, h('h2', {}, tr(`Imágenes ocultas (${S.hidden.length})`, `Hidden images (${S.hidden.length})`)),
      S.hidden.length
        ? h('div', { class: 'hidden-list' }, S.hidden.map((r) => h('div', { class: 'row' },
          h('span', { class: 'name', title: r }, base(r)),
          h('button', {
            class: 'btn',
            onclick: async () => {
              await invoke('unhide', { path: r });
              toast(tr('Vuelve a salir en sus colecciones.', 'It shows up again in its collections.'));
              refresh();
            },
          }, tr('Volver a mostrar', 'Show again')))))
        : h('p', { class: 'muted' }, tr('Ninguna. Las que ocultes desde Pantallas aparecen aquí.', 'None. The ones you hide from Screens show up here.'))),
    S.original ? h('div', { class: 'card' }, h('h2', {}, tr('Volver a como estaba', 'Back to how it was')),
      h('p', { class: 'muted small' }, tr(
        'Pone en cada pantalla el fondo que tenía antes de Everwall, devuelve tu color de acento y deja Everwall en pausa.',
        'Puts back the wallpaper each screen had before Everwall, restores your accent colour and pauses Everwall.')),
      confirmButton(tr('Poner mis fondos de antes', 'Restore my previous wallpapers'), tr('¿Seguro?', 'Are you sure?'), async () => {
        await invoke('restore_original');
        toast(tr('Hecho. Everwall queda en pausa.', 'Done. Everwall is paused.'));
        refreshSoon();
      })) : null,
  );
}

/* ---------- About ---------- */

// Asked once, the first time the page is shown: the version and both license
// texts, which the app carries inside it. null when the app does not answer.
let about;
let openLicense = null;

async function loadAbout() {
  if (about !== undefined) return;
  about = null;
  try {
    about = await invoke('about');
  } catch {
    about = null;
  }
  renderAbout();
}

function renderAbout() {
  const version = $('about-version');
  version.textContent = about && about.version ? `${tr('Versión', 'Version')} ${about.version}` : '';
  version.hidden = !version.textContent;
  for (const b of document.querySelectorAll('[data-license]')) b.setAttribute('aria-pressed', String(b.dataset.license === openLicense));
  // replaced only when another text opens, so a refresh keeps the scroll and the selection
  const box = $('license-text');
  const text = (about && openLicense && about[openLicense]) || '';
  if (box.dataset.shows !== (text ? openLicense : '')) {
    box.textContent = text;
    box.dataset.shows = text ? openLicense : '';
    box.scrollTop = 0;
  }
  box.hidden = !text;
}

/* ---------- Updates ---------- */
// The work is in src-tauri/src/update/: this part only asks and shows. The
// app itself looks for a new version (a little after it starts, then once a
// day) and puts it in the tray menu; the dialog shows when the window opens,
// or when that menu entry is clicked (the 'update' event). Nothing is
// downloaded unless the person presses "Update now".

let upd = null;          // update_status
let rollback;            // rollback_target: undefined = not asked yet, null = none
let updLine = null;      // what the last "Check now" found, in the window's language
// The app's messages are phrases in English ("could not reach GitHub"):
// shown as a sentence after a lead in the window's language.
const errText = (e) => {
  const t = String((e && e.message) || e).replace(/^Error:\s*/, '');
  return t.charAt(0).toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? '' : '.');
};

const dialogOpen = () => !$('dialog').hidden;
function closeDialog() {
  $('dialog').hidden = true;
  $('dialog').replaceChildren();
}
function openDialog(...kids) {
  $('dialog').replaceChildren(h('div', { class: 'dialog card', role: 'dialog', 'aria-modal': 'true' }, ...kids));
  $('dialog').hidden = false;
  const first = $('dialog').querySelector('textarea, .btn.primary');
  if (first) first.focus();
}

/** What a release brings, from its notes; always as text, never as HTML. */
function notesList(notes) {
  const sections = [
    [tr('Qué arregla', 'What it fixes'), notes.fixed],
    [tr('Qué cambia', 'What changes'), notes.changed],
    [tr('Qué añade', 'What it adds'), notes.added],
  ].filter(([, items]) => items && items.length);
  const intro = (notes.other || []).map((line) => h('p', {}, line));
  if (!sections.length && !intro.length) {
    return [h('p', { class: 'muted' }, tr('Esta versión vino sin notas. Puede que estén en su página.', 'This version came without notes. They may be on its release page.'))];
  }
  return [intro, sections.map(([title, items]) => [h('h3', {}, title), h('ul', {}, items.map((i) => h('li', {}, i)))])];
}

function showUpdate(offer) {
  const v = offer.version;
  const progress = h('p', { class: 'progress small' });
  const buttons = [];
  const busy = (on) => { for (const b of buttons) b.disabled = on; };
  buttons.push(
    h('button', {
      class: 'btn primary',
      onclick: async () => {
        if (!offer.canInstall) {
          invoke('open_release_page', { version: v });
          return;
        }
        busy(true);
        progress.classList.remove('error');
        progress.textContent = tr(`Descargando la ${v} y comprobando su firma…`, `Downloading ${v} and checking its signature…`);
        try {
          // on success Everwall ends here and the new version starts in the tray
          await invoke('install_update', { version: v });
        } catch (e) {
          progress.classList.add('error');
          progress.textContent = `${tr('No se pudo actualizar:', 'Could not update:')} ${errText(e)}`;
          busy(false);
        }
      },
    }, offer.canInstall ? tr('Actualizar ahora', 'Update now') : tr('Abrir la página de la versión', 'Open the release page')),
    h('button', { class: 'btn', onclick: () => { invoke('later_update', { version: v }); closeDialog(); } }, tr('Más tarde', 'Later')),
    h('button', {
      class: 'btn ghost',
      onclick: async () => {
        await invoke('skip_update', { version: v });
        closeDialog();
      },
    }, tr('Saltar esta versión', 'Skip this version')),
  );
  openDialog(
    h('h2', {}, tr(`Everwall ${v} está disponible`, `Everwall ${v} is available`)),
    h('p', { class: 'muted' }, offer.canInstall
      ? tr(`Tienes la ${offer.current}. Al actualizar, Everwall se cierra un momento y vuelve junto al reloj; tus colecciones y ajustes se quedan.`,
        `You have ${offer.current}. Updating closes Everwall for a moment and brings it back by the clock; your collections and settings stay.`)
      : tr(`Tienes la ${offer.current}. Esta copia no está donde se instala Everwall, así que no se cambia sola: descarga la nueva desde su página.`,
        `You have ${offer.current}. This copy is not where Everwall is installed, so it cannot replace itself: download the new one from its page.`)),
    h('div', { class: 'notes' }, notesList(offer.notes || {})),
    progress,
    h('div', { class: 'buttons dialog-buttons' }, buttons),
  );
}

function showRollback(t) {
  const text = h('textarea', { id: 'rb-text', maxlength: '4000', rows: '4' });
  const report = h('input', { type: 'checkbox' });
  let touched = false;
  // writing something ticks the report, unless the person chose otherwise
  text.addEventListener('input', () => { if (!touched) report.checked = text.value.trim() !== ''; });
  report.addEventListener('change', () => { touched = true; });
  const progress = h('p', { class: 'progress small' });
  let body = t.canInstall
    ? tr(`Everwall se cierra, pone la ${t.version} y vuelve junto al reloj. Tus colecciones y ajustes se quedan. `,
      `Everwall closes, puts back ${t.version} and returns by the clock. Your collections and settings stay. `)
    : tr(`Esta copia no se cambia sola: se abre la página de la ${t.version} para descargarla. `,
      `This copy cannot replace itself: the page of ${t.version} opens so you can download it. `);
  body += tr(`No volverá a ofrecerte la ${t.current}; sí la siguiente que salga.`, `It will not offer ${t.current} again; it will offer the next version that comes out.`);
  if (!t.hasUpdates) {
    body += tr(` La ${t.version} no busca actualizaciones: para volver más adelante, instala una versión nueva desde GitHub.`,
      ` Version ${t.version} does not look for updates: to come back later, install a new version from GitHub.`);
  }
  const ok = h('button', {
    class: 'btn primary',
    onclick: async () => {
      const what = report.checked ? text.value : null;
      if (!t.canInstall) {
        if (what !== null) await invoke('report_rollback', { to: t.version, whatFailed: what });
        await invoke('open_release_page', { version: t.version });
        await invoke('skip_update', { version: t.current });
        closeDialog();
        return;
      }
      ok.disabled = true;
      cancel.disabled = true;
      progress.classList.remove('error');
      progress.textContent = tr(`Preparando la ${t.version} y comprobando su firma…`, `Getting ${t.version} and checking its signature…`);
      try {
        // the report opens only once the older package has been checked
        await invoke('roll_back', { to: t.version, report: what });
      } catch (e) {
        progress.classList.add('error');
        progress.textContent = `${tr('No se pudo volver:', 'Could not go back:')} ${errText(e)}`;
        ok.disabled = false;
        cancel.disabled = false;
      }
    },
  }, t.canInstall ? tr(`Volver a la ${t.version}`, `Go back to ${t.version}`) : tr('Abrir la página', 'Open the page'));
  const cancel = h('button', { class: 'btn', onclick: closeDialog }, tr('Cancelar', 'Cancel'));
  openDialog(
    h('h2', {}, tr(`Volver a Everwall ${t.version}`, `Go back to Everwall ${t.version}`)),
    h('p', { class: 'muted' }, body),
    h('div', { class: 'field' },
      h('label', { for: 'rb-text' }, tr(`¿Qué falló en la ${t.current}? (opcional)`, `What went wrong in ${t.current}? (optional)`)),
      text),
    h('label', { class: 'check-row' }, report, h('span', {}, tr('Reportarlo en GitHub', 'Report it on GitHub'))),
    h('p', { class: 'muted small' }, tr(
      'El reporte se abre en tu navegador, en GitHub, con lo que escribiste, las dos versiones y tu sistema (por ejemplo, Windows 11). No se envía nada hasta que pulses «Submit» allí, y para eso hace falta una cuenta de GitHub.',
      'The report opens in your browser, on GitHub, with what you wrote, the two versions and your system (for example, Windows 11). Nothing is sent until you press Submit there, which needs a GitHub account.')),
    progress,
    h('div', { class: 'buttons dialog-buttons' }, ok, cancel),
  );
}

/** Asks the app for a version to offer and shows it. "window": the one
 * already found, unless it was put off; "manual": looks now. */
async function lookForUpdate(reason) {
  const offer = await invoke('check_for_update', { reason });
  if (offer && (reason === 'manual' || !dialogOpen())) showUpdate(offer);
  return offer;
}

/** The status and where "Go back" leads, asked when General first shows. */
async function loadUpdates() {
  try {
    upd = await invoke('update_status');
  } catch {
    upd = null;
  }
  if (rollback === undefined) {
    rollback = null;
    try {
      rollback = await invoke('rollback_target');
    } catch {
      rollback = null;
    }
  }
  if (S) renderGeneral();
}

async function checkNow(button) {
  button.disabled = true;
  updLine = () => tr('Buscando una versión nueva…', 'Looking for a new version…');
  renderGeneral();
  try {
    const offer = await lookForUpdate('manual');
    updLine = () => (offer
      ? tr(`La ${offer.version} está disponible.`, `Version ${offer.version} is available.`)
      : tr('Es la versión más nueva de Everwall.', 'This is the newest version of Everwall.'));
  } catch (e) {
    updLine = () => `${tr('No se pudo buscar:', 'Could not look:')} ${errText(e)}`;
  }
  renderGeneral();
}

function updatesCard() {
  if (!upd) return null;
  return h('div', { class: 'card' }, h('h2', {}, tr('Actualizaciones', 'Updates')),
    h('div', { class: 'row' },
      h('div', {}, h('div', {}, tr(`Versión ${upd.current}`, `Version ${upd.current}`)),
        updLine ? h('div', { class: 'muted small' }, updLine()) : null),
      h('button', { class: 'btn', onclick: (e) => checkNow(e.currentTarget) }, tr('Buscar ahora', 'Check now'))),
    switchRow(tr('Buscar versiones nuevas', 'Look for new versions'), upd.check, async (on) => {
      await invoke('set_update_check', { on });
      upd.check = on;
    }, tr('Una vez al día Everwall pregunta a GitHub por su última versión y, si hay una, lo dice en el menú del icono junto al reloj. No se descarga nada sin que lo pidas.',
      'Once a day Everwall asks GitHub for its latest version and, if there is one, says so in the menu of the icon by the clock. Nothing is downloaded unless you ask.')),
    rollback ? h('div', { class: 'row' },
      h('div', {}, h('div', {}, tr(`Volver a la versión ${rollback.version}`, `Go back to version ${rollback.version}`)),
        h('div', { class: 'muted small' }, tr('Si esta versión te da problemas.', 'If this version gives you trouble.'))),
      h('button', { class: 'btn', onclick: () => showRollback(rollback) }, tr('Volver', 'Go back'))) : null);
}

/** Once, when the window opens: a word about settings put back, and the version waiting, if any. */
async function startUpdates() {
  await loadUpdates();
  if (upd && upd.data) {
    openDialog(
      h('h2', {}, upd.data === 'restored' ? tr('Ajustes repuestos', 'Settings put back') : tr('Ajustes de una versión más nueva', 'Settings from a newer version')),
      h('p', { class: 'muted' }, upd.data === 'restored'
        ? tr('Una versión más nueva de Everwall cambió tus ajustes de una forma que esta no sabe leer, así que se repusieron como estaban antes de instalarla. Lo que cambiaste desde entonces no está.',
          'A newer version of Everwall changed your settings in a way this one cannot read, so they were put back as they were before it was installed. What you changed since then is not in them.')
        : tr('Tus ajustes los guardó una versión más nueva de Everwall y no había copia de antes para reponer. Puede que alguno no funcione en esta versión.',
          'Your settings were saved by a newer version of Everwall and there was no copy from before it to put back. Some of them may not work in this version.')),
      h('div', { class: 'buttons dialog-buttons' }, h('button', { class: 'btn primary', onclick: closeDialog }, 'OK')),
    );
    return;
  }
  lookForUpdate('window').catch(() => {});
}

/* ---------- Start ---------- */

function show(next) {
  view = next;
  for (const b of document.querySelectorAll('.nav-item')) b.classList.toggle('active', b.dataset.view === next);
  for (const s of document.querySelectorAll('.view')) s.hidden = s.id !== `v-${next}`;
  if (next === 'about') loadAbout();
  if (next === 'general' && rollback === undefined) loadUpdates();
  if (!S) return;
  if (next === 'screens') renderMap();
  if (next === 'collections') {
    counts.clear();
    renderCollections();
  }
}

for (const b of document.querySelectorAll('.nav-item')) b.addEventListener('click', () => show(b.dataset.view));
// each button opens its text below them, scrolled into view; pressed again, it closes it
for (const b of document.querySelectorAll('[data-license]')) {
  b.addEventListener('click', () => {
    const key = b.dataset.license;
    if (!about || !about[key]) return;
    openLicense = openLicense === key ? null : key;
    renderAbout();
    if (openLicense) $('license-text').scrollIntoView({ block: 'nearest' });
  });
}
$('pause').addEventListener('change', (e) => act('pause', { on: e.target.checked }));
$('next-all').addEventListener('click', () => act('next', { id: null }));
$('new-collection').addEventListener('click', async () => {
  const c = await invoke('new_collection');
  selColl = c.id;
  await refresh();
  show('collections');
  const input = document.querySelector('#collection-editor input[type=text]');
  if (input) { input.focus(); input.select(); }
});
window.addEventListener('resize', () => { if (S && view === 'screens') renderMap(); });
listen('changed', refreshSoon);
listen('update', () => lookForUpdate('window').catch(() => {}));
// Escape closes a dialog, except while it is changing the version
$('dialog').addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('dialog').querySelector('button:disabled')) closeDialog();
});
listen('focus', (e) => {
  if (e.payload) selScreen = e.payload;
  show('screens');
  refresh();
});
refresh().then(startUpdates);

/* ---------- Sample data (only outside the app) ---------- */

function demoInvoke(command, args) {
  const D = demoInvoke.data || (demoInvoke.data = demoData());
  const done = (value = null) => Promise.resolve(value);
  switch (command) {
    case 'state': {
      // what the app does: its own names follow the language until renamed
      const state = JSON.parse(JSON.stringify(D));
      const en = state.general.language === 'en';
      for (const c of state.collections) c.label = c.names && c.name === c.names[1] ? c.names[en ? 1 : 0] : c.name;
      state.favorites_label = en ? 'Favourites' : 'Favoritos';
      return done(state);
    }
    case 'count': return done({ total: 95, portrait: 57, landscape: 38 });
    case 'thumbnail': return done(demoGradient(52, 72, 3));
    case 'save_screen': D.screens.find((p) => p.id === args.id).settings = args.settings; return done();
    case 'save_general': D.general = args.general; return done();
    case 'pause': D.paused = args.on; return done();
    case 'new_collection': {
      const c = { id: `c${D.collections.length + 1}`, name: 'New collection', names: ['Colección nueva', 'New collection'], folders: [], recursive: true };
      D.collections.push(c);
      return done(c);
    }
    case 'save_collection': {
      const i = D.collections.findIndex((c) => c.id === args.collection.id);
      D.collections[i] = { ...args.collection, names: D.collections[i].names };
      return done();
    }
    case 'delete_collection': D.collections = D.collections.filter((c) => c.id !== args.id); return done();
    case 'favorite':
      for (const p of D.screens) for (const f of (p.current ? p.current.sources : [])) if (f.path === args.path) f.favorite = args.on;
      return done();
    case 'update_status': return done({ current: '1.0.2', canInstall: true, check: D.updateCheck !== false, data: null });
    case 'set_update_check': D.updateCheck = args.on; return done();
    case 'check_for_update': return done(args.reason === 'manual' || !D.updateSkipped ? {
      version: '1.0.3', current: '1.0.2', canInstall: true,
      notes: { fixed: ['A wallpaper that stayed black after waking the PC'], changed: ['The tray menu is shorter'], added: ['Updates from inside the app'], other: [] },
    } : null);
    case 'skip_update': D.updateSkipped = true; return done();
    case 'rollback_target': return done({ version: '1.0.1', current: '1.0.2', canInstall: true, hasUpdates: false });
    case 'install_update': case 'roll_back': return Promise.reject('could not reach GitHub (sample: nothing is installed outside the app)');
    case 'about': return done({
      version: '0.0.0',
      license: 'GNU GENERAL PUBLIC LICENSE\nVersion 3, 29 June 2007\n\n(Sample: the app shows the whole of LICENSE here.)',
      third_party: '(Sample: the app shows the whole of THIRD-PARTY-LICENSES.txt here.)',
    });
    default: return done();
  }
}

function demoGradient(w, h, seed) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, `hsl(${seed * 47 % 360} 55% 45%)`);
  g.addColorStop(1, `hsl(${(seed * 47 + 80) % 360} 60% 25%)`);
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  return c.toDataURL();
}

function demoData() {
  const folder = 'C:\\Users\\me\\Pictures\\Wallpapers';
  const settings = (collection, fit) => ({ collection, by_time: false, morning: 'all', afternoon: 'all', night: 'all', every: '30', fit });
  const source = (n, fav) => ({ path: `${folder}\\3\\wallpaper-${n}.jpg`, name: `wallpaper-${n}.jpg`, favorite: fav });
  return {
    screens: [
      { id: 'p', name: 'Dell P2422H', x: -1080, y: -420, w: 1080, h: 1920, primary: false, settings: settings('c3', 'auto'), back: true,
        current: { layout: 'fill', sources: [source(7, true)], mini: demoGradient(90, 160, 1) } },
      { id: 'a', name: 'Dell P2422H', x: 0, y: 0, w: 1920, h: 1080, primary: true, settings: settings('all', 'auto'), back: false,
        current: { layout: 'triptych', sources: [source(1, false), source(2, true), source(3, false)], mini: demoGradient(192, 108, 2) } },
      { id: 'b', name: 'Dell P2422H', x: 1920, y: 0, w: 1920, h: 1080, primary: false, settings: settings('c1', 'blur'), back: true,
        current: { layout: 'blur', sources: [source(9, false)], mini: demoGradient(192, 108, 4) } },
    ],
    collections: [
      { id: 'all', name: 'All my wallpapers', names: ['Todos mis fondos', 'All my wallpapers'], folders: [folder], recursive: true },
      ...[1, 2, 3].map((n) => ({ id: `c${n}`, name: `Folder ${n}`, names: [`Carpeta ${n}`, `Folder ${n}`], folders: [`${folder}\\${n}`], recursive: true })),
    ],
    general: { start_with_system: true, pause_fullscreen: true, accent: true, accent_screen: '', accent_every: 3, morning_from: 6, afternoon_from: 12, night_from: 19,
      language: new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'es' },
    hotkeys: [true, true, true, true],
    hidden: [],
    favorites: 2,
    paused: false,
    error: null,
    busy: false,
    focus: null,
    slot: 'night',
    original: true,
    system: new URLSearchParams(location.search).get('os') === 'linux' ? 'linux' : 'windows',
  };
}
