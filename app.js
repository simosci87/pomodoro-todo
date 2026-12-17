'use strict';

const KEY = 'pomodoro-todo';
const DEFAULTS = { plan: 20, focus: 25, short: 5, long: 15, every: 4, total: 4 };
const MIN = 60000;

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const plural = (n) => `${n} ${n === 1 ? 'pomodoro' : 'pomodori'}`;
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clampEst = (n) => Math.min(20, Math.max(1, Math.round(Number(n)) || 1));

/* ---------- Stato ----------
   phase: home | plan | focus | break | close | done
   timer: { total, endsAt } se scorre, { total, left } se in pausa
   Il tempo si ricava sempre da endsAt, così resta giusto anche se la scheda
   è in secondo piano o viene ricaricata. */
function emptyState() {
  return { phase: 'home', settings: { ...DEFAULTS }, tasks: [], currentId: null, timer: null, session: null, draft: null, history: [] };
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (!saved || !Array.isArray(saved.tasks)) return emptyState();
    return { ...emptyState(), ...saved, settings: { ...DEFAULTS, ...saved.settings } };
  } catch {
    return emptyState();
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    $('#live').textContent = 'Il browser non permette di salvare i dati.';
  }
}

let state = load();

const openTasks = () => state.tasks.filter((t) => !t.done);
const currentTask = () => state.tasks.find((t) => t.id === state.currentId);
const inSession = () => ['focus', 'break', 'close'].includes(state.phase);

/* ---------- Timer ---------- */
const startTimer = (minutes, from = Date.now()) => ({ total: minutes * MIN, endsAt: from + minutes * MIN });

function timeLeft() {
  const t = state.timer;
  if (!t) return 0;
  return Math.max(0, t.endsAt ? t.endsAt - Date.now() : t.left);
}

function togglePause() {
  const t = state.timer;
  state.timer = t.endsAt
    ? { total: t.total, left: timeLeft() }
    : { total: t.total, endsAt: Date.now() + t.left };
}

/* ---------- Passaggi di fase ---------- */
function startPlan() {
  state.tasks = openTasks();
  state.phase = 'plan';
  state.currentId = state.tasks[0]?.id ?? null;
  state.timer = startTimer(state.settings.plan);
}

function startSession() {
  if (!currentTask()) return;
  state.session = { startedAt: Date.now(), settings: { ...state.settings }, completed: 0, log: [] };
  startFocus();
}

function startFocus() {
  state.phase = 'focus';
  state.draft = null;
  state.timer = startTimer(state.session.settings.focus);
}

function finishFocus(at = Date.now()) {
  const s = state.session;
  s.completed += 1;
  currentTask().spent += 1;
  state.draft = { done: false, nextId: state.currentId, note: '' };
  if (s.completed >= s.settings.total) {
    state.phase = 'close';
    state.timer = null;
  } else {
    state.phase = 'break';
    state.timer = startTimer(isLong(s.settings, s.completed) ? s.settings.long : s.settings.short, at);
  }
}

const isLong = (settings, n) => n % settings.every === 0;

function nextOptions() {
  return openTasks().filter((t) => !(state.draft.done && t.id === state.currentId));
}

function nextId() {
  const options = nextOptions();
  return (options.find((t) => t.id === state.draft.nextId) ?? options[0])?.id ?? null;
}

function saveReflection() {
  const task = currentTask();
  task.done = state.draft.done;
  state.session.log.push({ title: task.title, done: task.done, note: state.draft.note.trim() });
}

function nextPomodoro() {
  const id = nextId();
  if (!id) return;
  saveReflection();
  state.currentId = id;
  startFocus();
}

function endSession() {
  if (state.draft) saveReflection();
  const { startedAt, settings, log } = state.session;
  if (log.length) state.history.unshift({ startedAt, total: settings.total, log });
  state.phase = log.length ? 'done' : 'home';
  state.session = state.draft = state.timer = null;
}

/* ---------- Viste ---------- */
const clock = () => '<p class="clock" id="clock" role="timer"></p>';

const pauseButton = () =>
  `<button type="button" id="pause" data-action="pause">${state.timer.endsAt ? 'Metti in pausa' : 'Riprendi'}</button>`;

const addForm = () => `
  <form class="add" data-form="add">
    <label class="name">Nuovo todo <input name="title" maxlength="200" autocomplete="off" required></label>
    <label class="est">Pomodori <input name="est" type="number" min="1" max="20" value="1" required></label>
    <button type="submit">Aggiungi</button>
  </form>`;

const count = (t) => `<span class="count">${t.spent} su ${plural(t.est)}</span>`;

