// Routes and legs. A leg is one run (about 8 to 10 minutes).
// IMPORTANT: stops, fares, capacities and times are first guesses. Check with someone who travels the route.

export const ROUTES = [
  { id: 'chandpur', legs: ['sad_cha'], unlock: 0 },
  { id: 'barisal', legs: ['cha_bar'], unlock: 0 }
];

// Game clock: one real second on the river = this many game minutes.
export const RIVER_MIN_PER_SEC = 0.42;
// One real second at the ghat = this many game minutes.
export const GHAT_MIN_PER_SEC = 1;

export const LEGS = {
  sad_cha: {
    id: 'sad_cha',
    from: 'sad',
    to: 'cha',
    length: 7200,             // metres of river in game (compressed)
    departHour: 15,           // scheduled departure 15:00
    ghatLead: 30,             // the ghat phase starts this many game minutes before departure
    fareBase: 220,            // the rival's opening fare (sample)
    fareMin: 150, fareMax: 350,
    crowd: 1900,              // passengers who turn up before the scheduled departure
    lateCrowd: 22,            // passengers per game minute after it
    rival: 'adventure9',
    // the ghats at each end. side: the bank (defaults to pierSide). slots: where the other launches lie nose-in at the start.
    origin: { en: 'SADARGHAT', bn: 'সদরঘাট', len: 420, big: true, crowd: 520, seed: 3, slots: [7, -10, -27, -44, -61, -78, -95, -112, 75, 92, 109, 186, 203] },
    dest: { en: 'CHANDPUR', bn: 'চাঁদপুর', len: 260, big: false, crowd: 280, seed: 8 },
    km: 105,                  // the real trip, for the distance shown on screen
    smog: 1700,               // metres of Dhaka smog from the start
    // words that belong to this leg (keys in text.js)
    text: { ghat: 'g_title', calls: ['k1', 'k2', 'k3', 'k4'], dock: 'w_dock', docked: 'w_docked', result: 'res_title', current: 'w_current' },
    // river shape: width in metres along the leg (0..1), and the bends
    width: [[0, 380], [0.1, 330], [0.22, 270], [0.45, 330], [0.6, 520], [1, 600]],   // wide at Sadarghat, where launches lie nose-in
    bends: [[170, 3400, 0], [80, 1900, 1.7], [22, 900, 0.6]],   // [amplitude, wavelength, phase]. Long, gentle bends like the real rivers.
    zones: [[0.37, 'z_bur'], [0.57, 'z_dhal', 'w_dhal'], [1.01, 'z_meg', 'w_meghna']],   // [until, name, message on entering]
    waves: [[0, 0.15], [0.55, 0.3], [0.65, 0.8], [1, 1]],     // how rough the water is along the leg
    chars: [
      { at: 0.5, side: -0.42, len: 260, wid: 70 },
      { at: 0.74, side: 0.36, len: 340, wid: 90 },
      { at: 0.88, side: -0.3, len: 200, wid: 60 }
    ],
    headOnAt: 0.28,           // a bulkhead comes straight down your lane here
    traffic: { bulk: 9, boat: 18 },
    pierSide: -1,             // 1 = right bank, -1 = left bank (looking downstream). Sadarghat and Chandpur are both on the left bank.
    dueMinutes: 250,          // the timetable allows this many game minutes for the trip

    // Places along the way, in order. at = fraction of the leg, side = bank (-1 left, 1 right, looking downstream).
    // The river is shortened for the game, so distances between places are not to scale.
    places: [
      { at: 0.0, en: 'Sadarghat, Dhaka', bn: 'সদরঘাট, ঢাকা' },
      { at: 0.075, side: 1, en: 'Keraniganj', bn: 'কেরানীগঞ্জ', sign: true },
      { at: 0.172, en: 'Postogola', bn: 'পোস্তগোলা' },
      { at: 0.23, side: -1, en: 'Fatullah', bn: 'ফতুল্লা', sign: true },
      { at: 0.31, side: -1, en: 'Pagla', bn: 'পাগলা', sign: true },
      { at: 0.39, side: 1, en: 'Dhaleshwari mouth', bn: 'ধলেশ্বরীর মুখ' },
      { at: 0.465, side: -1, en: 'Munshiganj', bn: 'মুন্সীগঞ্জ', sign: true, ghat: true },
      { at: 0.57, side: -1, en: 'Meghna', bn: 'মেঘনা' },
      { at: 0.66, side: -1, en: 'Gazaria', bn: 'গজারিয়া', sign: true },
      { at: 0.76, side: -1, en: 'Shatnol', bn: 'ষাটনল', sign: true, ghat: true },
      { at: 0.86, side: -1, en: 'Eklaspur', bn: 'একলাশপুর', sign: true, ghat: true },
      { at: 0.97, en: 'Chandpur', bn: 'চাঁদপুর' }
    ],
    // Built-up banks: Old Dhaka, Keraniganj, the towns on the way and Chandpur. Heights in metres.
    towns: [
      { from: -0.13, to: 0.165, side: -1, minH: 12, maxH: 40, dens: 0.94, depth: 300, kind: 'oldDhaka' },   // Old Dhaka
      { from: -0.13, to: 0.2, side: 1, minH: 6, maxH: 24, dens: 0.66, depth: 220, kind: 'keraniganj' },    // Keraniganj
      { from: 0.215, to: 0.255, side: -1, minH: 6, maxH: 22, dens: 0.5, depth: 170, trees: 0.12 },   // Fatullah
      { from: 0.295, to: 0.325, side: -1, minH: 5, maxH: 15, dens: 0.38, depth: 130, trees: 0.2 },  // Pagla
      { from: 0.445, to: 0.5, side: -1, minH: 6, maxH: 20, dens: 0.5, depth: 180, trees: 0.2 },     // Munshiganj
      { from: 0.65, to: 0.67, side: -1, minH: 3, maxH: 11, dens: 0.3, depth: 100, trees: 0.3 },     // Gazaria
      { from: 0.85, to: 0.87, side: -1, minH: 3, maxH: 10, dens: 0.3, depth: 90, trees: 0.3 },      // Eklaspur
      { from: 0.93, to: 1.13, side: -1, minH: 3, maxH: 17, dens: 0.62, depth: 230, kind: 'chandpur', trees: 0.3 }   // Chandpur: a low district town among trees
    ],
    // Bridges you pass under (at > 0) or see behind you at the start (at < 0).
    bridges: [
      { at: -0.072, en: 'Babubazar Bridge', bn: 'বাবুবাজার সেতু', sub_en: '2nd Buriganga Bridge', sub_bn: 'দ্বিতীয় বুড়িগঙ্গা সেতু', rail: '#d8d2c4', style: 'girder' },
      { at: 0.1806, en: 'Postogola Bridge', bn: 'পোস্তগোলা সেতু', sub_en: '1st Buriganga Bridge', sub_bn: 'প্রথম বুড়িগঙ্গা সেতু', rail: '#c9c4b8', style: 'girder' },
      { at: 0.3979, en: 'Muktarpur Bridge', bn: 'মুক্তারপুর সেতু', sub_en: '6th Bangladesh-China Friendship Bridge, Munshiganj', sub_bn: '৬ষ্ঠ বাংলাদেশ-চীন মৈত্রী সেতু, মুন্সীগঞ্জ', rail: '#e04a3a', style: 'girder' }
    ],
    // Famous buildings on the banks. kind picks the 3D model in world/landmarks.js.
    landmarks: [
      { kind: 'ahsanManzil', at: -0.045, side: -1, back: 28, en: 'Ahsan Manzil', bn: 'আহসান মঞ্জিল', sub_en: 'The Pink Palace of the Nawabs of Dhaka', sub_bn: 'ঢাকার নবাবদের গোলাপি প্রাসাদ' },
      { kind: 'lalkuthi', at: 0.038, side: -1, back: 40, en: 'Lalkuthi', bn: 'লালকুঠি', sub_en: 'Northbrook Hall, 1880', sub_bn: 'নর্থব্রুক হল, ১৮৮০' },
      { kind: 'dockyard', at: 0.11, side: 1, back: 0, en: 'Keraniganj dockyards', bn: 'কেরানীগঞ্জের ডকইয়ার্ড', sub_en: 'Where launches are built', sub_bn: 'যেখানে লঞ্চ তৈরি হয়' },
      { kind: 'dockyard', at: 0.022, side: 1, back: 0, en: '', bn: '' },    // more Keraniganj yards, without a title card
      { kind: 'dockyard', at: 0.15, side: 1, back: 0, en: '', bn: '' },
      { kind: 'idrakpur', at: 0.5, side: -1, back: 55, en: 'Idrakpur Fort', bn: 'ইদ্রাকপুর কেল্লা', sub_en: 'Mughal river fort, Munshiganj, 1660', sub_bn: 'মুঘল জলদুর্গ, মুন্সীগঞ্জ, ১৬৬০' },
      { kind: 'powerline', at: 0.615, side: 0, en: '', bn: '' },
      { kind: 'molehead', at: 1.0, side: -1, back: 0, offS: 300, en: 'Boro Station Molehead', bn: 'বড় স্টেশন মোলহেড', sub_en: 'Where the Padma meets the Meghna', sub_bn: 'যেখানে পদ্মা আর মেঘনা মেশে' },
      { kind: 'ilish', at: 1.0, side: -1, back: 70, offS: 120, en: 'Ilish Chattar', bn: 'ইলিশ চত্বর', sub_en: 'Chandpur, the city of hilsa', sub_bn: 'ইলিশের বাড়ি চাঁদপুর' }
    ]
  },

  // Chandpur to Barisal: the night leg. Down the wide lower Meghna past Haimchar, Hizla and Mehendiganj,
  // through the Kalabadar, then up to Barisal on the Kirtankhola at first light.
  // IMPORTANT: the order of places, the banks they sit on and the timings are first guesses. Check with someone who travels the route.
  cha_bar: {
    id: 'cha_bar',
    from: 'cha',
    to: 'bar',
    length: 7600,
    departHour: 1.5,          // 01:30: the Dhaka launches call at Chandpur around midnight and reach Barisal around dawn
    ghatLead: 30,
    fareBase: 250,
    fareMin: 170, fareMax: 400,
    crowd: 1300,              // fewer people board in the middle of the night
    lateCrowd: 12,
    rival: 'adventure9',
    origin: { en: 'CHANDPUR', bn: 'চাঁদপুর', len: 320, big: false, crowd: 220, seed: 8, slots: [-10, -27, -44, -61, -78, -95, 75, 92, 109], side: -1 },
    dest: { en: 'BARISAL', bn: 'বরিশাল', len: 320, big: true, crowd: 360, seed: 11, side: 1 },   // Barisal river port: the right bank of the Kirtankhola
    km: 115,
    board: 'ঢাকা - বরিশাল - ঢাকা',   // the route board on the front of the launches
    smog: 0,
    text: { ghat: 'g_title_cb', calls: ['k1_cb', 'k2_cb', 'k3', 'k4_cb'], dock: 'w_dock_cb', docked: 'w_docked_cb', result: 'res_title_cb', current: 'w_current_cb' },
    night: true,              // starts in the dark: no sunset message; a message at first light instead
    azanAt: 4.9 * 60,         // the Fajr azan, just before dawn
    azanText: 'w_azan_cb',
    // the Meghna is huge and rough; the Kalabadar and the Kirtankhola are narrower and calmer
    width: [[0, 520], [0.08, 700], [0.45, 760], [0.55, 520], [0.62, 420], [0.8, 380], [1, 360]],
    bends: [[200, 3800, 0.4], [90, 2100, 2.1], [25, 900, 1.2]],
    zones: [[0.56, 'z_meg'], [0.78, 'z_kal', 'w_kal'], [1.01, 'z_kir', 'w_kir']],
    waves: [[0, 0.7], [0.12, 1], [0.48, 1], [0.6, 0.45], [0.8, 0.25], [1, 0.15]],
    current: [[0, 0.95], [0.5, 0.95], [0.62, 0.55], [1, 0.4]],   // m/s down the middle; slack near the banks
    // water colour from start to end: silty brown Meghna to the darker Kirtankhola
    water: { deep: ['#4d4535', '#33382c'], shallow: ['#7d6f52', '#55583f'] },
    chars: [
      { at: 0.22, side: 0.38, len: 380, wid: 100 },
      { at: 0.4, side: -0.35, len: 300, wid: 80 },
      { at: 0.53, side: 0.3, len: 240, wid: 70 },
      { at: 0.7, side: -0.3, len: 180, wid: 50 }
    ],
    headOnAt: 0.36,
    traffic: { bulk: 10, boat: 14 },
    pierSide: -1,
    dueMinutes: 250,
    places: [
      { at: 0.0, en: 'Chandpur', bn: 'চাঁদপুর' },
      { at: 0.16, side: -1, en: 'Haimchar', bn: 'হাইমচর', sign: true, ghat: true },
      { at: 0.27, side: -1, en: 'Lower Meghna', bn: 'নিম্ন মেঘনা' },
      { at: 0.34, side: 1, en: 'Hizla', bn: 'হিজলা', sign: true, ghat: true },
      { at: 0.47, side: 1, en: 'Mehendiganj', bn: 'মেহেন্দিগঞ্জ', sign: true, ghat: true },
      { at: 0.6, side: 1, en: 'Kalabadar', bn: 'কালাবদর' },
      { at: 0.8, side: -1, en: 'Kirtankhola', bn: 'কীর্তনখোলা' },
      { at: 0.9, side: -1, en: 'Charkaua', bn: 'চরকাউয়া', sign: true, ghat: true },
      { at: 0.97, en: 'Barisal', bn: 'বরিশাল' }
    ],
    towns: [
      { from: -0.15, to: 0.05, side: -1, minH: 3, maxH: 17, dens: 0.62, depth: 230, kind: 'chandpur', trees: 0.3 },   // Chandpur behind you
      { from: 0.15, to: 0.17, side: -1, minH: 3, maxH: 9, dens: 0.3, depth: 90, trees: 0.3 },      // Haimchar
      { from: 0.33, to: 0.35, side: 1, minH: 3, maxH: 9, dens: 0.3, depth: 90, trees: 0.3 },       // Hizla
      { from: 0.455, to: 0.49, side: 1, minH: 3, maxH: 12, dens: 0.38, depth: 120, trees: 0.25 },  // Mehendiganj
      { from: 0.885, to: 0.915, side: -1, minH: 3, maxH: 10, dens: 0.35, depth: 100, trees: 0.3 }, // Charkaua
      { from: 0.9, to: 1.15, side: 1, minH: 5, maxH: 28, dens: 0.72, depth: 260, kind: 'barisal', trees: 0.2 }   // Barisal city
    ],
    bridges: [],
    landmarks: [
      { kind: 'ilish', at: 0, side: -1, back: 70, offS: 75, en: '', bn: '' },
      { kind: 'molehead', at: 0.001, side: -1, back: 0, offS: 255, en: 'Boro Station Molehead', bn: 'বড় স্টেশন মোলহেড', sub_en: 'Where the Padma meets the Meghna', sub_bn: 'যেখানে পদ্মা আর মেঘনা মেশে' }
    ]
  }
};

