// What a student reads about the data of River Kayaks: each case in words (already in the database, tried, asked by the rule,
// outcome), the rows of a rule in short lines, and the rentals on a table of their own. The values are held to the database by
// tests/publicProjects.test.ts, which reads the phrases below: "Otter is In", "Rental 1: Eel, 2 h, from 1 July 09:00, not
// returned", "single rate 8.00 an hour, 1 January to 31 May", "SUMMER10 is 10% off", "Otter becomes Out".
import type { Situation, StepTimeline } from './types'

const s = (have: string, tries: string, rule: string, ok: boolean, result?: string, ref?: string): Situation =>
  ({ have, tries, rule, ok, ...(result && { result }), ...(ref && { ref }) })

const IN = 'only a kayak that is In can go out'
const OPTIONAL = 'a voucher is optional'
const UNKNOWN = 'an unknown code is saved as NULL'
const PRICE = 'hours × the rate of that day, less the voucher'
const NORATE = 'no rate for that day: the row is left out'
const ONCE = 'a kayak asked for once in the command'
const TWICE = 'two rows for one kayak: neither is saved'
const OPEN = 'an open rental may change hours and returned_at'
const SHUT = 'a returned rental never changes'
const GOES = 'a saved rental makes its kayak Out'
const BACK = 'a return makes the kayak In'
const BROKEN = 'a kayak in repair stays in repair'

const R1 = 'Rental 1: Eel, 2 h, from 1 July 09:00, not returned'
const R2X = 'Rental 2: Otter, 3 h, from 20 June 10:00, [[returned 20 June 13:00]]'
const SINGLE_OLD = 'single rate 8.00 an hour, 1 January to 31 May'
const SINGLE = 'single rate 10.00 an hour, 1 June to no end'
const at = '10 July 10:00'
const dec = '5 December 10:00'

