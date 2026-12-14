import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, dateKey, findSessionConflicts, generateStudyPlan, parseDate, toIcs, validateData } from '../core.mjs';

const base = '2026-12-14'; // lunes
const prefs = { start: '08:00', end: '12:00', blockMinutes: 50, breakMinutes: 10, maxDailyMinutes: 100, studyDays: [0, 1, 2, 3, 4] };
const tasks = [{ id: 't1', courseId: 'c1', title: 'Informe', dueDate: '2026-12-15', priority: 'alta', estimateMinutes: 100, done: false }];
const sessions = [{ id: 's1', courseId: 'c1', day: 0, start: '08:00', end: '09:00', room: '' }];
const data = { version: 1, courses: [{ id: 'c1', name: 'Redes', color: '#aabbcc' }], sessions, tasks, prefs };

test('date arithmetic respects real calendar dates', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(dateKey(parseDate('2028-02-29')), '2028-02-29');
  assert.equal(parseDate('2027-02-29'), null);
});
test('detects overlapping classes but not adjacent classes', () => {
  assert.equal(findSessionConflicts([...sessions, { ...sessions[0], id: 's2', start: '08:30', end: '09:30' }]).length, 1);
  assert.equal(findSessionConflicts([...sessions, { ...sessions[0], id: 's2', start: '09:00', end: '09:30' }]).length, 0);
});
test('schedule avoids classes, caps daily minutes, and orders by deadline', () => {
  const result = generateStudyPlan({ tasks, sessions, prefs, startDate: base, horizonDays: 2 });
  assert.equal(result.scheduledMinutes, 100);
  assert.deepEqual(result.blocks.map(b => [b.date, b.start, b.end]), [['2026-12-14', '09:00', '09:50'], ['2026-12-14', '10:00', '10:50']]);
  assert.equal(result.unscheduled.length, 0);
});
test('reports overdue and work that does not fit', () => {
  const result = generateStudyPlan({ tasks: [{ ...tasks[0], estimateMinutes: 200 }, { ...tasks[0], id: 'old', dueDate: '2026-12-13' }], sessions, prefs, startDate: base, horizonDays: 1 });
  assert.equal(result.scheduledMinutes, 100);
  assert.deepEqual(result.unscheduled.map(x => [x.taskId, x.minutes]), [['t1', 100], ['old', 100]]);
});
test('avoids past time today and schedules short final remainder', () => {
  const result = generateStudyPlan({ tasks: [{ ...tasks[0], estimateMinutes: 55 }], sessions: [], prefs, startDate: base, horizonDays: 1, nowTime: '09:30' });
  assert.deepEqual(result.blocks.map(b => [b.start, b.end]), [['09:30', '10:20'], ['10:30', '10:35']]);
  assert.equal(result.unscheduled.length, 0);
});
test('validates backups and removes unknown fields', () => {
  assert.deepEqual(validateData({ ...data, unknown: 'ignored' }), data);
  assert.throws(() => validateData({ ...data, tasks: [{ ...tasks[0], title: '<script>', courseId: 'missing' }] }), /Entrega inválida/);
  assert.throws(() => validateData({ ...data, sessions: [...sessions, { ...sessions[0] }] }), /Bloque de horario inválido/);
  assert.throws(() => validateData({ ...data, version: 2 }), /no compatible/);
});
test('ICS exports classes, tasks and study blocks with CRLF and escaping', () => {
  const study = generateStudyPlan({ tasks, sessions, prefs, startDate: base, horizonDays: 2 });
  const ics = toIcs({ data, plan: study, startDate: base, horizonDays: 2 });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261215/);
  assert.match(ics, /SUMMARY:Clase · Redes/);
  assert.match(ics, /SUMMARY:Estudio · Informe/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 4);
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
});