const logList = (log) => `<ol class="log">${log.map((l, i) => `
  <li><b>${i + 1}. ${esc(l.title)}</b> <span class="muted">${l.done ? 'fatto' : 'non finito'}</span>
    ${l.note ? `<p>${esc(l.note)}</p>` : ''}</li>`).join('')}</ol>`;

function homeView() {
  const s = state.settings;
  const open = openTasks();
  return `
    <div class="split">
      <section>
        <h1>Prima pianifica, poi lavora.</h1>
        <p class="clock" style="--left:100%" aria-hidden="true">${String(s.plan).padStart(2, '0')}:00</p>
        <p>${s.plan} minuti per scrivere i todo, poi ${plural(s.total)} da ${s.focus} minuti con una pausa di riflessione dopo ognuno.</p>
        <button type="button" class="main" data-action="plan">Inizia la pianificazione</button>
      </section>
      <div class="panel">
        <section>
          <h2>Todo aperti</h2>
          ${open.length
            ? `<ul class="tasks">${open.map((t) => `<li><span class="text">${esc(t.title)}</span>${count(t)}</li>`).join('')}</ul>`
            : '<p class="muted">Nessun todo aperto. Li scriverai durante la pianificazione.</p>'}
        </section>
        ${state.history.length ? `<section><h2>Sessioni passate</h2>${state.history.map((h) => `
          <details><summary>${new Date(h.startedAt).toLocaleString('it-IT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}, ${h.log.length} di ${plural(h.total)}</summary>${logList(h.log)}</details>`).join('')}</section>` : ''}
      </div>
    </div>`;
}

function planSummary() {
  const left = openTasks().reduce((sum, t) => sum + Math.max(0, t.est - t.spent), 0);
  const { total } = state.settings;
  if (!state.tasks.length) return 'Aggiungi almeno un todo per iniziare.';
  return `Stima: ${plural(left)}. La sessione ne prevede ${total}${left > total ? ', quindi qualcosa resterà per la prossima' : ''}.`;
}

function planView() {
  return `
    <div class="split">
      <section>
        <h1>Pianificazione</h1>
        ${clock()}
        <p id="hint">Scrivi cosa vuoi fare e quanti pomodori serviranno.</p>
        <div class="actions">${pauseButton()}<button type="button" class="quiet" data-action="cancel-plan">Esci</button></div>
      </section>
      <div class="panel">
        ${addForm()}
        ${state.tasks.length ? `<ul class="tasks edit">${state.tasks.map((t) => `
          <li>
            <input type="radio" name="current" value="${t.id}" ${t.id === state.currentId ? 'checked' : ''} aria-label="Comincia da: ${esc(t.title)}">
            <input class="title" data-title="${t.id}" value="${esc(t.title)}" maxlength="200" aria-label="Titolo del todo">
            <span class="step">
              <button type="button" data-action="less" data-id="${t.id}" aria-label="Un pomodoro in meno" ${t.est <= 1 ? 'disabled' : ''}>−</button>
              <output aria-label="Pomodori stimati">${t.est}</output>
              <button type="button" data-action="more" data-id="${t.id}" aria-label="Un pomodoro in più" ${t.est >= 20 ? 'disabled' : ''}>+</button>
            </span>
            <button type="button" class="remove" data-action="remove" data-id="${t.id}" aria-label="Elimina: ${esc(t.title)}">×</button>
          </li>`).join('')}</ul>
          <p class="muted" style="margin:12px 0 0">Il todo selezionato è quello da cui cominci.</p>` : ''}
        <p style="margin:16px 0 0">${planSummary()}</p>
        <div class="actions"><button type="button" class="main" data-action="start" ${currentTask() ? '' : 'disabled'}>Inizia il primo pomodoro</button></div>
      </div>
    </div>`;
}

function focusView() {
  const s = state.session;
  return `
    <p>Pomodoro ${s.completed + 1} di ${s.settings.total}</p>
    <h1>${esc(currentTask().title)}</h1>
    ${clock()}
    <div class="actions">
      <button type="button" class="main" id="pause" data-action="pause">${state.timer.endsAt ? 'Metti in pausa' : 'Riprendi'}</button>
      <button type="button" data-action="finish">Concludi in anticipo</button>
      <button type="button" class="quiet" data-action="stop">Termina sessione</button>
    </div>`;
}

