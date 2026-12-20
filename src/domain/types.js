// JSDoc type definitions for the domain model (no runtime code). Referenced as import('./types.js').Name.

/**
 * @typedef {object} Doctor
 * @property {string} id            'd1'…'d4'
 * @property {string} name          'Dr. Maya Okafor'
 * @property {string} short         'Dr. Okafor'
 * @property {string} last          'Okafor'
 * @property {string} specialty
 * @property {string[]} serviceIds  services this doctor offers
 */

/**
 * @typedef {object} Service
 * @property {string} id
 * @property {string} name      'GP consultation'
 * @property {string} sms       name as used mid-sentence in the SMS template
 * @property {number} duration  minutes (multiple of 15)
 * @property {number} price     USD, whole dollars
 */

/**
 * @typedef {object} Client
 * @property {string} id            'c001'
 * @property {string} firstName
 * @property {string} lastName
 * @property {string} phone         '(415) 555-0123'
 * @property {string} email         '' for clients created in the booking dialog
 * @property {number|null} birthYear
 * @property {string} createdAt     'YYYY-MM-DD'
 */

/** @typedef {'confirmed'|'checked_in'|'done'|'no_show'|'cancelled'} Status */

/**
 * @typedef {object} Appointment
 * @property {string} id            'a001'
 * @property {string} clientId
 * @property {string} doctorId
 * @property {string} serviceId
 * @property {string} date          local 'YYYY-MM-DD'
 * @property {number} start         minutes from midnight
 * @property {number} duration      copied from the service on save
 * @property {number} price         copied from the service on save
 * @property {Status} status
 * @property {string} notes
 * @property {number|null} arrivedAt minutes from midnight
 * @property {string} createdAt     local 'YYYY-MM-DDTHH:MM'
 * @property {string} updatedAt
 */

/**
 * @typedef {object} Reminder
 * @property {string} id
 * @property {string} appointmentId
 * @property {'sms'} channel
 * @property {'pending'|'sent'|'failed'} status
 * @property {string} scheduledAt   local 'YYYY-MM-DDTHH:MM'
 * @property {string|null} sentAt
 * @property {string|null} error
 * @property {string|null} attemptedAt
 * @property {string} [text]      the message as sent (set on send/retry)
 */

/**
 * @typedef {object} AppData
 * @property {Client[]} clients
 * @property {Appointment[]} appointments
 * @property {Reminder[]} reminders
 * @property {{c: number, a: number, r: number}} nextId
 */

/**
 * Everything a pure rule needs; the state layer fills it from current data and the clock.
 * @typedef {object} RuleCtx
 * @property {Appointment[]} appointments
 * @property {Client[]} clients
 * @property {string} today          local 'YYYY-MM-DD'
 * @property {number} nowMin         minutes from midnight
 * @property {boolean} [checkOverlap] canTransition only; false skips the overlap check
 */

/**
 * Booking form values.
 * @typedef {object} BookingDraft
 * @property {string} [id]           existing appointment id = edit mode
 * @property {'existing'|'new'} [clientMode]
 * @property {string|null} [clientId]
 * @property {string} [firstName]
 * @property {string} [lastName]
 * @property {string} [phone]
 * @property {string} serviceId
 * @property {string} doctorId
 * @property {string} date
 * @property {number|string|null} start  minutes or 'HH:MM'
 * @property {string} [notes]
 */

export {};
