/* All game content lives here and in text.js. Edit these to change the route, prices and stories. */
window.DATA = {
  // Where to send tips. Put a link here (Ko-fi, Buy Me a Coffee, a page showing your bKash Bangla QR, etc).
  // While url is empty the game shows a placeholder note instead.
  tip: { url: "" },

  // Route. p = how far along the trip (0 to 1). land = the launch docks here.
  // IMPORTANT: these stops are a best guess. Check them with someone who made the trip recently.
  stops: [
    { id: "sad", p: 0,    land: true,  big: 1 },
    { id: "mun", p: 0.20, land: true },
    { id: "cha", p: 0.46, land: true },
    { id: "hiz", p: 0.72, land: true },
    { id: "bar", p: 1,    land: true,  big: 1 }
  ],

  // River sections used for the "where are we" label.
  zones: [
    { id: "z_bur", to: 0.12 },
    { id: "z_dhal", to: 0.30 },
    { id: "z_meg", to: 0.80 },
    { id: "z_kir", to: 1.01 }
  ],

  // Ticket classes. cost is sample pricing. rest = how well you sleep. charge = has a charging point.
  classes: {
    deck:  { cost: 100, rest: 0.6,  charge: false, thief: true },
    seat:  { cost: 300, rest: 0.85, charge: true,  thief: true },
    cabin: { cost: 600, rest: 1.2,  charge: true,  thief: false }
  },

  // Memories you can collect in one trip.
  memories: ["m_ghat", "m_stop", "m_bulk", "m_horn", "m_meg", "m_story", "m_storm", "m_dol", "m_thief", "m_dawn"],

  // Badges kept between trips.
  badges: ["a_all", "a_frugal", "a_every", "a_awake", "a_stops", "a_horn", "a_thief", "a_storm"],

  // Passenger stories. Text for each lives in text.js as <id>_q, _a, _b, _ra, _rb.
  // a / b are the effects of each choice: m money, h hunger, e energy, b phone battery, mem = gives the story memory, stall = seconds the launch stops.
  stories: [
    { id: "st1", from: 0.04, to: 0.85, a: { b: -15, h: 8, mem: 1 }, b: {} },
    { id: "st2", from: 0.04, to: 0.85, a: { e: -8, mem: 1 }, b: {} },
    { id: "st3", from: 0.28, to: 0.90, a: { m: -80, h: 45 }, b: {} },
    { id: "st4", from: 0.20, to: 0.90, a: { e: -4, mem: 1 }, b: {} },
    { id: "st5", from: 0.04, to: 0.85, a: { b: -10, e: 8, mem: 1 }, b: {} },
    { id: "st6", from: 0.04, to: 0.90, a: { h: 8, e: 10 }, b: {} },
    { id: "st7", from: 0.30, to: 0.85, a: { stall: 7, mem: 1 }, b: { stall: 7 } },
    { id: "st8", from: 0.10, to: 0.90, a: { b: -8, e: 15 }, b: { e: -6 } }
  ]
};