function reflectionView() {
  const s = state.session;
  const last = state.phase === 'close';
  const d = state.draft;
  const options = nextOptions();
  const chosen = nextId();
  const left = last
    ? `<h1>Ultima riflessione</h1><p>Hai completato ${plural(s.completed)}. Chiudi la sessione quando hai finito.</p>`
    : `<h1>${isLong(s.settings, s.completed) ? 'Pausa lunga' : 'Pausa di riflessione'}</h1>${clock()}
       <p id="hint">Pomodoro ${s.completed} di ${s.settings.total} concluso.</p>
       <div class="actions">${pauseButton()}<button type="button" class="quiet" data-action="stop">Termina sessione</button></div>`;
  return `
    <div class="split">
      <section>${left}</section>
      <div class="panel">
        <section><fieldset>
          <legend>Hai finito “${esc(currentTask().title)}”?</legend>
          <div class="row">
            <label class="choice"><input type="radio" name="done" value="1" ${d.done ? 'checked' : ''}><span>Fatto</span></label>
            <label class="choice"><input type="radio" name="done" value="0" ${d.done ? '' : 'checked'}><span>Non ancora</span></label>
          </div>
        </fieldset></section>
        <section>
          <label class="label" for="note">Com'è andata?</label>
          <textarea id="note" maxlength="1000" placeholder="Una breve nota, se vuoi">${esc(d.note)}</textarea>
        </section>
        ${last ? '' : `<section>
          ${options.length ? `<fieldset><legend>Su cosa lavori dopo?</legend>${options.map((t) => `
            <label class="choice"><input type="radio" name="next" value="${t.id}" ${t.id === chosen ? 'checked' : ''}><span>${esc(t.title)}</span>${count(t)}</label>`).join('')}</fieldset>`
            : `<h2>Hai finito tutti i todo</h2><p>Aggiungine un altro oppure termina qui la sessione.</p>${addForm()}`}
        </section>`}
        <div class="actions">${last || !options.length
          ? '<button type="button" class="main" data-action="end">Chiudi la sessione</button>'
          : '<button type="button" class="main" data-action="next">Inizia il prossimo pomodoro</button>'}</div>
      </div>
    </div>`;
}

function doneView() {
  const h = state.history[0];
  const open = openTasks().length;
  return `
    <div class="split">
      <section>
        <h1>Sessione conclusa</h1>
        <p>${h.log.length} di ${plural(h.total)}. ${open ? `${open === 1 ? 'Un todo resta aperto' : `${open} todo restano aperti`} per la prossima volta.` : 'Non resta nessun todo aperto.'}</p>
        <button type="button" class="main" data-action="home">Torna all'inizio</button>
      </section>
      <div class="panel"><h2>Cosa hai fatto</h2>${logList(h.log)}</div>
    </div>`;
}

const VIEWS = { home: homeView, plan: planView, focus: focusView, break: reflectionView, close: reflectionView, done: doneView };

/* Blocchi della sessione in ordine: pianificazione, focus, pausa, focus... */
function renderStrip() {
  const s = state.session?.settings ?? state.settings;
  const parts = ['plan'];
  for (let n = 1; n <= s.total; n++) {
    parts.push('focus');
    if (n < s.total) parts.push('break');
  }
  const completed = state.session?.completed ?? 0;
  const now = { home: -1, plan: 0, focus: completed * 2 + 1, break: completed * 2, close: parts.length, done: parts.length }[state.phase];
  $('#strip').innerHTML = parts.map((kind, i) =>
    `<span class="${kind}" style="--p:${i < now ? 100 : 0}%"${i === now ? ' id="now"' : ''}></span>`).join('');
}

function render(keepDraft = true) {
  document.body.dataset.phase = state.phase;
  $('#open-settings').hidden = inSession();
  // Un todo scritto a metà non si perde quando la vista si ridisegna.
  const pending = keepDraft ? [$('#app [name="title"]')?.value, $('#app [name="est"]')?.value] : [];
  $('#app').innerHTML = VIEWS[state.phase]();
  if (pending[0] && $('#app [name="title"]')) {
    $('#app [name="title"]').value = pending[0];
    $('#app [name="est"]').value = pending[1];
  }
  renderStrip();
  updateClock();
}

let expiredShown = false;
function updateClock() {
  const el = $('#clock');
  if (!el || !state.timer) {
    document.title = 'Pomodoro + Todo';
    return;
  }
  const left = timeLeft();
  const sec = Math.ceil(left / 1000);
  const text = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  const name = { plan: 'Pianificazione', focus: 'Focus', break: 'Riflessione' }[state.phase];
  el.textContent = text;
  document.title = left ? `${text} ${name}` : `Tempo scaduto: ${name}`;
  document.body.style.setProperty('--left', `${(left / state.timer.total) * 100}%`);
  $('#now')?.style.setProperty('--p', `${100 - (left / state.timer.total) * 100}%`);
  if (!left) {
    const hint = state.phase === 'plan'
      ? 'Tempo scaduto. Quando la lista è pronta, inizia il primo pomodoro.'
      : 'La pausa è finita. Quando sei pronto, inizia il prossimo pomodoro.';
    if ($('#hint')) $('#hint').textContent = hint;
    if ($('#pause')) $('#pause').hidden = true;
    if (!expiredShown) $('#live').textContent = hint;
  }
  expiredShown = !left;
}

