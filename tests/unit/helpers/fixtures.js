// Tiny hand-built data sets for rule tests. Dates: 2026-12-21 is a Monday, 2026-12-26 a Saturday.

export const TODAY = '2026-12-21';

/** @returns {import('../../../src/domain/types.js').Client[]} */
export function clients() {
  return [
    { id: 'c001', firstName: 'Jane', lastName: 'Ortiz', phone: '(415) 555-0123', email: 'jane.ortiz@example.com', birthYear: 1986, createdAt: '2025-01-01' },
    { id: 'c002', firstName: 'Zoë', lastName: 'Chen', phone: '(628) 555-0150', email: 'zoe.chen@example.com', birthYear: 1990, createdAt: '2025-01-01' },
    { id: 'c003', firstName: 'Luis', lastName: 'Muñoz', phone: '(510) 555-01', email: 'luis.munoz@example.com', birthYear: 1970, createdAt: '2025-01-01' }
  ];
}

let seq = 0;
/** Build an appointment with sensible defaults. */
export function appt(over) {
  seq += 1;
  return Object.assign({
    id: 'x' + seq, clientId: 'c001', doctorId: 'd1', serviceId: 's1', date: '2026-12-22', start: 600, duration: 30, price: 85,
    status: 'confirmed', notes: '', arrivedAt: null, createdAt: '2026-12-01T09:00', updatedAt: '2026-12-01T09:00'
  }, over);
}

/** Full rule context. */
export function ctx(appointments, over) {
  return Object.assign({ appointments: appointments || [], clients: clients(), today: TODAY, nowMin: 630 }, over);
}