// ---------------------------------------------------------------------------------------------
// Joining legs into one continuous voyage.
// A joined leg is made from the legs above, so any fix to their river shape, places, towns or landmarks
// shows up in the long voyage too. Positions along a leg (at, from, to, the tables) are rescaled to the
// whole voyage; metres (len, offS, smog) stay as they are. Each leg keeps its own bends (see River.center).

// rescale a [[u, value], ...] table from one leg into the voyage. lo..hi is the leg's share of the voyage.
const mapTable = (tab, lo, hi) => tab.map(([u, v]) => [lo + u * (hi - lo), v]);

// the Buriganga-Meghna current when a leg sets none (the same as River.current's default)
const DEFAULT_CURRENT = [[0, 0.35], [0.5, 0.35], [0.85, 0.95], [1, 0.95]];
const DEFAULT_WATER = { deep: ['#2a302a', '#4d4535'], shallow: ['#46503f', '#7d6f52'] };

export function joinLegs(id, parts, over = {}) {
  const legs = parts.map((p) => LEGS[p]);
  const total = legs.reduce((a, l) => a + l.length, 0);
  const first = legs[0], last = legs[legs.length - 1];
  const out = {
    ...first, id, from: first.from, to: last.to, length: total,
    origin: first.origin, dest: last.dest,
    km: legs.reduce((a, l) => a + l.km, 0),
    segments: [], stops: [],
    width: [], waves: [], current: [], zones: [], chars: [], places: [], towns: [], bridges: [], landmarks: [],
    water: { at: [], deep: [], shallow: [] }
  };
  let s0 = 0;
  legs.forEach((l, i) => {
    const lo = s0 / total, hi = (s0 + l.length) / total, k = hi - lo;
    const at = (u) => lo + u * k;
    const isFirst = i === 0, isLast = i === legs.length - 1;
    // what lies before the start of a later leg, or after the end of an earlier one, belongs to the next leg
    const keep = (u) => (isFirst || u >= 0) && (isLast || u <= 1);
    out.segments.push({ s0, L: l.length, bends: l.bends });
    // tables: nudge a later leg's first point so two points never share a position
    const tab = (t) => mapTable(t, lo, hi).map(([u, v], j) => [isFirst || j ? u : u + 1e-4, v]);
    out.width.push(...tab(l.width));
    out.waves.push(...tab(l.waves));
    out.current.push(...tab(l.current || DEFAULT_CURRENT));
    out.zones.push(...l.zones.map(([u, ...rest]) => [isLast ? at(u) : Math.min(at(u), hi), ...rest]));
    out.chars.push(...l.chars.map((c) => ({ ...c, at: at(c.at) })));
    // the ghat between two legs is a place on the way, so drop the later leg's copy of it
    out.places.push(...l.places.filter((p) => isFirst || p.at > 0.01).map((p) => ({ ...p, at: at(p.at) })));
    out.towns.push(...l.towns.filter((t) => keep(t.from) || keep(t.to)).map((t) => ({
      ...t, from: at(isFirst ? t.from : Math.max(0, t.from)), to: at(isLast ? t.to : Math.min(1, t.to))
    })));
    out.bridges.push(...l.bridges.filter((b) => keep(b.at)).map((b) => ({ ...b, at: at(b.at) })));
    // a landmark both legs show (the Chandpur molehead, the ilish statue) is kept once
    const before = out.landmarks.slice();
    for (const lm of l.landmarks) {
      const s = s0 + lm.at * l.length + (lm.offS || 0);
      const dup = before.some((o) => o.kind === lm.kind && Math.abs(o.at * total + (o.offS || 0) - s) < 400);
      if (!dup) out.landmarks.push({ ...lm, at: at(lm.at) });
    }
    const w = l.water || DEFAULT_WATER;
    out.water.at.push(lo + 1e-4, hi);
    out.water.deep.push(...w.deep);
    out.water.shallow.push(...w.shallow);
    // the scenery that belongs to a stretch of river: brick kilns south of Dhaka, cut banks on the Meghna
    if (!l.night && out.kilnsTo === undefined) out.kilnsTo = at(l.kilnsTo ?? 0.72);
    if (!isLast) out.stops.push({ at: hi, ghat: l.dest, side: l.dest.side ?? l.pierSide, next: legs[i + 1] });
    s0 += l.length;
  });
  out.zones[out.zones.length - 1][0] = 1.01;
  out.headOnAt = (first.headOnAt * first.length) / total;
  return Object.assign(out, over);
}

