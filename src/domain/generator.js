// Deterministic sample data built around "now" (clients, appointments, reminders).
import { addDays, dtStr, parseDate, weekdayIdx } from '../core/dates.js';
import { mulberry32 } from '../core/prng.js';
import { digitsOnly, normalize } from '../core/strings.js';
import { DOCTORS, hoursFor, SVC } from './constants.js';
import { reminderMessage } from './reminders.js';

const FIRST_NAMES = ['Olivia', 'Liam', 'Emma', 'Noah', 'Ava', 'Ethan', 'Sophia', 'Mason', 'Isabella', 'Lucas', 'Mia', 'Logan',
  'Amelia', 'Elijah', 'Harper', 'Aiden', 'Evelyn', 'Daniel', 'Abigail', 'Henry', 'Emily', 'Jackson', 'Ella', 'Sebastian',
  'Grace', 'Mateo', 'Chloé', 'Leo', 'Owen', 'Nora', 'Samuel', 'Lily', 'Gabriel', 'Hannah', 'Julian', 'Aria', 'Isaac',
  'Layla', 'Wyatt', 'Riley', 'Ezra', 'Stella', 'Caleb', 'Hazel', 'Nathan', 'Aurora', 'Adrian', 'Violet', 'Andrés', 'Lucía',
  'José', 'Renée', 'Kenji', 'Priya', 'Arjun', 'Mei', 'Wei', 'Fatima', 'Omar', 'Amara', 'Kwame', 'Ingrid', 'Björn', 'Rosa',
  'Diego', 'Naomi', 'Theo', 'Camila', 'Marcus', 'Elena', 'Tomás', 'Sara', 'Malik', 'Yuki', 'Rachel', 'Peter', 'Linda',
  'Robert', 'Susan', 'David', 'Karen', 'Michael', 'Patricia', 'Thomas', 'Margaret', 'Hugo', 'Iris', 'Felix', 'June'];

const LAST_NAMES = ['Nguyen', 'Patel', 'Kim', 'Johnson', 'Williams', 'Brown', 'Garcia', 'Martinez', 'Lee', 'Walker', 'Hall',
  'Young', 'Allen', 'King', 'Wright', 'Lopez', 'Hill', 'Scott', 'Green', 'Adams', 'Baker', 'Nelson', 'Carter', 'Mitchell',
  'Pérez', 'Roberts', 'Turner', 'Phillips', 'Campbell', 'Parker', 'Evans', 'Edwards', 'Collins', 'Stewart', 'Morris',
  'Rogers', 'Reed', 'Cook', 'Morgan', 'Bell', 'Murphy', 'Bailey', 'Rivera', 'Cooper', 'Richardson', 'Cox', 'Howard',
  'Ward', 'Torres', 'Peterson', 'Gray', 'Ramírez', 'Watson', 'Haddad', 'Kowalski', 'Novak', 'Sato', 'Tanaka', 'Okonkwo',
  'Fischer', 'Schmidt', 'Rossi', 'Dubois', 'Larsen', 'Gonzalez', 'Herrera', 'Castillo', 'Vargas', 'Singh', 'Shah',
  "O'Brien", 'Sullivan', 'Becker', 'Hoffman', 'Chen', 'Ortiz', 'Muñoz', 'Nakamura', 'Ibrahim', 'Jensen', 'Lindgren'];

const NOTES = ['Prefers morning calls', 'Bring previous lab results', 'Allergic to latex', 'Interpreter requested (Spanish)',
  'Prefers text over calls', 'Running a few minutes late — called ahead', 'New insurance card on file',
  'Recheck blood pressure', 'Uses a wheelchair — ground-floor room', 'Wants the earliest slot next time',
  'Parent or guardian will attend', 'Bring list of current medications'];

/**
 * Deterministic sample data (seed 20261220) for today−14 … today+7, shaped around "now".
 * @param {string} today
 * @param {number} nowMin
 * @returns {import('./types.js').AppData}
 */
