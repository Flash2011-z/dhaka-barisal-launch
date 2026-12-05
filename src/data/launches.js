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
  },

  // ---- more of the real fleet, so every berth at a ghat holds a different launch ----
  // Names from the published Sadarghat timetables. Sister ships (Surovi-7 and -8, the Parabats) share
  // their company's colours, as the real ones do, but differ in size, decks and trim.
  // Sizes and colours are first guesses: send photos and they can be matched exactly.
  // Dhaka to Barisal
  L('sundarban10', 'SUNDARBAN-10', 'সুন্দরবন-১০', [92, 15, 4, 1300], { hull: '#ffffff', boot: '#8a1c1c', bottom: '#1b1b1b', stripe: '#0a7b3e', stripe2: '#f2b705', roof: '#f2b705', funnel: '#0a7b3e' }),
  L('sundarban7', 'SUNDARBAN-7', 'সুন্দরবন-৭', [74, 13, 3, 900], { hull: '#fbfbf8', band: '#c9dccf', boot: '#8a1c1c', bottom: '#1b1b1b', stripe: '#0a7b3e', stripe2: '#e86f1c', roof: '#0a7b3e', funnel: '#e86f1c' }),
  L('sundarban8', 'SUNDARBAN-8', 'সুন্দরবন-৮', [78, 13.5, 4, 1000], { hull: '#ffffff', boot: '#7a1818', bottom: '#1b1b1b', stripe: '#0a7b3e', stripe2: '#2a62b8', roof: '#2a62b8', funnel: '#0a7b3e' }),
  L('surovi7', 'SUROVI-7', 'সুরভী-৭', [80, 14, 4, 1050], { hull: '#fdfdfb', band: '#f1c9cf', boot: '#9b1b30', bottom: '#1a1a1a', stripe: '#c2185b', stripe2: '#1d4f9c', roof: '#c2185b', funnel: '#1d4f9c' }),
  L('surovi8', 'SUROVI-8', 'সুরভী-৮', [84, 14, 4, 1150], { hull: '#fdfdfb', lower: '#d9dde2', boot: '#9b1b30', bottom: '#1a1a1a', stripe: '#1d4f9c', stripe2: '#c2185b', roof: '#1d4f9c', funnel: '#c2185b' }),
  L('manami', 'MANAMI', 'মানামী', [86, 14.5, 4, 1200], { hull: '#f7f5ef', boot: '#3b2a5c', bottom: '#151515', stripe: '#5b3c9e', stripe2: '#e2b400', roof: '#e9e5dc', funnel: '#5b3c9e' }),
  L('kamal1', 'KAMAL-1', 'কামাল-১', [72, 12.5, 3, 850], { hull: '#f4f4ee', band: '#e7d4a6', boot: '#6b3a12', bottom: '#181818', stripe: '#b8641a', stripe2: '#1b6f52', roof: '#b8641a', funnel: '#1b6f52' }),
  L('parabat2', 'PARABAT-2', 'পারাবত-২', [68, 12, 3, 800], { hull: '#f6f3ec', boot: '#6a2a1c', bottom: '#1a1a1a', stripe: '#7a1f5c', stripe2: '#3aa0d8', roof: '#7a1f5c', funnel: '#3aa0d8' }),
  L('parabat7', 'PARABAT-7', 'পারাবত-৭', [74, 12.5, 3, 900], { hull: '#f6f3ec', band: '#cfc0d0', boot: '#6a2a1c', bottom: '#1a1a1a', stripe: '#7a1f5c', stripe2: '#f2b705', roof: '#3aa0d8', funnel: '#7a1f5c' }),
  L('parabat9', 'PARABAT-9', 'পারাবত-৯', [78, 13, 4, 1000], { hull: '#f6f3ec', lower: '#d7dad6', boot: '#6a2a1c', bottom: '#1a1a1a', stripe: '#3aa0d8', stripe2: '#7a1f5c', roof: '#3aa0d8', funnel: '#7a1f5c' }),
  L('parabat11', 'PARABAT-11', 'পারাবত-১১', [82, 13.5, 4, 1100], { hull: '#f6f3ec', band: '#a8bdb0', boot: '#5a2018', bottom: '#1a1a1a', stripe: '#7a1f5c', stripe2: '#3aa0d8', roof: '#e8e4dc', funnel: '#7a1f5c' }),
  L('adventure1', 'ADVENTURE-1', 'এ্যাডভেঞ্চার-১', [78, 13, 3, 950], { hull: '#f6f7f5', lower: '#7c8783', boot: '#74291f', bottom: '#3b2723', stripe: '#56b6dc', stripe2: '#d8232a', roof: '#eceeed', funnel: '#56b6dc' }),
  // Dhaka to Chandpur
  L('sonartori2', 'SONAR TORI-2', 'সোনার তরী-২', [60, 10.5, 3, 700], { hull: '#fbfaf4', boot: '#7a2418', bottom: '#181818', stripe: '#c8102e', stripe2: '#c98a12', roof: '#c8102e', funnel: '#c98a12' }),
  L('bogdadia7', 'BOGDADIA-7', 'বোগদাদিয়া-৭', [62, 11, 3, 750], { hull: '#f5f7f2', band: '#cfe0c4', boot: '#2d5e1e', bottom: '#151515', stripe: '#3f8f2a', stripe2: '#e86f1c', roof: '#3f8f2a', funnel: '#e86f1c' }),
  L('zamzam1', 'AB-E-ZAMZAM-1', 'আব-এ-জমজম-১', [58, 10.5, 3, 650], { hull: '#f9f9f6', boot: '#164a5e', bottom: '#141414', stripe: '#0e6e8c', stripe2: '#0a7b3e', roof: '#e8ece9', funnel: '#0e6e8c' }),
  L('takwa', 'TAKWA', 'তাকওয়া', [54, 10, 2, 550], { hull: '#f7f6f0', band: '#d8e6d8', boot: '#1f4a2a', bottom: '#151515', stripe: '#1f7a3a', stripe2: '#ffffff', roof: '#1f7a3a', funnel: '#1f7a3a' }),
  L('mitali4', 'MITALI-4', 'মিতালী-৪', [60, 10.5, 3, 700], { hull: '#fbf8f0', boot: '#7a1f1f', bottom: '#181818', stripe: '#d2232a', stripe2: '#f2b705', roof: '#d2232a', funnel: '#f2b705' }),
  L('swarnadwip8', 'SWARNADWIP-8', 'স্বর্ণদ্বীপ-৮', [56, 10, 2, 600], { hull: '#fffdf5', band: '#f0dfa0', boot: '#6b4a10', bottom: '#181818', stripe: '#d4a017', stripe2: '#1d4f9c', roof: '#d4a017', funnel: '#1d4f9c' }),
  L('imamhasan2', 'IMAM HASAN-2', 'ইমাম হাসান-২', [58, 10.5, 3, 650], { hull: '#f8f6ef', boot: '#0f5a3c', bottom: '#141414', stripe: '#f2b705', stripe2: '#0f6b47', roof: '#0f6b47', funnel: '#f2b705' }),
  L('moyur2', 'MOYUR-2', 'ময়ূর-২', [62, 11, 3, 750], { hull: '#f4f6f6', band: '#c3d9de', boot: '#1d5f73', bottom: '#151515', stripe: '#6b2c91', stripe2: '#1b8fa3', roof: '#6b2c91', funnel: '#1b8fa3' }),
  L('eagle3', 'EAGLE-3', 'ঈগল-৩', [58, 10.5, 3, 650], { hull: '#f7f8f6', lower: '#d3d8de', boot: '#1f3f78', bottom: '#151515', stripe: '#e2b400', stripe2: '#1f4fa8', roof: '#e2b400', funnel: '#1f4fa8' }),
  L('newalborak', 'NEW AL-BORAK', 'নিউ আল-বোরাক', [64, 11, 3, 800], { hull: '#fafaf7', boot: '#4a1a1a', bottom: '#141414', stripe: '#8b1a1a', stripe2: '#0a7b3e', roof: '#e6e3da', funnel: '#8b1a1a' }),
  L('russell3', 'PRINCE OF RUSSELL-3', 'প্রিন্স অব রাসেল-৩', [60, 10.5, 3, 700], { hull: '#f6f7f9', band: '#c8cfe6', boot: '#2a2f6b', bottom: '#151515', stripe: '#2a3a9e', stripe2: '#d93a3a', roof: '#2a3a9e', funnel: '#d93a3a' }),
  L('tutul', 'TUTUL', 'তুতুল', [52, 9.5, 2, 500], { hull: '#fbfaf6', boot: '#6b1f4a', bottom: '#151515', stripe: '#c2185b', stripe2: '#3aa0d8', roof: '#c2185b', funnel: '#3aa0d8' }),
  // ---- Dhaka to Bhola launches ----
  // Real launches on the Sadarghat to Bhola (Ilisha) timetable: the morning sailings (Doel Pakhi-1 at 07:00,
  // Karnafuli-14 at 09:00) and the evening and night ones (Tasrif-1 and -2, Karnafuli-11, Farhan, Asa Jaoa-4,
  // Al Walid-9). Mid-sized three-deckers, between the Chandpur launches and the big Barisal ones.
  // Sizes and colours are first guesses: send photos and they can be matched exactly.
  {
    id: 'karnafuli14', name: 'KARNAFULI-14', bn: 'কর্ণফুলী-১৪',
    len: 74, beam: 12.5, decks: 3, capacity: 950,
    speed: 1.04, turn: 1.0, stab: 1.0,
    hull: '#f7f7f3', band: '#c9d6e6', boot: '#1c3f7a', bottom: '#161616', stripe: '#1d4f9c', stripe2: '#d2232a', roof: '#1d4f9c', funnel: '#d2232a'
  },
  {
    id: 'karnafuli11', name: 'KARNAFULI-11', bn: 'কর্ণফুলী-১১',
    len: 72, beam: 12.5, decks: 3, capacity: 900,
    speed: 1.0, turn: 1.02, stab: 1.02,
    hull: '#f8f8f4', band: '#d6dbe8', boot: '#2a2f6e', bottom: '#151515', stripe: '#2c3d94', stripe2: '#f0a81c', roof: '#2c3d94', funnel: '#f0a81c'
  },
  {
    id: 'tasrif1', name: 'TASRIF-1', bn: 'তাসরিফ-১',
    len: 70, beam: 12, decks: 3, capacity: 900,
    speed: 1.05, turn: 1.06, stab: 0.94,
    hull: '#f6f7f2', band: '#cfe3d2', boot: '#0f5f3a', bottom: '#141414', stripe: '#13874b', stripe2: '#e23b2e', roof: '#13874b', funnel: '#e23b2e'
  },
  {
    id: 'tasrif2', name: 'TASRIF-2', bn: 'তাসরিফ-২',
    len: 68, beam: 12, decks: 3, capacity: 850,
    speed: 1.03, turn: 1.08, stab: 0.93,
    hull: '#f6f7f2', band: '#d9e8d0', boot: '#22603a', bottom: '#141414', stripe: '#1e9a5a', stripe2: '#f2c200', roof: '#1e9a5a', funnel: '#f2c200'
  },
  {
    id: 'doelpakhi1', name: 'DOEL PAKHI-1', bn: 'দোয়েল পাখি-১',
    len: 64, beam: 11, decks: 3, capacity: 750,
    speed: 1.07, turn: 1.12, stab: 0.89,
    hull: '#fbfbf7', band: '#e2d6ef', boot: '#3b2468', bottom: '#151515', stripe: '#4a2c8a', stripe2: '#ff8a1c', roof: '#4a2c8a', funnel: '#ff8a1c'
  },
  {
    id: 'farhan4', name: 'FARHAN-4', bn: 'ফারহান-৪',
    len: 72, beam: 12.5, decks: 3, capacity: 900,
    speed: 0.99, turn: 0.98, stab: 1.05,
    hull: '#f5f4ee', band: '#efd6cf', boot: '#7a1d14', bottom: '#181818', stripe: '#b3261e', stripe2: '#1b8fa3', roof: '#b3261e', funnel: '#1b8fa3'
  },
  {
    id: 'asajaoa4', name: 'ASA JAOA-4', bn: 'আসা যাওয়া-৪',
    len: 76, beam: 13, decks: 3, capacity: 1000,
    speed: 0.97, turn: 0.92, stab: 1.1,
    hull: '#ffffff', band: '#f3e3b8', boot: '#5c3a12', bottom: '#191919', stripe: '#d98e04', stripe2: '#0a6e8a', roof: '#d98e04', funnel: '#0a6e8a'
  },
  {
    id: 'alwalid9', name: 'AL WALID-9', bn: 'আল-ওয়ালীদ-৯',
    len: 66, beam: 11.5, decks: 3, capacity: 800,
    speed: 1.01, turn: 1.05, stab: 0.96,
    hull: '#f7f6f1', band: '#cde4e4', boot: '#0e4f57', bottom: '#151515', stripe: '#0f7f8a', stripe2: '#c8102e', roof: '#0f7f8a', funnel: '#c8102e'
  }
];