// Dhaka to Barisal via Chandpur: the classic overnight launch. Sadarghat at night, down the Buriganga,
// the Dhaleshwari and the Meghna, past Chandpur around midnight, then the lower Meghna, the Kalabadar
// and the Kirtankhola to Barisal at dawn.
// IMPORTANT: the timetable and fare are first guesses from what is commonly reported (leave about 20:30,
// arrive about 05:00, deck fare about ৳400). Check with someone who travels the route.
LEGS.sad_bar = joinLegs('sad_bar', ['sad_cha', 'cha_bar'], {
  departHour: 20.5,
  km: 158,                  // the BIWTC launch track on OpenStreetMap, Sadarghat to Barisal
  dueMinutes: 510,          // 20:30 to 05:00
  fareBase: 400,
  fareMin: 280, fareMax: 650,
  crowd: 2300,
  lateCrowd: 20,
  board: 'ঢাকা - বরিশাল - ঢাকা',
  night: true,
  azanAt: (24 + 4.9) * 60,  // the Fajr azan, the next morning
  azanText: 'w_azan_cb',
  traffic: { bulk: 10, boat: 16 },
  text: { ghat: 'g_title_db', calls: ['k1_cb', 'k2_cb', 'k3', 'k4_cb'], dock: 'w_dock_cb', docked: 'w_docked_cb', result: 'res_title_cb', current: 'w_current_cb' }
});

ROUTES.push({ id: 'dhaka_barisal', legs: ['sad_bar'], unlock: 0 });
