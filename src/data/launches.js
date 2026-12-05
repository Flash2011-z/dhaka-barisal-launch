// Every launch in the game. Names and colours are easy to change here.
// Colours are a first guess: send photos and they can be matched exactly.
//   len / beam   size in metres          decks   passenger decks above the hull
//   capacity     licensed passengers     speed / turn / stab   1 = average
export const LAUNCHES = [
  // M Khan-7 and Adventure-9 are copied from photos (style: drawn by deckSideStyled in launchBuilder.js)
  {
    id: 'mkhan7', name: 'M KHAN-7', bn: 'এম.খান-৭',
    len: 86, beam: 14, decks: 4, capacity: 900,
    speed: 1.0, turn: 1.0, stab: 1.0,
    style: 'mkhan', fore: 0.66, tier: 0.01, lattice: true,
    // all white, a teal band at the waterline, red-and-blue diagonal stripes up the side
    hull: '#f5f5f1', boot: '#2e8f86', bottom: '#6e2f25', stripe: '#f5f5f1', stripe2: '#1d4f9c', slab: '#f5f5f1', roof: '#e8e8e3', funnel: '#c8102e',
    diag: ['#d2232a', '#1d4f9c'],
    nameCol: '#1d4f9c', wallCol: '#1d4f9c',
    walls: [null, 'এম.খান-৭', 'বরিশাল-ঢাকা-বরিশাল', null],
    // fronts: the board on the front of each deck edge, from the lowest up
    fronts: [['বরিশাল-ঢাকা-বরিশাল', '#d2232a'], ['M.KHAN-7', '#1d4f9c'], ['এম.খান-৭', '#e3a800'], null],
    logo: 'M', buoys: 0.1,
    board: { bg: '#f5f5f1', fg: '#ff2a6a', frame: '#f5f5f1' }, boardText: 'এম.খান-৭'
  },
  {
    id: 'sundarban16', name: 'SUNDARBAN-16', bn: 'সুন্দরবন-১৬',
    len: 82, beam: 14, decks: 4, capacity: 1100,
    speed: 0.95, turn: 0.85, stab: 1.15,
    hull: '#ffffff', boot: '#8a1c1c', bottom: '#1b1b1b', stripe: '#0a7b3e', stripe2: '#f2b705', roof: '#0a7b3e', funnel: '#f2b705'
  },
  {
    id: 'adventure9', name: 'ADVENTURE-9', bn: 'এ্যাডভেঞ্চার-৯',
    len: 84, beam: 14, decks: 3, capacity: 1000,
    speed: 1.08, turn: 0.95, stab: 0.95,
    style: 'adventure', fore: 0.62, tier: 0.006,
    // white, openings outlined in light blue, a light-blue stripe over a grey hull, rust-red at the waterline
    hull: '#f6f7f5', lower: '#7c8783', boot: '#74291f', bottom: '#3b2723', stripe: '#56b6dc', stripe2: '#56b6dc', slab: '#f6f7f5', roof: '#eceeed', funnel: '#56b6dc',
    trim: '#56b6dc', curtains: '#d6cbc4',
    nameCol: '#d8232a', nameEdge: '#2a62b8', wallCol: '#d8232a',
    walls: [null, 'M.V.ADVENTURE-9', 'বরিশাল·ঢাকা·বরিশাল'],
    fronts: [['বরিশাল-ঢাকা-বরিশাল', '#d8232a'], null, ['এ্যাডভেঞ্চার-৯', '#d8232a']],
    bandLine: '#56b6dc', roofOver: 1.6, signs: true, buoys: 0.55, glow: '#c8ffd8',
    logo: 'N', company: 'মেসার্স নিজাম শিপিং লাইন্স',
    ceil: ['#2dff6e', '#d040ff'], pillars: ['#7d5bd6', '#7d5bd6', '#3fb6a8'],
    board: { bg: '#c8a64e', fg: '#5a2390', frame: '#7a5a20' }, boardText: 'এ্যাডভেঞ্চার-৯'
  },
  {
    id: 'parabat12', name: 'PARABAT-12', bn: 'পারাবত-১২',
    len: 76, beam: 13, decks: 3, capacity: 950,
    speed: 1.03, turn: 1.05, stab: 0.92,
    hull: '#f6f3ec', band: '#a8bdb0', boot: '#6a2a1c', bottom: '#1a1a1a', stripe: '#7a1f5c', stripe2: '#3aa0d8', roof: '#3aa0d8', funnel: '#7a1f5c'
  },
  {
    id: 'kirtonkhola10', name: 'KIRTONKHOLA-10', bn: 'কীর্তনখোলা-১০',
    len: 70, beam: 12, decks: 3, capacity: 800,
    speed: 1.05, turn: 1.15, stab: 0.9,
    hull: '#f1efe6', band: '#b6c3bd', boot: '#0f6b5e', bottom: '#151515', stripe: '#0f6b5e', stripe2: '#d93a3a', roof: '#d93a3a', funnel: '#0f6b5e'
  },
  {
    id: 'sundarban11', name: 'SUNDARBAN-11', bn: 'সুন্দরবন-১১',
    len: 80, beam: 14, decks: 4, capacity: 1050,
    speed: 0.97, turn: 0.88, stab: 1.12,
    hull: '#ffffff', boot: '#8a1c1c', bottom: '#1b1b1b', stripe: '#0a7b3e', stripe2: '#c8102e', roof: '#c8102e', funnel: '#0a7b3e'
  },

  // ---- Dhaka to Chandpur launches ----
  // Real launches on the Sadarghat to Chandpur timetable (several sailings a day, about 4 hours).
  // They are smaller than the overnight Barisal launches: three decks, a shorter hull, fewer cabins.
  // Sizes and colours are first guesses: send photos and they can be matched exactly.
  {
    id: 'sonartori1', name: 'SONAR TORI-1', bn: 'সোনার তরী-১',
    len: 62, beam: 11, decks: 3, capacity: 750,
    speed: 1.02, turn: 1.1, stab: 0.92,
    hull: '#fbfaf4', band: '#e8d9a8', boot: '#7a2418', bottom: '#181818', stripe: '#c98a12', stripe2: '#c8102e', roof: '#c98a12', funnel: '#c8102e'
  },
  {
    id: 'eagle7', name: 'EAGLE-7', bn: 'ঈগল-৭',
    len: 64, beam: 11, decks: 3, capacity: 800,
    speed: 1.06, turn: 1.08, stab: 0.9,
    hull: '#f7f8f6', band: '#b9cbe0', boot: '#1f3f78', bottom: '#151515', stripe: '#1f4fa8', stripe2: '#e2b400', roof: '#1f4fa8', funnel: '#e2b400'
  },
  {
    id: 'rafrafa2', name: 'RAFRAFA-2', bn: 'রফরফ-২',
    len: 66, beam: 11.5, decks: 3, capacity: 850,
    speed: 1.0, turn: 1.04, stab: 0.95,
    hull: '#f5f6f2', boot: '#6b1f1f', bottom: '#1a1a1a', stripe: '#178a4a', stripe2: '#d93a3a', roof: '#178a4a', funnel: '#d93a3a'
  },
  {
    id: 'imamhasan5', name: 'IMAM HASAN-5', bn: 'ইমাম হাসান-৫',
    len: 60, beam: 10.5, decks: 3, capacity: 700,
    speed: 1.04, turn: 1.12, stab: 0.88,
    hull: '#f8f6ef', band: '#c6d8c9', boot: '#0f5a3c', bottom: '#141414', stripe: '#0f6b47', stripe2: '#f2b705', roof: '#0f6b47', funnel: '#0f6b47'
  },
  {
    id: 'moyur7', name: 'MOYUR-7', bn: 'ময়ূর-৭',
    len: 64, beam: 11, decks: 3, capacity: 800,
    speed: 0.98, turn: 1.02, stab: 0.97,
    hull: '#f4f6f6', boot: '#1d5f73', bottom: '#151515', stripe: '#1b8fa3', stripe2: '#6b2c91', roof: '#1b8fa3', funnel: '#6b2c91'
  },
  {
    id: 'meghnarani', name: 'MEGHNA RANI', bn: 'মেঘনা রানী',
    len: 58, beam: 10.5, decks: 3, capacity: 650,
    speed: 0.96, turn: 1.12, stab: 0.9,
    hull: '#faf8f2', band: '#d9c2c2', boot: '#7c1c2a', bottom: '#191919', stripe: '#9c1f3a', stripe2: '#2a62b8', roof: '#9c1f3a', funnel: '#2a62b8'
  }
];

