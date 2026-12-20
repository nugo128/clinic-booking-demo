// Clinic reference data: doctors, services, status labels, slot size, opening hours.
import { weekdayIdx } from '../core/dates.js';

export const DOCTORS = [
  { id: 'd1', name: 'Dr. Maya Okafor', short: 'Dr. Okafor', last: 'Okafor', specialty: 'Family medicine', serviceIds: ['s1', 's2', 's3', 's5'] },
  { id: 'd2', name: 'Dr. Daniel Reyes', short: 'Dr. Reyes', last: 'Reyes', specialty: 'Pediatrics', serviceIds: ['s1', 's2', 's4', 's5'] },
  { id: 'd3', name: 'Dr. Hannah Lindqvist', short: 'Dr. Lindqvist', last: 'Lindqvist', specialty: 'Dermatology', serviceIds: ['s2', 's6', 's7'] },
  { id: 'd4', name: 'Dr. Samuel Brooks', short: 'Dr. Brooks', last: 'Brooks', specialty: 'Sports medicine', serviceIds: ['s1', 's2', 's8'] }
];

export const SERVICES = [
  { id: 's1', name: 'GP consultation', sms: 'GP consultation', duration: 30, price: 85 },
  { id: 's2', name: 'Follow-up visit', sms: 'follow-up visit', duration: 15, price: 45 },
  { id: 's3', name: 'Annual physical', sms: 'annual physical', duration: 60, price: 180 },
  { id: 's4', name: 'Child wellness check', sms: 'child wellness check', duration: 30, price: 95 },
  { id: 's5', name: 'Vaccination', sms: 'vaccination', duration: 15, price: 40 },
  { id: 's6', name: 'Skin check', sms: 'skin check', duration: 30, price: 120 },
  { id: 's7', name: 'Mole removal', sms: 'mole removal', duration: 45, price: 260 },
  { id: 's8', name: 'Physio session', sms: 'physio session', duration: 45, price: 110 }
];

export const DOC = Object.fromEntries(DOCTORS.map((d) => [d.id, d]));

export const SVC = Object.fromEntries(SERVICES.map((x) => [x.id, x]));

export const STATUS_LABEL = { confirmed: 'Confirmed', checked_in: 'Checked in', done: 'Done', no_show: 'No-show', cancelled: 'Cancelled' };

export const BLOCKING = new Set(['confirmed', 'checked_in', 'done']);

export const REM_LABEL = { pending: 'Pending', sending: 'Sending', sent: 'Sent', failed: 'Failed' };

export const SLOT = 15;

export const CLINIC_PHONE = '(415) 555-0100';

/**
 * Opening hours for a date: Mon–Fri 8:00–18:00, Sat–Sun 9:00–14:00.
 * @param {string} date
 * @returns {{open: number, close: number}}
 */
export function hoursFor(date) {
  const wd = weekdayIdx(date);
  return (wd === 0 || wd === 6) ? { open: 9 * 60, close: 14 * 60 } : { open: 8 * 60, close: 18 * 60 };
}
