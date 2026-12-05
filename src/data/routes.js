// Routes and legs. A leg is one run (about 8 to 10 minutes).
// IMPORTANT: stops, fares, capacities and times are first guesses. Check with someone who travels the route.

export const ROUTES = [
  { id: 'chandpur', legs: ['sad_cha'], unlock: 0 },
  { id: 'barisal', legs: [], unlock: 300000, soon: true }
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
    // river shape: width in metres along the leg (0..1), and the bends
    width: [[0, 380], [0.1, 330], [0.22, 270], [0.45, 330], [0.6, 520], [1, 600]],   // wide at Sadarghat, where launches lie nose-in
    bends: [[170, 3400, 0], [80, 1900, 1.7], [22, 900, 0.6]],   // [amplitude, wavelength, phase]. Long, gentle bends like the real rivers.
    zones: [[0.37, 'z_bur'], [0.57, 'z_dhal'], [1.01, 'z_meg']],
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
  }
};
