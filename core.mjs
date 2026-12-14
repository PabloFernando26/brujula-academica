export const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const PRIORITIES = ['alta', 'media', 'baja'];

export function parseDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d, 12);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
}
export function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function addDays(value, amount) {
  const date = typeof value === 'string' ? parseDate(value) : new Date(value);
  if (!date) throw new Error('Fecha inválida');
  date.setDate(date.getDate() + amount);
  return dateKey(date);
}
export function dayIndex(date) { return (date.getDay() + 6) % 7; }
export function toMinutes(value) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value || '')) return null;
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}
export function timeKey(minutes) { return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`; }
export function overlaps(a, b) { return a.start < b.end && b.start < a.end; }

export function findSessionConflicts(sessions) {
  const conflicts = [];
  for (let i = 0; i < sessions.length; i++) {
    for (let j = i + 1; j < sessions.length; j++) {
      const a = sessions[i], b = sessions[j];
      if (a.day === b.day && overlaps({ start: toMinutes(a.start), end: toMinutes(a.end) }, { start: toMinutes(b.start), end: toMinutes(b.end) })) {
        conflicts.push({ a, b, day: a.day });
      }
    }
  }
  return conflicts;
}

function freeIntervals(start, end, occupied) {
  let free = [{ start, end }];
  for (const busy of occupied.sort((a, b) => a.start - b.start)) {
    free = free.flatMap(slot => {
      if (!overlaps(slot, busy)) return [slot];
      return [
        ...(busy.start > slot.start ? [{ start: slot.start, end: Math.min(busy.start, slot.end) }] : []),
        ...(busy.end < slot.end ? [{ start: Math.max(busy.end, slot.start), end: slot.end }] : [])
      ].filter(x => x.end > x.start);
    });
  }
  return free;
}

/** Greedy, reproducible scheduler. Earliest due date, then priority; never claims global optimality. */
export function generateStudyPlan({ tasks, sessions, prefs, startDate, horizonDays = 14, nowTime = null }) {
  if (!parseDate(startDate)) throw new Error('Fecha de inicio inválida');
  if (!Number.isInteger(horizonDays) || horizonDays < 1 || horizonDays > 366) throw new Error('Horizonte inválido');
  const windowStart = toMinutes(prefs.start), windowEnd = toMinutes(prefs.end);
  if (windowStart === null || windowEnd === null || windowStart >= windowEnd) throw new Error('Ventana de estudio inválida');
  const blockSize = Number(prefs.blockMinutes), breakSize = Number(prefs.breakMinutes), dailyLimit = Number(prefs.maxDailyMinutes);
  if (!Number.isInteger(blockSize) || blockSize < 15 || blockSize > 180 || !Number.isInteger(breakSize) || breakSize < 0 || breakSize > 60 || !Number.isInteger(dailyLimit) || dailyLimit < 15 || dailyLimit > 720) throw new Error('Preferencias inválidas');
  const days = [];
  for (let i = 0; i < horizonDays; i++) {
    const date = addDays(startDate, i), day = dayIndex(parseDate(date));
    if (!prefs.studyDays.includes(day)) continue;
    const occupied = sessions.filter(s => s.day === day).map(s => ({ start: toMinutes(s.start), end: toMinutes(s.end) }));
    if (i === 0 && nowTime && toMinutes(nowTime) !== null) occupied.push({ start: 0, end: toMinutes(nowTime) });
    days.push({ date, day, free: freeIntervals(windowStart, windowEnd, occupied), used: 0 });
  }
  const pending = tasks.filter(t => !t.done && t.dueDate >= startDate).sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate) || PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority) || a.id.localeCompare(b.id));
  const blocks = [], unscheduled = [];
  for (const task of pending) {
    let remaining = task.estimateMinutes;
    for (const day of days) {
      if (day.date > task.dueDate || remaining <= 0) break;
      for (let i = 0; i < day.free.length && remaining > 0; i++) {
        const slot = day.free[i];
        while (remaining > 0 && day.used < dailyLimit && slot.end - slot.start > 0) {
          const duration = Math.min(blockSize, remaining, dailyLimit - day.used, slot.end - slot.start);
          if (duration < 15 && remaining >= 15) break;
          blocks.push({ taskId: task.id, date: day.date, start: timeKey(slot.start), end: timeKey(slot.start + duration), minutes: duration });
          remaining -= duration;
          day.used += duration;
          slot.start += duration + breakSize;
        }
      }
    }
    if (remaining > 0) unscheduled.push({ taskId: task.id, minutes: remaining, reason: 'No caben todos los minutos antes de la fecha límite con los días y límites actuales.' });
  }
  for (const task of tasks.filter(t => !t.done && t.dueDate < startDate)) unscheduled.push({ taskId: task.id, minutes: task.estimateMinutes, reason: 'La fecha límite ya pasó.' });
  return { blocks, unscheduled, scheduledMinutes: blocks.reduce((sum, block) => sum + block.minutes, 0) };
}

const safeText = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const safeId = v => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(v);
export function validateData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || data.version !== 1) throw new Error('Formato de respaldo no compatible.');
  const { courses, sessions, tasks, prefs } = data;
  if (!Array.isArray(courses) || !Array.isArray(sessions) || !Array.isArray(tasks) || courses.length > 100 || sessions.length > 500 || tasks.length > 1000) throw new Error('Listas inválidas o demasiado grandes.');
  const ids = new Set();
  for (const course of courses) {
    if (!safeId(course.id) || ids.has(course.id) || !safeText(course.name, 100) || !/^#[0-9a-fA-F]{6}$/.test(course.color || '')) throw new Error('Curso inválido o repetido.');
    ids.add(course.id);
  }
  const courseIds = new Set(ids);
  for (const session of sessions) {
    if (!safeId(session.id) || ids.has(session.id) || !courseIds.has(session.courseId) || !Number.isInteger(session.day) || session.day < 0 || session.day > 6 || toMinutes(session.start) === null || toMinutes(session.end) === null || toMinutes(session.start) >= toMinutes(session.end) || (session.room !== '' && !safeText(session.room, 80))) throw new Error('Bloque de horario inválido.');
    ids.add(session.id);
  }
  for (const task of tasks) {
    if (!safeId(task.id) || ids.has(task.id) || !courseIds.has(task.courseId) || !safeText(task.title, 140) || !parseDate(task.dueDate) || !PRIORITIES.includes(task.priority) || !Number.isInteger(task.estimateMinutes) || task.estimateMinutes < 15 || task.estimateMinutes > 10080 || typeof task.done !== 'boolean') throw new Error('Entrega inválida.');
    ids.add(task.id);
  }
  if (!prefs || toMinutes(prefs.start) === null || toMinutes(prefs.end) === null || toMinutes(prefs.start) >= toMinutes(prefs.end) || !Array.isArray(prefs.studyDays) || prefs.studyDays.some(d => !Number.isInteger(d) || d < 0 || d > 6) || new Set(prefs.studyDays).size !== prefs.studyDays.length || !['blockMinutes', 'breakMinutes', 'maxDailyMinutes'].every(key => Number.isInteger(prefs[key]))) throw new Error('Preferencias inválidas.');
  generateStudyPlan({ tasks: [], sessions: [], prefs, startDate: dateKey(new Date()), horizonDays: 1 });
  return { version: 1, courses: courses.map(({ id, name, color }) => ({ id, name: name.trim(), color })), sessions: sessions.map(({ id, courseId, day, start, end, room }) => ({ id, courseId, day, start, end, room: room || '' })), tasks: tasks.map(({ id, courseId, title, dueDate, priority, estimateMinutes, done }) => ({ id, courseId, title: title.trim(), dueDate, priority, estimateMinutes, done })), prefs: { start: prefs.start, end: prefs.end, blockMinutes: prefs.blockMinutes, breakMinutes: prefs.breakMinutes, maxDailyMinutes: prefs.maxDailyMinutes, studyDays: [...prefs.studyDays] } };
}

function icsEscape(value) { return String(value).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;'); }
function icsDate(date) { return date.replace(/-/g, ''); }
function icsUtc(date, time) { return new Date(`${date}T${time}:00`).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
function fold(line) {
  const encoder = new TextEncoder(); let out = '', current = '';
  for (const char of line) {
    if (encoder.encode(current + char).length > (out ? 74 : 75)) { out += current + '\r\n '; current = char; } else current += char;
  }
  return out + current;
}
export function toIcs({ data, plan, startDate, horizonDays = 14 }) {
  const byCourse = new Map(data.courses.map(c => [c.id, c]));
  const byTask = new Map(data.tasks.map(t => [t.id, t]));
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Brujula Academica//ES', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Brújula Académica'];
  function event(uid, summary, start, end, description = '') {
    lines.push('BEGIN:VEVENT', `UID:${uid}@brujula-academica`, `DTSTAMP:${now}`, start, end, `SUMMARY:${icsEscape(summary)}`, `DESCRIPTION:${icsEscape(description)}`, 'END:VEVENT');
  }
  for (let i = 0; i < horizonDays; i++) {
    const date = addDays(startDate, i), day = dayIndex(parseDate(date));
    for (const session of data.sessions.filter(s => s.day === day)) {
      event(`class-${session.id}-${date}`, `Clase · ${byCourse.get(session.courseId)?.name || 'Curso'}`, `DTSTART:${icsUtc(date, session.start)}`, `DTEND:${icsUtc(date, session.end)}`, session.room);
    }
  }
  for (const task of data.tasks.filter(t => !t.done && t.dueDate >= startDate && t.dueDate < addDays(startDate, horizonDays))) {
    event(`task-${task.id}`, `Entrega · ${task.title}`, `DTSTART;VALUE=DATE:${icsDate(task.dueDate)}`, `DTEND;VALUE=DATE:${icsDate(addDays(task.dueDate, 1))}`, byCourse.get(task.courseId)?.name || '');
  }
  for (const block of plan.blocks) {
    const task = byTask.get(block.taskId);
    event(`study-${block.taskId}-${block.date}-${block.start}`, `Estudio · ${task?.title || 'Tarea'}`, `DTSTART:${icsUtc(block.date, block.start)}`, `DTEND:${icsUtc(block.date, block.end)}`, task ? `Plan sugerido · ${byCourse.get(task.courseId)?.name || ''}` : 'Plan sugerido');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

