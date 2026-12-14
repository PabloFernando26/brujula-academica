import { DAYS, addDays, dateKey, dayIndex, findSessionConflicts, generateStudyPlan, parseDate, toIcs, validateData } from './core.mjs';

const KEY = 'brujula-academica-v1';
const $ = id => document.getElementById(id);
const today = dateKey(new Date());
let data, isDemo = false, activeFilter = 'pendientes', editing = null, toastTimer;
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const uid = () => (globalThis.crypto?.randomUUID?.() || `id-${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^a-zA-Z0-9_-]/g, '');
const course = id => data.courses.find(c => c.id === id);
const minutes = value => `${Math.floor(value / 60)} h ${String(value % 60).padStart(2, '0')} min`;
const niceDate = value => new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short' }).format(parseDate(value));
const weekday = value => new Intl.DateTimeFormat('es-CL', { weekday: 'long' }).format(parseDate(value));
const plan = () => { const now = new Date(); return generateStudyPlan({ tasks: data.tasks, sessions: data.sessions, prefs: data.prefs, startDate: today, nowTime: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}` }); };

function demoData() {
  return { version: 1,
    courses: [
      { id: 'c1', name: 'Arquitectura de Software', color: '#7971d8' },
      { id: 'c2', name: 'Bases de Datos', color: '#5aa9a1' },
      { id: 'c3', name: 'Redes y Comunicaciones', color: '#ed9d68' },
      { id: 'c4', name: 'Matemática Discreta', color: '#de84a7' }
    ],
    sessions: [
      { id: 's1', courseId: 'c1', day: 0, start: '09:00', end: '10:30', room: 'Sala 301' },
      { id: 's2', courseId: 'c2', day: 0, start: '11:00', end: '12:30', room: 'Lab 2' },
      { id: 's3', courseId: 'c3', day: 1, start: '10:00', end: '11:30', room: 'Sala 205' },
      { id: 's4', courseId: 'c4', day: 2, start: '09:00', end: '10:30', room: 'Sala 104' },
      { id: 's5', courseId: 'c1', day: 3, start: '11:00', end: '12:30', room: 'Sala 301' },
      { id: 's6', courseId: 'c2', day: 4, start: '09:00', end: '10:30', room: 'Lab 2' }
    ],
    tasks: [
      { id: 't1', courseId: 'c1', title: 'Diagrama de componentes', dueDate: addDays(today, 2), priority: 'alta', estimateMinutes: 180, done: false },
      { id: 't2', courseId: 'c2', title: 'Modelo entidad relación', dueDate: addDays(today, 4), priority: 'alta', estimateMinutes: 150, done: false },
      { id: 't3', courseId: 'c3', title: 'Práctica de subredes', dueDate: addDays(today, 6), priority: 'media', estimateMinutes: 120, done: false },
      { id: 't4', courseId: 'c4', title: 'Guía de grafos', dueDate: addDays(today, 8), priority: 'media', estimateMinutes: 160, done: false },
      { id: 't5', courseId: 'c1', title: 'Lectura sobre patrones', dueDate: addDays(today, 1), priority: 'baja', estimateMinutes: 60, done: true }
    ],
    prefs: { start: '08:00', end: '20:00', blockMinutes: 50, breakMinutes: 10, maxDailyMinutes: 180, studyDays: [0, 1, 2, 3, 4, 5] }
  };
}