export const CASE_SITUATIONS: Record<string, Situation[]> = {
  '1a': [s('Otter is In', `Otter for Rita, 2 h, ${at}`, IN, true)],
  '1b': [s('Pike is [[Repair]]', `Pike for Rita, 2 h, ${at}`, IN, false)],
  '1c': [
    s('Otter is In', `Otter for Rita, 2 h, ${at}`, IN, true),
    s('Pike is [[Repair]]', `Pike for Tomas, 2 h, ${at}`, IN, false),
    s('Eel is [[Out]]', `Eel for Tomas, 1 h, ${at}`, IN, false),
    s('Seal is In', `Seal for Ines, 1 h, ${at}`, IN, true),
  ],
  '1d': [s('No kayak is a raft', `one rental for every raft, 1 h, ${at}`, 'a command with no rows is no error', false, 'no rows to save, no error')],

  '2a': [s('Otter is In; SUMMER10 is 10% off', `Otter for Rita with SUMMER10, 2 h, ${at}`, OPTIONAL, true, 'saved with SUMMER10')],
  '2b': [s('Otter is In', `Otter for Rita, no voucher, 2 h, ${at}`, OPTIONAL, true, 'saved, voucher NULL')],
  '2c': [
    s('Otter is In; FRIEND25 is 25% off', `Otter for Rita with FRIEND25, 2 h, ${at}`, OPTIONAL, true, 'saved with FRIEND25'),
    s('Heron is In; WINTER99 is not a voucher', `Heron for Tomas with [[WINTER99]], 2 h, ${at}`, UNKNOWN, true, 'saved, voucher NULL'),
    s('Seal is In', `Seal for Ines, no voucher, 2 h, ${at}`, OPTIONAL, true, 'saved, voucher NULL'),
    s('Pike is [[Repair]]; SUMMER10 is 10% off', `Pike for Ines with SUMMER10, 2 h, ${at}`, IN, false),
  ],

  '3a': [s(SINGLE, `Otter for Rita, 2 h, ${at}`, PRICE, true, 'saved, price 20.00')],
  '3b': [s(SINGLE_OLD, 'Otter for Rita, 2 h, 31 May 18:30', PRICE, true, 'saved, price 16.00')],
  '3c': [s(SINGLE, 'Otter for Rita, 2 h, 1 June 00:00', PRICE, true, 'saved, price 20.00')],
  '3d': [
    s(`${SINGLE}; FRIEND25 is 25% off`, `Otter for Rita with FRIEND25, 3 h, ${dec}`, PRICE, true, 'saved, price 22.50'),
    s('double rate 15.00 an hour, 1 January to no end; WINTER99 is not a voucher', `Seal for Tomas with WINTER99, 2 h, ${dec}`, PRICE, true, 'saved, price 30.00'),
    s('sea rate 20.00 an hour, 1 April to 31 October', 'Manta for Ines, 2 h, [[5 December 10:00]]', NORATE, false),
  ],

  '4a': [
    s('Otter is In', `[[Otter]] for Rita, 2 h, ${at}`, TWICE, false),
    s('Otter is In', `[[Otter]] for Tomas, 1 h, ${at}`, TWICE, false),
    s('Heron is In', `Heron for Ines, 2 h, ${at}`, ONCE, true),
  ],
  '4b': [
    s('Otter is In', `Otter for Rita, 2 h, ${at}`, ONCE, true),
    s('Heron is In', `Heron for Rita, 2 h, ${at}`, ONCE, true),
    s('Seal is In', `Seal for Rita, 2 h, ${at}`, ONCE, true),
  ],
  '4c': [
    s('Seal is In', `[[Seal]] for Rita, 2 h, ${at}`, TWICE, false),
    s('Seal is In', `[[Seal]] for Rita, 2 h, ${at}`, TWICE, false),
    s('Seal is In', `[[Seal]] for Tomas, 2 h, ${at}`, TWICE, false),
    s('Otter is In', `[[Otter]] for Rita with SUMMER10, 2 h, ${at}`, TWICE, false),
    s('Otter is In', `[[Otter]] for Tomas, 2 h, ${at}`, TWICE, false),
    s('Manta is In', `Manta for Ines, 2 h, ${at}`, ONCE, true),
  ],
  '4d': [
    s('Manta is In', `[[Manta]] for Rita, 2 h, ${at}`, TWICE, false),
    s('Manta is In', '[[Manta]] for Tomas, 2 h, 10 December 10:00', TWICE, false),
    s('Heron is In', `Heron for Ines, 2 h, ${at}`, ONCE, true),
  ],

  '5a': [s(R1, 'set returned_at to 1 July 11:00', OPEN, true, 'returned', '1')],
  '5b': [s(R2X, 'set hours to 9', SHUT, false, 'not changed', '2')],
  '5c': [
    s(R1, 'add 1 to hours', OPEN, true, 'hours become 3', '1'),
    s(R2X, 'add 1 to hours', SHUT, false, 'not changed', '2'),
  ],
  '5d': [s(R2X, 'set returned_at to NULL', SHUT, false, 'not changed', '2')],
  '5e': [
    s(R1, 'set returned_at to 1 July 11:00', OPEN, true, 'returned', '1'),
    s('Rental 1: Eel, 2 h, from 1 July 09:00, [[returned 1 July 11:00]]', 'then set hours to 9', SHUT, false, 'not changed', '1'),
  ],
  '5f': [
    s(R1, 'add 1 to hours, set kayak_id to 2 and price to 0', OPEN, true, 'hours become 3, nothing else changes', '1'),
    s(R2X, 'add 1 to hours, set kayak_id to 2 and price to 0', SHUT, false, 'not changed', '2'),
  ],

  '6a': [
    s('Otter is In', `Otter for Rita, 2 h, ${at}`, GOES, true, 'saved, Otter becomes Out'),
    s('Seal is In', `Seal for Tomas, 2 h, ${at}`, GOES, true, 'saved, Seal becomes Out'),
    s('Pike is [[Repair]]', `Pike for Ines, 2 h, ${at}`, IN, false, 'not saved, Pike stays Repair'),
  ],
  '6b': [s(`${R1}. Eel is Out`, 'return rental 1 at 1 July 11:00', BACK, true, 'returned, Eel becomes In', '1')],
  '6c': [
    s('Eel is Out', 'the shop sets Eel to Repair', 'the shop may set a status by hand', true, 'Eel becomes Repair'),
    s(`${R1}. Eel is [[Repair]]`, 'return rental 1 at 1 July 11:00', BROKEN, true, 'returned, Eel stays Repair', '1'),
  ],
  '6d': [s(`${R1}. Eel is Out`, 'set hours to 5', 'a change of hours changes no status', true, 'saved, Eel stays Out', '1')],
  '6e': [
    s('Heron is In', `Heron for Rita, 2 h, ${at}`, GOES, true, 'saved, Heron becomes Out'),
    s('Heron is [[Out]]', `then Heron for Ines, 1 h, ${at}`, IN, false, 'not saved, Heron stays Out'),
  ],
  '6f': [
    s('Otter is In', `[[Otter]] for Rita, 2 h, ${at}`, TWICE, false, 'not saved, Otter stays In'),
    s('Otter is In', `[[Otter]] for Tomas, 2 h, ${at}`, TWICE, false, 'not saved, Otter stays In'),
    s('Seal is In', `Seal for Ines, 2 h, ${at}`, GOES, true, 'saved, Seal becomes Out'),
  ],
  '6g': [
    s('Otter is In', `Otter for Rita, 2 h, ${at}`, GOES, true, 'saved, Otter becomes Out'),
    s('Eel is Out', 'the shop sets Eel to Repair', 'the shop may set a status by hand', true, 'Eel becomes Repair'),
    s('Otter is Out. Eel is [[Repair]]', 'return both open rentals at 10 July 12:00', BROKEN, true, 'both returned, Otter becomes In, Eel stays Repair', '1'),
  ],
  '6h': [
    s(`${R1}. Eel is Out`, 'return at 1 July 11:00, add 1 to hours, set kayak_id to 2', OPEN, true, 'returned with 3 hours, still kayak 6, Eel becomes In', '1'),
    s(R2X, 'the same command reaches this rental too', SHUT, false, 'not changed', '2'),
  ],
}