// Which launches run which route. A launch only appears on its own route: as the player's choice,
// as the rival, and moored at the ghats.
//   barisal    Sadarghat to Barisal overnight, calling at Chandpur on the way (on the Barisal timetable)
//   chandpur   Sadarghat to Chandpur, the day launches that end at Chandpur and lie at its ghat
export const FLEETS = {
  barisal: ['mkhan7', 'sundarban16', 'adventure9', 'parabat12', 'kirtonkhola10', 'sundarban11'],
  chandpur: ['sonartori1', 'eagle7', 'rafrafa2', 'imamhasan5', 'moyur7', 'meghnarani']
};
// the board on the front of the lowest deck says the launch's own route
const BOARDS = { barisal: 'ঢাকা - বরিশাল - ঢাকা', chandpur: 'ঢাকা - চাঁদপুর - ঢাকা' };
for (const [f, ids] of Object.entries(FLEETS)) for (const id of ids) {
  const l = LAUNCHES.find((x) => x.id === id);
  if (l) { l.fleet = f; l.routeBoard = BOARDS[f]; }
}
// the launches of a fleet (falls back to every launch for a fleet that is not listed)
export const fleetOf = (f) => (FLEETS[f] || LAUNCHES.map((l) => l.id)).map((id) => LAUNCHES.find((l) => l.id === id)).filter(Boolean);

export const launchById = (id) => LAUNCHES.find((l) => l.id === id) || LAUNCHES[0];
