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
  }
];

export const launchById = (id) => LAUNCHES.find((l) => l.id === id) || LAUNCHES[0];