// a launch from its size: [length, beam, decks, licensed passengers] and colours. Speed, turning and
// stability follow from the size: a long, wide launch is steadier and a little slower; a short one turns better.
function L(id, name, bn, [len, beam, decks, capacity], colours) {
  const r2 = (v) => Math.round(v * 100) / 100;
  return {
    id, name, bn, len, beam, decks, capacity,
    speed: r2(1.0 + (75 - len) * 0.003 + (id.length % 3) * 0.02),
    turn: r2(Math.min(1.2, Math.max(0.8, 1.0 + (72 - len) * 0.012))),
    stab: r2(Math.min(1.18, Math.max(0.84, 0.9 + (beam - 11) * 0.06))),
    ...colours
  };
}

// Which launches run which route. A launch only appears on its own route: as the player's choice,
// as the rival, and moored at the ghats.
//   barisal    Sadarghat to Barisal overnight, calling at Chandpur on the way (on the Barisal timetable)
//   chandpur   Sadarghat to Chandpur, the day launches that end at Chandpur and lie at its ghat
// To add a route's launches (Dhaka to Bhola, say): add the launches to LAUNCHES, list their ids here
// under a new key, give the route's legs that key as `fleet`, and add its board below.
// Every berth at a ghat gets a different launch from these lists (see mooredPicker), so a ghat with
// n berths wants at least n + 2 launches between its own fleet and the others.
export const FLEETS = {
  barisal: ['mkhan7', 'sundarban16', 'adventure9', 'parabat12', 'kirtonkhola10', 'sundarban11',
    'sundarban10', 'sundarban7', 'sundarban8', 'surovi7', 'surovi8', 'manami', 'kamal1', 'parabat2', 'parabat7', 'parabat9', 'parabat11', 'adventure1'],
  chandpur: ['sonartori1', 'eagle7', 'rafrafa2', 'imamhasan5', 'moyur7', 'meghnarani',
    'sonartori2', 'bogdadia7', 'zamzam1', 'takwa', 'mitali4', 'swarnadwip8', 'imamhasan2', 'moyur2', 'eagle3', 'newalborak', 'russell3', 'tutul'],
  // Sadarghat to Bhola (Ilisha), past Chandpur without calling, and lying at Ilisha ghat
  bhola: ['tasrif1', 'karnafuli14', 'karnafuli11', 'doelpakhi1', 'farhan4', 'asajaoa4', 'alwalid9', 'tasrif2']
};
// the board on the front of the lowest deck says the launch's own route
const BOARDS = { barisal: 'ঢাকা - বরিশাল - ঢাকা', chandpur: 'ঢাকা - চাঁদপুর - ঢাকা', bhola: 'ঢাকা - ভোলা - ঢাকা' };
for (const [f, ids] of Object.entries(FLEETS)) for (const id of ids) {
  const l = LAUNCHES.find((x) => x.id === id);
  if (l) { l.fleet = f; l.routeBoard = BOARDS[f]; }
}
// the launches of a fleet (falls back to every launch for a fleet that is not listed)
export const fleetOf = (f) => (FLEETS[f] || LAUNCHES.map((l) => l.id)).map((id) => LAUNCHES.find((l) => l.id === id)).filter(Boolean);

export const launchById = (id) => LAUNCHES.find((l) => l.id === id) || LAUNCHES[0];

// Hands out launches for the berths at the ghats, never the same one twice in a voyage (and never the
// player's or the rival's). It takes the ghat's own fleet first, in a new random order each time, then
// the other routes' launches (Sadarghat serves every route). Only when every launch is in use does it repeat.
export function mooredPicker(rand = Math.random) {
  const used = new Set();
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return {
    used,
    take(fleet, { own = false } = {}) {
      const mine = shuffle(fleetOf(fleet));
      const rest = own ? [] : shuffle(LAUNCHES.filter((l) => !mine.includes(l)));
      const pick = [...mine, ...rest].find((l) => !used.has(l.id)) || mine[0];
      used.add(pick.id);
      return pick;
    },
    free(id) { used.delete(id); }
  };
}