function init() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) { data = validateData(JSON.parse(saved)); isDemo = false; }
    else { data = demoData(); isDemo = true; }
  } catch (error) { data = demoData(); isDemo = true; setTimeout(() => toast(`No se pudo leer el respaldo local: ${error.message}`), 100); }
  window.addEventListener('hashchange', render);
  $('editor-form').addEventListener('submit', saveEditor);
  $('close-dialog').addEventListener('click', () => $('editor').close());
  $('cancel-dialog').addEventListener('click', () => $('editor').close());
  $('import-file').addEventListener('change', importFile);
  document.addEventListener('click', onClick);
  document.addEventListener('change', onChange);
  render();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('./sw.js').catch(() => {});
}
function persist() {
  data = validateData(data);
  isDemo = false;
  try { localStorage.setItem(KEY, JSON.stringify(data)); }
  catch { toast('No se pudo guardar: el almacenamiento del navegador está bloqueado o lleno. Exporta un respaldo JSON.'); }
  render();
}
function toast(message) { const el = $('toast'); el.textContent = message; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 4500); }
function view() { const value = location.hash.replace('#', ''); return ['resumen', 'horario', 'entregas', 'plan', 'datos'].includes(value) ? value : 'resumen'; }
function header(eyebrow, title, description, actions = '') { return `<div class="page-head"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${description}</p></div>${actions ? `<div class="head-actions">${actions}</div>` : ''}</div>`; }
function empty(title, detail) { return `<div class="empty"><div class="empty-icon" aria-hidden="true">✧</div><strong>${title}</strong>${detail}</div>`; }
function render() {
  const current = view();
  document.querySelectorAll('.nav a').forEach(a => { a.classList.toggle('active', a.dataset.view === current); if (a.dataset.view === current) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $('demo-badge').textContent = isDemo ? 'Datos de ejemplo' : 'Guardado en este navegador';
  $('view').innerHTML = ({ resumen: renderSummary, horario: renderSchedule, entregas: renderTasks, plan: renderPlan, datos: renderData })[current]();
  document.title = `${({ resumen: 'Resumen', horario: 'Horario', entregas: 'Entregas', plan: 'Plan de estudio', datos: 'Mis datos' })[current]} · Brújula Académica`;
}

function taskRow(task, showActions = false) {
  const c = course(task.courseId), overdue = !task.done && task.dueDate < today, near = !task.done && task.dueDate <= addDays(today, 2);
  return `<div class="task-row ${task.done ? 'done' : ''}">${showActions ? `<input class="check" type="checkbox" data-complete="${task.id}" aria-label="Marcar ${esc(task.title)} como ${task.done ? 'pendiente' : 'completada'}" ${task.done ? 'checked' : ''}>` : `<span class="color-dot" style="background:${c?.color || '#999'}"></span>`}<div class="task-body"><strong>${esc(task.title)}</strong><small>${esc(c?.name || 'Curso eliminado')} · ${task.estimateMinutes} min estimados</small></div><span class="priority ${task.priority}">${task.priority}</span><span class="date-chip ${near || overdue ? 'urgent' : ''}">${overdue ? 'Vencida · ' : ''}${niceDate(task.dueDate)}</span>${showActions ? `<div class="row-actions"><button class="button ghost small" data-edit="task:${task.id}" aria-label="Editar ${esc(task.title)}">Editar</button><button class="button danger small" data-delete="task:${task.id}" aria-label="Eliminar ${esc(task.title)}">Eliminar</button></div>` : ''}</div>`;
}
function renderSummary() {
  const pending = data.tasks.filter(t => !t.done).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const completed = data.tasks.filter(t => t.done).length, total = data.tasks.length;
  const next7 = pending.filter(t => t.dueDate >= today && t.dueDate <= addDays(today, 7)).length;
  const conflictCount = findSessionConflicts(data.sessions).length;
  const scheduled = plan();
  const nextBlock = scheduled.blocks[0];
  const nextTask = nextBlock && data.tasks.find(t => t.id === nextBlock.taskId);
  return `${header('TU CENTRO DE CONTROL', 'Tu semana, más clara.', `Hoy es ${weekday(today)} ${niceDate(today)}. Aquí está lo que necesita tu atención.`, `<button class="button lime" data-new="task">+ Nueva entrega</button>`)}
    <div class="grid kpis">
      ${kpi('Entregas pendientes', pending.length, 'En todos tus cursos', '◇')}
      ${kpi('Próximos 7 días', next7, 'Fechas que se acercan', '◷')}
      ${kpi('Horas planificadas', (scheduled.scheduledMinutes / 60).toFixed(1).replace('.', ','), 'En los próximos 14 días', '✧')}
      ${kpi('Choques de horario', conflictCount, conflictCount ? 'Revisa tu horario' : 'Todo en orden', '▦')}
    </div>
    <div class="grid dashboard"><div class="stack">
      <section class="card panel"><div class="panel-head"><h2>Próximas entregas</h2><a href="#entregas">Ver todas →</a></div>${pending.length ? pending.slice(0, 5).map(t => taskRow(t)).join('') : empty('Todo al día', 'Agrega una entrega para comenzar.')}</section>
      <section class="card panel"><div class="panel-head"><h2>Tu avance</h2><span class="muted">${completed} de ${total} completadas</span></div><div class="progress-track" role="progressbar" aria-label="Entregas completadas" aria-valuenow="${completed}" aria-valuemin="0" aria-valuemax="${total || 1}"><span style="width:${total ? Math.round(completed / total * 100) : 0}%"></span></div><p class="muted">Cada entrega completada despeja espacio para la siguiente.</p></section>
    </div><div class="stack"><section class="focus-card"><div class="eyebrow">PRÓXIMO BLOQUE SUGERIDO</div><h2>${nextBlock ? esc(nextTask?.title || 'Estudiar') : 'Tu plan está despejado'}</h2><p>${nextBlock ? `${weekday(nextBlock.date)} ${niceDate(nextBlock.date)} · ${nextBlock.start}–${nextBlock.end}. El plan prioriza las fechas límite y respeta tus clases.` : 'Agrega entregas y el sistema propondrá bloques de estudio automáticamente.'}</p><a class="button lime" href="#plan">Ver mi plan →</a></section>
    <section class="card panel"><div class="panel-head"><h2>En perspectiva</h2></div><div class="muted" style="line-height:1.9">${data.courses.length} cursos activos<br>${data.sessions.length} clases semanales<br>${scheduled.unscheduled.length} entregas con tiempo sin asignar</div></section></div></div>`;
}
function kpi(label, value, hint, mark) { return `<div class="card kpi"><span class="mark" aria-hidden="true">${mark}</span><div class="label">${label}</div><div class="value">${value}</div><div class="hint">${hint}</div></div>`; }
function renderSchedule() {
  const conflicts = findSessionConflicts(data.sessions), todayDay = dayIndex(parseDate(today));
  return `${header('ORDENA TUS CLASES', 'Horario semanal', 'Visualiza tus cursos y detecta superposiciones antes de que se vuelvan un problema.', `<button class="button ghost" data-new="course">+ Curso</button><button class="button primary" data-new="session" ${data.courses.length ? '' : 'disabled'}>+ Clase</button>`)}
  ${conflicts.length ? `<div class="alert error" role="alert"><strong>${conflicts.length} choque${conflicts.length > 1 ? 's' : ''} detectado${conflicts.length > 1 ? 's' : ''}.</strong> ${conflicts.map(x => `${DAYS[x.day]}: ${esc(course(x.a.courseId)?.name)} y ${esc(course(x.b.courseId)?.name)}`).join('; ')}.</div>` : '<div class="alert success">✓ No hay clases que se superpongan.</div>'}
  <section class="card panel section-spacer"><div class="panel-head"><h2>Vista de la semana</h2><span class="muted">Se repite cada semana</span></div><div class="table-wrap"><div class="weekly">${DAYS.map((name, day) => `<div class="day-col"><div class="day-head ${todayDay === day ? 'today' : ''}">${name.slice(0, 3)}${todayDay === day ? '<small>HOY</small>' : ''}</div>${data.sessions.filter(s => s.day === day).sort((a, b) => a.start.localeCompare(b.start)).map(s => `<div class="slot" style="--slot-color:${course(s.courseId)?.color || '#999'}"><strong>${esc(course(s.courseId)?.name || 'Curso')}</strong><small>${s.start}–${s.end}<br>${esc(s.room)}</small></div>`).join('')}</div>`).join('')}</div></div></section>
  <div class="two-col section-spacer"><section class="card panel"><div class="panel-head"><h2>Tus cursos</h2><span class="muted">${data.courses.length} registrados</span></div>${data.courses.length ? data.courses.map(c => `<div class="course-row"><span class="color-dot" style="background:${c.color}"></span><div class="task-body"><strong>${esc(c.name)}</strong><small>${data.sessions.filter(s => s.courseId === c.id).length} clases por semana</small></div><div class="row-actions"><button class="button ghost small" data-edit="course:${c.id}" aria-label="Editar ${esc(c.name)}">Editar</button><button class="button danger small" data-delete="course:${c.id}" aria-label="Eliminar ${esc(c.name)}">Eliminar</button></div></div>`).join('') : empty('Todavía no hay cursos', 'Crea uno para armar tu horario.')}</section>
  <section class="card panel"><div class="panel-head"><h2>Bloques de clase</h2><span class="muted">${data.sessions.length} registrados</span></div>${data.sessions.length ? [...data.sessions].sort((a,b) => a.day - b.day || a.start.localeCompare(b.start)).map(s => `<div class="session-row"><span class="color-dot" style="background:${course(s.courseId)?.color || '#999'}"></span><div class="task-body"><strong>${esc(course(s.courseId)?.name || 'Curso')}</strong><small>${DAYS[s.day]} · ${s.start}–${s.end}${s.room ? ` · ${esc(s.room)}` : ''}</small></div><div class="row-actions"><button class="button ghost small" data-edit="session:${s.id}" aria-label="Editar clase">Editar</button><button class="button danger small" data-delete="session:${s.id}" aria-label="Eliminar clase">Eliminar</button></div></div>`).join('') : empty('Aún no hay clases', 'Agrega un bloque semanal para empezar.')}</section></div>`;
}
function renderTasks() {
  const listed = [...data.tasks].filter(t => activeFilter === 'todas' || (activeFilter === 'completadas' ? t.done : !t.done)).sort((a, b) => a.done - b.done || a.dueDate.localeCompare(b.dueDate));
  return `${header('NADA SE TE ESCAPA', 'Entregas y evaluaciones', 'Reúne fechas límite, prioridades y el tiempo que necesitas para prepararte.', `<button class="button primary" data-new="task" ${data.courses.length ? '' : 'disabled'}>+ Nueva entrega</button>`)}
  <div class="tabs" role="group" aria-label="Filtrar entregas">${[['pendientes','Pendientes'],['completadas','Completadas'],['todas','Todas']].map(([key,label]) => `<button class="tab ${activeFilter === key ? 'active' : ''}" data-filter="${key}" aria-pressed="${activeFilter === key}">${label}</button>`).join('')}</div>
  <section class="card list-card">${listed.length ? listed.map(t => taskRow(t, true)).join('') : empty('No hay entregas aquí', activeFilter === 'pendientes' ? 'Agrega una entrega o disfruta el tiempo libre.' : 'Prueba otro filtro.')}</section>
  <p class="muted section-spacer">La estimación se usa para construir un plan. Puedes cambiarla en cualquier momento.</p>`;
}
function renderPlan() {
  const result = plan(), taskById = new Map(data.tasks.map(t => [t.id, t]));
  const days = Array.from({length:7}, (_,i) => addDays(today, i));
  return `${header('MENOS IMPROVISACIÓN', 'Plan de estudio', 'Propuesta reproducible para los próximos 14 días. Prioriza fecha límite y luego prioridad; evita clases y respeta tu límite diario.', `<button class="button ghost" data-action="ics">↓ Exportar calendario</button><button class="button primary" data-action="preferences">⚙ Ajustar plan</button>`)}
  <div class="plan-metric"><span>${result.blocks.length} bloques sugeridos</span><span>${minutes(result.scheduledMinutes)} planificados</span><span>${result.unscheduled.length} entregas con tiempo pendiente</span></div>
  ${result.unscheduled.length ? `<div class="alert error" role="alert"><strong>Hay tiempo sin asignar.</strong> ${result.unscheduled.map(u => `${esc(taskById.get(u.taskId)?.title || 'Entrega')}: ${minutes(u.minutes)} (${esc(u.reason)})`).join(' · ')} Ajusta disponibilidad o estimaciones.</div>` : '<div class="alert success">✓ Todas las entregas pendientes dentro del horizonte tienen tiempo asignado.</div>'}
  <section class="card panel section-spacer"><div class="panel-head"><h2>Próximos 7 días</h2><span class="muted">Desliza para ver la semana completa →</span></div><div class="table-wrap"><div class="week-plan">${days.map(date => `<div class="day-col"><div class="day-head ${date === today ? 'today' : ''}">${weekday(date)}<small>${niceDate(date)}</small></div>${result.blocks.filter(b => b.date === date).map(b => { const t = taskById.get(b.taskId); return `<div class="slot study"><strong>${esc(t?.title || 'Estudiar')}</strong><small>${b.start}–${b.end}<br>${esc(course(t?.courseId)?.name || '')}</small></div>`; }).join('') || '<div class="micro">Sin bloques</div>'}</div>`).join('')}</div></div></section>
  <div class="two-col section-spacer"><section class="card panel"><div class="panel-head"><h2>Cómo se construye</h2></div><div class="muted" style="line-height:1.9">1. Ordena entregas por fecha y prioridad.<br>2. Busca espacio dentro de tu ventana de estudio.<br>3. Evita clases y añade pausas entre bloques.<br>4. Respeta el máximo diario. Si no cabe todo, lo señala.</div></section>
  <section class="card panel"><div class="panel-head"><h2>Tu configuración</h2></div><div class="muted" style="line-height:1.9">Horario: ${data.prefs.start}–${data.prefs.end}<br>Bloques: ${data.prefs.blockMinutes} min + ${data.prefs.breakMinutes} min de pausa<br>Máximo diario: ${minutes(data.prefs.maxDailyMinutes)}<br>Días: ${data.prefs.studyDays.map(d => DAYS[d].slice(0,3)).join(', ') || 'Ninguno'}</div></section></div>`;
}
function renderData() {
  return `${header('TÚ TIENES EL CONTROL', 'Tus datos', 'Respalda tu trabajo, llévalo al calendario o empieza de nuevo. Todo se guarda en este navegador.')}
  <div class="two-col"><section class="card data-action"><div class="eyebrow">RESPALDO</div><h2>Exportar JSON</h2><p>Descarga cursos, clases, entregas y preferencias. Guárdalo en un lugar seguro.</p><button class="button primary" data-action="export">↓ Descargar respaldo</button></section>
  <section class="card data-action"><div class="eyebrow">RESTAURACIÓN</div><h2>Importar JSON</h2><p>Recupera un respaldo de Brújula. Se valida antes de reemplazar los datos actuales.</p><button class="button ghost" data-action="import">↑ Elegir archivo</button></section>
  <section class="card data-action"><div class="eyebrow">CALENDARIO</div><h2>Exportar .ics</h2><p>Incluye clases, entregas pendientes y bloques sugeridos de los próximos 14 días. Los eventos quedan como instantánea; vuelve a exportar si cambias el plan.</p><button class="button ghost" data-action="ics">↓ Descargar calendario</button></section>
  <section class="card data-action danger-zone"><div class="eyebrow">EMPEZAR DE NUEVO</div><h2>Vaciar espacio</h2><p>Elimina todos los cursos, clases y entregas de este navegador. Haz un respaldo antes si quieres conservarlos.</p><button class="button danger" data-action="clear">Vaciar mis datos</button></section></div>
  <div class="hint-box section-spacer"><strong>Privacidad y límites</strong><br>No hay cuenta ni sincronización entre dispositivos. Si borras los datos del navegador, también se borra tu espacio. El plan es una propuesta basada en reglas; tú decides qué estudiar.</div>`;
}

function field(label, name, type, value = '', extra = '') { return `<label class="field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`; }
function selectField(label, name, options, value) { return `<label class="field">${label}<select name="${name}">${options.map(([v, text]) => `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`; }
function openEditor(kind, id = null) {
  editing = { kind, id };
  const item = id ? data[`${kind}s`]?.find(x => x.id === id) : null;
  if (kind === 'session' && !data.courses.length || kind === 'task' && !data.courses.length) { toast('Primero agrega un curso.'); return; }
  const titles = { course: 'Curso', session: 'Clase semanal', task: 'Entrega o evaluación', preferences: 'Preferencias de estudio' };
  $('editor-title').textContent = kind === 'preferences' ? 'Preferencias de estudio' : `${id ? 'Editar' : kind === 'course' ? 'Nuevo' : 'Nueva'} ${titles[kind].toLowerCase()}`;
  let fields = '';
  if (kind === 'course') fields = `<div class="form-grid">${field('Nombre del curso', 'name', 'text', item?.name, 'required maxlength="100" class="full"')}${field('Color', 'color', 'color', item?.color || '#7971d8', 'required')}</div>`;
  if (kind === 'session') fields = `<div class="form-grid">${selectField('Curso', 'courseId', data.courses.map(c => [c.id,c.name]), item?.courseId)}${selectField('Día de la semana', 'day', DAYS.map((d,i) => [i,d]), item?.day ?? dayIndex(parseDate(today)))}${field('Desde', 'start', 'time', item?.start || '09:00', 'required')}${field('Hasta', 'end', 'time', item?.end || '10:30', 'required')}${field('Sala o lugar (opcional)', 'room', 'text', item?.room || '', 'maxlength="80"')}</div>`;
  if (kind === 'task') fields = `<div class="form-grid">${field('Título', 'title', 'text', item?.title, 'required maxlength="140"')}${selectField('Curso', 'courseId', data.courses.map(c => [c.id,c.name]), item?.courseId)}${field('Fecha límite', 'dueDate', 'date', item?.dueDate || addDays(today, 3), 'required')}${selectField('Prioridad', 'priority', [['alta','Alta'],['media','Media'],['baja','Baja']], item?.priority || 'media')}${field('Tiempo estimado (minutos)', 'estimateMinutes', 'number', item?.estimateMinutes || 90, 'required min="15" max="10080" step="1"')}</div>`;
  if (kind === 'preferences') fields = `<div class="form-grid">${field('Estudiar desde', 'start', 'time', data.prefs.start, 'required')}${field('Hasta', 'end', 'time', data.prefs.end, 'required')}${field('Duración de bloque (min)', 'blockMinutes', 'number', data.prefs.blockMinutes, 'required min="15" max="180"')}${field('Pausa (min)', 'breakMinutes', 'number', data.prefs.breakMinutes, 'required min="0" max="60"')}${field('Máximo al día (min)', 'maxDailyMinutes', 'number', data.prefs.maxDailyMinutes, 'required min="15" max="720"')}<fieldset class="field full" style="border:0;padding:0"><legend>Días de estudio</legend><div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:9px">${DAYS.map((d,i) => `<label style="font-size:11px;font-weight:600"><input type="checkbox" name="day" value="${i}" ${data.prefs.studyDays.includes(i) ? 'checked' : ''}> ${d.slice(0,3)}</label>`).join('')}</div></fieldset></div>`;
  $('editor-fields').innerHTML = fields;
  $('editor').showModal();
  $('editor-fields').querySelector('input,select')?.focus();
}
function saveEditor(event) {
  event.preventDefault();
  const fd = new FormData(event.currentTarget), { kind, id } = editing;
  try {
    const candidate = structuredClone(data);
    if (kind === 'preferences') {
      candidate.prefs = { start: fd.get('start'), end: fd.get('end'), blockMinutes: Number(fd.get('blockMinutes')), breakMinutes: Number(fd.get('breakMinutes')), maxDailyMinutes: Number(fd.get('maxDailyMinutes')), studyDays: fd.getAll('day').map(Number) };
    } else {
      const record = { id: id || uid() };
      if (kind === 'course') Object.assign(record, { name: String(fd.get('name')).trim(), color: fd.get('color') });
      if (kind === 'session') Object.assign(record, { courseId: fd.get('courseId'), day: Number(fd.get('day')), start: fd.get('start'), end: fd.get('end'), room: String(fd.get('room') || '').trim() });
      if (kind === 'task') Object.assign(record, { courseId: fd.get('courseId'), title: String(fd.get('title')).trim(), dueDate: fd.get('dueDate'), priority: fd.get('priority'), estimateMinutes: Number(fd.get('estimateMinutes')), done: id ? candidate.tasks.find(t => t.id === id).done : false });
      const collection = candidate[`${kind}s`];
      if (id) collection[collection.findIndex(x => x.id === id)] = record;
      else collection.push(record);
    }
    data = validateData(candidate); $('editor').close(); persist(); toast('Cambios guardados.');
  } catch (error) { toast(error.message); }
}
function download(content, name, type) {
  const url = URL.createObjectURL(new Blob([content], { type })), anchor = document.createElement('a');
  anchor.href = url; anchor.download = name; document.body.append(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function importFile(event) {
  const file = event.target.files?.[0]; event.target.value = '';
  if (!file) return;
  if (file.size > 2_000_000) { toast('El respaldo supera el límite de 2 MB.'); return; }
  try {
    const candidate = validateData(JSON.parse(await file.text()));
    if (!confirm(`Importar ${candidate.courses.length} cursos y ${candidate.tasks.length} entregas? Se reemplazarán los datos actuales.`)) return;
    data = candidate; persist(); toast('Respaldo importado.');
  } catch (error) { toast(`No se pudo importar: ${error.message}`); }
}
function onClick(event) {
  const el = event.target.closest('[data-new],[data-edit],[data-delete],[data-filter],[data-action]'); if (!el) return;
  if (el.dataset.new) openEditor(el.dataset.new);
  if (el.dataset.edit) { const [kind,id] = el.dataset.edit.split(':'); openEditor(kind,id); }
  if (el.dataset.filter) { activeFilter = el.dataset.filter; render(); }
  if (el.dataset.delete) {
    const [kind,id] = el.dataset.delete.split(':');
    if (kind === 'course' && (data.sessions.some(s => s.courseId === id) || data.tasks.some(t => t.courseId === id))) { toast('Elimina primero las clases y entregas vinculadas a este curso.'); return; }
    if (!confirm('¿Eliminar este elemento?')) return;
    data[`${kind}s`] = data[`${kind}s`].filter(x => x.id !== id); persist(); toast('Elemento eliminado.');
  }
  const action = el.dataset.action;
  if (action === 'preferences') openEditor('preferences');
  if (action === 'export') { download(JSON.stringify(data, null, 2), `brujula-respaldo-${today}.json`, 'application/json'); toast('Respaldo descargado.'); }
  if (action === 'import') $('import-file').click();
  if (action === 'ics') { download(toIcs({ data, plan: plan(), startDate: today }), `brujula-calendario-${today}.ics`, 'text/calendar;charset=utf-8'); toast('Calendario descargado.'); }
  if (action === 'clear' && confirm('¿Vaciar todos los datos de Brújula en este navegador? Esta acción no se puede deshacer.')) {
    data = { version: 1, courses: [], sessions: [], tasks: [], prefs: { ...data.prefs } }; persist(); toast('Espacio vacío. Ya puedes empezar.');
  }
}
function onChange(event) {
  if (event.target.matches('[data-complete]')) {
    const task = data.tasks.find(t => t.id === event.target.dataset.complete);
    if (task) { task.done = event.target.checked; persist(); toast(task.done ? 'Entrega completada.' : 'Entrega marcada como pendiente.'); }
  }
}
init();