function tick() {
  if (state.phase === 'focus' && timeLeft() === 0) {
    finishFocus(state.timer.endsAt);
    save();
    render();
    $('#live').textContent = 'Pomodoro concluso. È il momento di riflettere.';
  } else {
    updateClock();
  }
}

/* ---------- Eventi ---------- */
function fillSettings(values) {
  for (const key of Object.keys(DEFAULTS)) $('#settings-form').elements[key].value = values[key];
}

/* Azioni che cambiano lo stato: dopo ognuna si salva e si ridisegna. */
const ACTIONS = {
  plan: startPlan,
  'cancel-plan': () => { state.phase = 'home'; state.timer = null; },
  start: startSession,
  pause: togglePause,
  finish: () => finishFocus(),
  next: nextPomodoro,
  end: endSession,
  home: () => { state.phase = 'home'; },
  less: (id) => changeEst(id, -1),
  more: (id) => changeEst(id, 1),
  remove: (id) => {
    state.tasks = state.tasks.filter((t) => t.id !== id);
    if (state.currentId === id) state.currentId = state.tasks[0]?.id ?? null;
  },
  'confirm-stop': () => { $('#stop').close(); endSession(); },
};

/* Azioni che aprono o chiudono solo finestre. */
const DIALOGS = {
  settings: () => { fillSettings(state.settings); $('#settings').showModal(); },
  defaults: () => fillSettings(DEFAULTS),
  'close-settings': () => $('#settings').close(),
  stop: () => {
    $('#stop-text').textContent = state.phase === 'focus'
      ? 'Il pomodoro in corso non verrà contato. I todo non finiti restano salvati.'
      : 'La riflessione che hai scritto verrà salvata, come i todo non finiti.';
    $('#stop').showModal();
  },
  'close-stop': () => $('#stop').close(),
};

function changeEst(id, delta) {
  const task = state.tasks.find((t) => t.id === id);
  task.est = clampEst(task.est + delta);
}

document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-action]');
  if (!button) return;
  const { action, id } = button.dataset;
  if (DIALOGS[action]) return DIALOGS[action]();
  const before = state.phase;
  ACTIONS[action](id);
  save();
  render();
  if (state.phase !== before) {
    window.scrollTo(0, 0);
    const h1 = $('#app h1');
    h1.tabIndex = -1;
    h1.style.outline = 'none';
    h1.focus();
  } else {
    // Il ridisegno ricrea i pulsanti: il focus da tastiera torna su quello premuto.
    const same = `[data-action="${action}"]${id ? `[data-id="${id}"]` : ''}`;
    ($(`#app ${same}`) ?? $('#app [name="title"]'))?.focus();
  }
});

document.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.dataset.form === 'add') {
    const title = form.elements.title.value.trim();
    if (!title) return;
    const task = { id: newId(), title, est: clampEst(form.elements.est.value), spent: 0, done: false };
    state.tasks.push(task);
    if (state.phase === 'plan') state.currentId ??= task.id;
    save();
    render(false);
    $('#app [name="title"]')?.focus();
  } else if (form.id === 'settings-form') {
    for (const key of Object.keys(DEFAULTS)) state.settings[key] = Number(form.elements[key].value);
    if (state.phase === 'plan') {
      // La nuova durata vale subito, tenendo conto del tempo già passato.
      const t = state.timer;
      const left = Math.max(0, state.settings.plan * MIN - (t.total - timeLeft()));
      state.timer = { total: state.settings.plan * MIN, ...(t.endsAt ? { endsAt: Date.now() + left } : { left }) };
    }
    $('#settings').close();
    save();
    render();
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'note') {
    state.draft.note = e.target.value;
    save();
  }
});

document.addEventListener('change', (e) => {
  const { name, value, dataset } = e.target;
  if (dataset.title) {
    const task = state.tasks.find((t) => t.id === dataset.title);
    if (!task) return;
    task.title = value.trim() || task.title;
    e.target.value = task.title;
  } else if (name === 'current') {
    state.currentId = value;
  } else if (name === 'next') {
    state.draft.nextId = value;
  } else if (name === 'done') {
    state.draft.done = value === '1';
    save();
    render();
    $('#app [name="done"]:checked').focus();
    return;
  } else {
    return;
  }
  save();
});

// Se l'app è aperta in due schede, restano allineate.
window.addEventListener('storage', (e) => {
  if (e.key !== KEY && e.key !== null) return;
  state = load();
  render();
});

document.addEventListener('visibilitychange', tick);
render();
tick();
setInterval(tick, 250);