export function generateData(today, nowMin) {
  const rng = mulberry32(20261220);
  const rint = (a, b) => a + Math.floor(rng() * (b - a + 1));
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  const idNum = (prefix, n) => prefix + String(n).padStart(3, '0');
  const thisYear = parseDate(today).getFullYear();

  /* ---- clients ---- */
  const phonePool = [];
  for (const ac of ['415', '628', '510']) for (let n = 101; n <= 199; n++) phonePool.push('(' + ac + ') 555-0' + n);
  shuffle(phonePool);
  const usedPhones = new Set(['(415) 555-0123']);
  const nextPhone = () => { let p; do { p = phonePool.pop(); } while (usedPhones.has(p)); usedPhones.add(p); return p; };
  const fixed = [['Jane', 'Ortiz'], ['Zoë', 'Chen'], ['Luis', 'Muñoz']];
  const usedNames = new Set(fixed.map((n) => n.join(' ')));
  const names = fixed.slice();
  while (names.length < 120) {
    const f = pick(FIRST_NAMES), l = pick(LAST_NAMES), key = f + ' ' + l;
    if (usedNames.has(key)) continue;
    usedNames.add(key); names.push([f, l]);
  }
  const INVALID_PHONE_IDX = new Set([4, 57]); // exactly two clients with an 8-digit phone
  const clients = names.map(([firstName, lastName], i) => {
    const child = i >= 3 && rng() < 0.22;
    const birthYear = child ? rint(thisYear - 16, thisYear - 2) : rint(1944, thisYear - 20);
    let phone;
    if (i === 0) phone = '(415) 555-0123';
    else if (INVALID_PHONE_IDX.has(i)) phone = i === 4 ? '(415) 555-01' : '(510) 555-01';
    else phone = nextPhone();
    const slug = (x) => normalize(x).replace(/[^a-z]/g, '');
    const email = rng() < 0.75
      ? slug(firstName) + '.' + slug(lastName) + '@example.com'
      : slug(firstName).charAt(0) + slug(lastName) + rint(1, 99) + '@example.net';
    return {
      id: idNum('c', i + 1), firstName, lastName, phone, email, birthYear,
      createdAt: addDays(today, -rint(30, 900))
    };
  });
  const kids = clients.filter((c) => c.birthYear > thisYear - 18);
  const adults = clients.filter((c) => c.birthYear <= thisYear - 18);
  const weighted = (pool, nReg, w) => {
    const order = shuffle(pool.slice());
    const reg = new Set(order.slice(0, nReg).map((c) => c.id));
    reg.add('c001'); reg.add('c005'); // Jane Ortiz and an invalid-phone client are regulars
    const items = pool.map((c) => ({ c, w: reg.has(c.id) ? w : 1 }));
    const total = items.reduce((a, b) => a + b.w, 0);
    return () => { let r = rng() * total; for (const it of items) { r -= it.w; if (r < 0) return it.c; } return items[items.length - 1].c; };
  };
  const pickAdult = weighted(adults, 15, 7);
  const pickKid = weighted(kids.length ? kids : adults, 5, 4);

  /* ---- appointments ---- */
  const appts = [];
  const clientDays = new Set();
  const GAPS = [[0, 45], [15, 30], [30, 15], [60, 10]];
  const pickGap = () => { let r = rng() * 100; for (const [g, w] of GAPS) { r -= w; if (r < 0) return g; } return 0; };
  for (let off = -14; off <= 7; off++) {
    const date = addDays(today, off);
    const wd = weekdayIdx(date), weekend = wd === 0 || wd === 6;
    const { open, close } = hoursFor(date);
    const scale = off <= 0 ? 1 : 0.9 - (off - 1) * (0.5 / 6);
    for (const doc of DOCTORS) {
      const base = weekend ? rint(3, 5) : rint(7, 10);
      const target = Math.max(1, Math.round(base * scale));
      let t = open, count = 0, guard = 0;
      while (count < target && guard++ < 40) {
        t += pickGap();
        const svc = SVC[pick(doc.serviceIds)];
        if (t + svc.duration > close) break;
        let client = null;
        for (let k = 0; k < 6; k++) {
          const c = doc.id === 'd2' ? pickKid() : pickAdult();
          if (!clientDays.has(c.id + date)) { client = c; break; }
        }
        if (client) {
          clientDays.add(client.id + date);
          const created = dtStr(addDays(date, -rint(1, 21)), rint(32, 70) * 15);
          appts.push({
            id: '', clientId: client.id, doctorId: doc.id, serviceId: svc.id, date, start: t,
            duration: svc.duration, price: svc.price, status: 'confirmed',
            notes: rng() < 0.15 ? pick(NOTES) : '', arrivedAt: null, createdAt: created, updatedAt: created
          });
          count++;
        }
        t += svc.duration;
      }
    }
  }
  appts.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.doctorId < b.doctorId ? -1 : a.doctorId > b.doctorId ? 1 : a.start - b.start);
  appts.forEach((a, i) => { a.id = idNum('a', i + 1); });

  /* ---- statuses ---- */
  const todays = [];
  for (const a of appts) {
    if (a.date < today) {
      const r = rng();
      a.status = r < 0.85 ? 'done' : r < 0.91 ? 'no_show' : 'cancelled';
      if (a.status === 'done') a.arrivedAt = a.start - rint(2, 12);
    } else if (a.date > today) {
      a.status = rng() < 0.92 ? 'confirmed' : 'cancelled';
    } else todays.push(a);
  }
  todays.sort((a, b) => a.start - b.start || (a.doctorId < b.doctorId ? -1 : 1));
  const ended = todays.filter((a) => a.start + a.duration <= nowMin);
  const inProgress = todays.filter((a) => a.start <= nowMin && nowMin < a.start + a.duration);
  const later = todays.filter((a) => a.start > nowMin);
  for (const a of ended) {
    a.status = rng() < 0.06 ? 'no_show' : 'done';
    if (a.status === 'done') a.arrivedAt = a.start - rint(2, 12);
  }
  if (ended.length && !ended.some((a) => a.status === 'no_show')) {
    const a = ended[Math.floor(rng() * ended.length)];
    a.status = 'no_show'; a.arrivedAt = null;
  }
  for (const a of inProgress) { a.status = 'checked_in'; a.arrivedAt = a.start - 5; }
  for (const a of later) a.status = 'confirmed';
  if (later.length && later[0].start <= nowMin + 30) {
    later[0].status = 'checked_in';
    later[0].arrivedAt = Math.max(0, Math.min(later[0].start - 5, nowMin - 3));
  }
  const cancelPool = later.filter((a) => a.status === 'confirmed');
  const cx = cancelPool.length ? cancelPool : ended.filter((a) => a.status === 'done'); // keep the forced no-show
  if (cx.length) { const a = cx[Math.floor(rng() * cx.length)]; a.status = 'cancelled'; a.arrivedAt = null; }

  /* ---- reminders ---- */
  const clientById = Object.fromEntries(clients.map((c) => [c.id, c]));
  const reminders = [];
  const nowS = dtStr(today, nowMin);
  const from = addDays(today, -3), to = addDays(today, 7);
  for (const a of appts) {
    if (a.status === 'cancelled' || a.date < from || a.date > to) continue;
    const scheduledAt = dtStr(addDays(a.date, -1), a.start);
    const rem = { id: idNum('r', reminders.length + 1), appointmentId: a.id, channel: 'sms', status: 'pending', scheduledAt, sentAt: null, error: null, attemptedAt: null };
    if (scheduledAt <= nowS) {
      const bad = digitsOnly(clientById[a.clientId].phone).length < 10;
      if (bad || rng() < 0.04) {
        rem.status = 'failed';
        rem.error = bad ? 'Invalid phone number' : 'Carrier rejected message';
        rem.attemptedAt = scheduledAt;
      } else {
        rem.status = 'sent';
        rem.sentAt = dtStr(addDays(a.date, -1), a.start + 1);
      }
    }
    if (rem.status !== 'pending') rem.text = reminderMessage(rem, a, clientById[a.clientId]);
    reminders.push(rem);
  }

  return { clients, appointments: appts, reminders, nextId: { c: clients.length + 1, a: appts.length + 1, r: reminders.length + 1 } };
}