/** The rentals of the start as a table. `tableOnly`: the rentals are on different days, and a time line draws one day. */
const RENTALS: StepTimeline = {
  table: 'rentals', id: 'rental_id', name: 'Rental', start: 'start_at', end: 'returned_at',
  status: "CASE WHEN returned_at IS NULL THEN 'Out' ELSE 'Returned' END", open: 'Out',
  group: '(SELECT k.name FROM kayaks k WHERE k.kayak_id = rentals.kayak_id)',
  groupName: 'Kayak',
  tableOnly: true,
}

const VOUCHERS = 'SUMMER10: 10% off.\nFRIEND25: 25% off.\nAny other code is not a voucher.'
const NEW_ROWS = 'A rule about new rentals: it looks at the rows of the command.\nThe 2 rentals that are already there do not change.'

export const STEP_WORDS: Record<string, { about: Record<string, string>; timeline?: StepTimeline }> = {
  'only-in': {
    about: {
      rentals: 'Rental 1: Eel, still out (returned_at is NULL).\nRental 2: Otter, already returned.\nA new rental gets rental_id 3 or higher.',
      kayaks: 'Otter, Heron, Seal and Manta are In.\nPike is in Repair.\nEel is Out.',
    },
    timeline: RENTALS,
  },
  voucher: {
    about: {
      rentals: `${NEW_ROWS}\nvoucher_code may be NULL: no voucher.`,
      vouchers: VOUCHERS,
    },
  },
  price: {
    about: {
      rentals: 'start_at holds a day and a time.\nprice is worked out by the trigger, nobody types it.',
      kayaks: 'Otter and Heron are single kayaks.\nSeal is a double.\nManta is a sea kayak.',
      rates: 'single: 8.00 an hour from 1 January to 31 May.\nsingle: 10.00 from 1 June, no end.\ndouble: 15.00 from 1 January, no end.\nsea: 20.00 from 1 April to 31 October.',
      vouchers: VOUCHERS,
    },
  },
  twice: {
    about: { rentals: 'All rows of one INSERT arrive together.\nThe rows to compare are the new ones, not the 2 rentals already there.' },
  },
  closed: {
    about: { rentals: 'Rental 1: open, returned_at is NULL.\nRental 2: finished, returned on 20 June 13:00.' },
    timeline: RENTALS,
  },
  status: {
    about: {
      rentals: 'Rental 1: Eel, open.\nRental 2: Otter, finished.',
      kayaks: 'Eel is Out, because rental 1 is open.\nPike is in Repair.\nThe other four are In.',
    },
    timeline: RENTALS,
  },
}
