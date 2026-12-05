// The day and the weather for one run: a date in the year, the real sun and prayer times for the
// Dhaka to Barisal river (at that date), and a weather plan that follows Bangladesh's seasons:
//   winter (Dec to Feb): dry, hazy days and dense river fog after midnight, sometimes a winter drizzle
//   pre-monsoon (Mar to May): hot and hazy, with the kalbaishakhi, the north-wester squall, most likely late in the day
//   monsoon (Jun to Sep): grey skies, passing showers, long drizzle, now and then a squall or a depression in the Bay
//   autumn (Oct, Nov): clearing skies, the odd shower, the cyclone season's depressions, evening mist
// Times are clock minutes from midnight on the day the run starts (a night run goes past 1440).

const LAT = 23.0, LON = 90.5, TZ = 6;   // the middle of the route: the Meghna near Chandpur, Bangladesh time
const D = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
// 0 before a, rising to 1 at b, 1 until c, falling to 0 at d
export function env(m, a, b, c, d) {
  if (m <= a || m >= d) return 0;
  if (m < b) return sm((m - a) / (b - a || 1));
  if (m <= c) return 1;
  return 1 - sm((m - c) / (d - c || 1));
}

const MONTH_START = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365];
export function monthOf(doy) { let i = 0; while (doy > MONTH_START[i + 1]) i++; return i; }   // 0 = January
export function dayOfMonth(doy) { return doy - MONTH_START[monthOf(doy)]; }
export function seasonOf(doy) {
  const mo = monthOf(doy);
  return mo === 11 || mo <= 1 ? 'winter' : mo <= 4 ? 'pre' : mo <= 8 ? 'monsoon' : 'autumn';
}

// the sun's declination (radians) and the equation of time (minutes) on a day of the year
function solar(doy) {
  const g = 2 * Math.PI / 365 * (doy - 1);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  return { eqt, decl };
}
function hourAngle(altDeg, decl) {
  const c = (Math.sin(altDeg * D) - Math.sin(LAT * D) * Math.sin(decl)) / (Math.cos(LAT * D) * Math.cos(decl));
  return Math.acos(clamp(c, -1, 1)) / D;
}

// sunrise, sunset and the five prayer times, the way Bangladesh's mosques reckon them (the Islamic
// Foundation's method: Fajr and Isha at 18 degrees below the horizon, Asr by the Hanafi shadow rule,
// a couple of minutes' margin after noon and after sunset)
export function sunTimes(doy) {
  const { eqt, decl } = solar(doy);
  const noon = 720 - 4 * LON - eqt + TZ * 60;
  const at = (alt, sign) => noon + sign * 4 * hourAngle(alt, decl);
  const asrAlt = Math.atan(1 / (2 + Math.tan(Math.abs(LAT * D - decl)))) / D;
  const sunset = at(-0.833, 1);
  return {
    decl, noon, sunrise: at(-0.833, -1), sunset,
    fajr: at(-18, -1), dhuhr: noon + 2, asr: at(asrAlt, 1), maghrib: sunset + 2, isha: at(-18, 1)
  };
}

// the sun's altitude (degrees) and azimuth (radians, from north through east) at a clock minute
export function sunPos(doy, mins) {
  const { eqt, decl } = solar(doy);
  const noon = 720 - 4 * LON - eqt + TZ * 60;
  let h = ((mins - noon) / 4) % 360;
  if (h > 180) h -= 360; if (h < -180) h += 360;
  const sa = Math.sin(LAT * D) * Math.sin(decl) + Math.cos(LAT * D) * Math.cos(decl) * Math.cos(h * D);
  const alt = Math.asin(clamp(sa, -1, 1));
  const ca = (Math.sin(decl) - Math.sin(alt) * Math.sin(LAT * D)) / (Math.cos(alt) * Math.cos(LAT * D));
  let az = Math.acos(clamp(ca, -1, 1));
  if (h > 0) az = 2 * Math.PI - az;
  return { alt: alt / D, az };
}

// wind directions as the game uses them: the angle the wind blows TOWARD (0 = toward the north, +z)
const TO_N = 0, TO_SE = -0.75 * Math.PI, TO_S = Math.PI, TO_NE = -0.25 * Math.PI;

// how likely a kalbaishakhi is at an hour of the day: they brew in the afternoon heat and strike mostly
// between late afternoon and midnight
const kalHour = (m) => { const h = ((m / 60) % 24 + 24) % 24; return 0.25 + 0.75 * Math.exp(-(((h - 18.5 + 12) % 24 - 12) ** 2) / 18); };

// The plan for one run. mode (the Weather setting): auto (the real seasons, any day of the year),
// clear, rain (a monsoon day), storm (a kalbaishakhi day), fog (a winter night).
// t0..t1: the clock minutes the run can cover (from the ghat to arrival, with room to spare).
export function planWeather(mode, leg, rand = Math.random) {
  const depart = leg.departHour * 60, t0 = depart - (leg.ghatLead || 30), t1 = depart + (leg.dueMinutes || 250) + 40;
  const pick = (a, b) => a + rand() * (b - a);
  const doy = Math.floor(
    mode === 'storm' ? pick(84, 152) :                  // 25 March to 31 May
    mode === 'rain' ? pick(166, 258) :                  // mid June to mid September
    mode === 'fog' ? (rand() < 0.75 ? pick(335, 366) : pick(1, 42)) :   // December to early February
    pick(1, 366));
  const season = seasonOf(doy), mo = monthOf(doy);
  const sun = sunTimes(doy);
  const night = (m) => { const h = ((m / 60) % 24 + 24) % 24; return h < sun.sunrise / 60 - 0.3 || h > sun.sunset / 60 + 0.3; };
  // the window the voyage itself covers: weather is placed there, so it is met on the river
  // (a quick captain arrives well before the timetable says, so most of it goes in the first two thirds)
  const v0 = depart + 8, v1 = depart + (leg.dueMinutes || 250) * 0.7;
  const when = (w = () => 1) => { for (let i = 0; i < 30; i++) { const m = pick(v0, v1); if (rand() < w(m)) return m; } return pick(v0, v1); };

  const P = { mode, doy, season, sun, events: [], cloud: 0.08, haze: 0, rough: 0, wind: { a: TO_N, v: 3 } };
  const ev = (kind, at, o) => {
    const e = Object.assign({ kind, said: 0, rainbow: rand() < 0.55, light: 0, wind: 0, rain: 0 }, o);
    e.b = at; e.a = at - (o.approach || 10); e.c = at + (o.hold || 20); e.d = e.c + (o.clear || 20);
    P.events.push(e);
    return e;
  };
  const squall = (at, monsoon) => ev('squall', at, {
    approach: pick(18, 34), hold: pick(18, 42), clear: pick(25, 50),
    cloud: 1, rain: pick(0.75, 1), wind: pick(12, 22) * (monsoon ? 0.8 : 1), dir: (monsoon ? TO_NE : TO_SE) + (rand() - 0.5) * 0.9,
    light: pick(0.6, 1), hail: !monsoon && rand() < 0.12, dark: 1
  });
  const shower = (at, big = rand()) => ev('shower', at, {
    approach: pick(5, 12), hold: pick(4, 10) + big * 18, clear: pick(6, 16),
    cloud: 0.55 + big * 0.3, rain: 0.3 + big * 0.65, wind: 2 + big * 6, dir: P.wind.a + (rand() - 0.5), light: big > 0.75 ? pick(0.1, 0.4) : 0, dark: 0.55 + big * 0.3
  });

  if (mode === 'clear') {
    P.wind = { a: season === 'winter' ? TO_S : TO_N, v: pick(1.5, 4) };
    P.cloud = 0.05; P.haze = season === 'pre' ? 0.5 : 0.2;
  } else if (season === 'winter') {
    // the north wind of winter, light and dry; haze by day; the fog comes down on the rivers after midnight
    P.wind = { a: TO_S + (rand() - 0.5) * 0.8, v: pick(1, 3.5) };
    P.cloud = pick(0.02, 0.15); P.haze = pick(0.4, 0.8);
    const fogP = mode === 'fog' ? 1 : mo === 1 ? 0.35 : 0.6;
    // night fog: forms in the small hours, thickest around dawn, lifting an hour or two after sunrise
    const nightRun = night(v0) || night(v1);
    if (rand() < fogP) {
      if (nightRun && (v1 > 1440 || v0 < 9 * 60)) {
        const base = v1 > 1440 ? 1440 : 0;
        const a = base + pick(0, 3) * 60, peak = base + sun.sunrise - pick(30, 120);
        ev('fog', Math.max(a + 30, Math.min(peak, v1 - 20)), { approach: pick(40, 90), hold: pick(40, 120), clear: pick(50, 90), fog: pick(0.6, 1), cloud: 0.25, dark: 0.15 });
      } else if (mode === 'fog' || rand() < 0.45) {
        // a winter evening: mist rising off the river soon after sunset, thickening into fog
        ev('fog', Math.max(v0 + 20, Math.min(sun.sunset + pick(20, 70), v1 - 30)), { approach: pick(30, 60), hold: 400, clear: 60, fog: pick(0.45, 0.85), cloud: 0.2, dark: 0.1 });
      }
    }
    if (mode !== 'fog' && rand() < 0.06) { P.cloud = 0.5; shower(when(), rand() * 0.4); }   // a western disturbance: a grey day, light rain
  } else if (season === 'pre') {
    // hot, hazy, a steady southerly off the Bay; the kalbaishakhi gathers in the north-west
    P.wind = { a: TO_N + (rand() - 0.5) * 0.7, v: pick(3, 7) };
    P.cloud = pick(0.1, 0.35); P.haze = pick(0.5, 0.9);
    const p = mode === 'storm' ? 1 : [0, 0, 0.3, 0.5, 0.5][mo];
    if (rand() < p) {
      squall(when(kalHour), false);
      // now and then a second cell follows the first
      if (rand() < (mode === 'storm' ? 0.3 : 0.15)) { const e = P.events[P.events.length - 1]; if (e.d + 30 < v1) squall(pick(e.d + 30, v1), false); }
    } else if (rand() < 0.35) {
      ev('distant', when(kalHour), { approach: 20, hold: pick(30, 80), clear: 30, light: pick(0.4, 1), cloud: 0.15, dark: 0.15 });
    }
    if (rand() < 0.15) shower(when(), rand() * 0.6);
  } else if (season === 'monsoon') {
    // the south-west monsoon: humid wind from the sea, low grey cloud, rain on and off
    P.wind = { a: TO_NE + (rand() - 0.5) * 0.8, v: pick(4, 9) };
    P.cloud = pick(0.35, 0.75); P.rough = pick(0.05, 0.25); P.haze = 0.2;
    const forced = mode === 'rain';
    if (rand() < (forced ? 0.15 : 0.06) && mo >= 6) {
      // a monsoon depression in the Bay: wind and heavy rain the whole way
      P.cloud = 0.95; P.rough = 0.45; P.wind.v = pick(9, 14);
      ev('depression', v0 + 5, { approach: 60, hold: v1 - v0 + 60, clear: 30, rain: pick(0.6, 0.9), wind: pick(4, 8), dir: P.wind.a, light: 0.15, cloud: 1, dark: 0.85 });
    } else {
      if (rand() < (forced ? 0.35 : 0.25)) {
        // a day of drizzle: long, soft rain with heavier bursts
        P.cloud = Math.max(P.cloud, 0.7);
        ev('drizzle', when() - 40, { approach: 30, hold: pick(60, 160), clear: 40, rain: pick(0.2, 0.4), cloud: 0.85, dark: 0.6, wind: 2, dir: P.wind.a });
      }
      const n = forced ? 2 + Math.floor(rand() * 3) : [0, 1, 1, 2, 2, 3, 4][Math.floor(rand() * 7)];
      for (let i = 0; i < n; i++) shower(when());
      if (rand() < (forced ? 0.25 : 0.12)) squall(when(), true);
    }
  } else {
    // autumn: the rains taper off; clear blue skies and white clouds; the cyclone season's depressions
    P.wind = { a: (rand() < 0.5 ? TO_N : TO_S) + (rand() - 0.5), v: pick(1.5, 5) };
    P.cloud = pick(0.1, 0.4); P.haze = 0.3;
    if (rand() < (mo === 9 ? 0.06 : 0.04)) {
      P.cloud = 0.95; P.rough = 0.5; P.wind = { a: TO_N + (rand() - 0.5) * 0.6, v: pick(10, 15) };
      ev('depression', v0 + 5, { approach: 60, hold: v1 - v0 + 60, clear: 30, rain: pick(0.55, 0.9), wind: pick(5, 9), dir: P.wind.a, light: 0.2, cloud: 1, dark: 0.85 });
    } else {
      if (rand() < (mo === 9 ? 0.35 : 0.1)) shower(when());
      if (mo === 10 && rand() < 0.3) ev('fog', Math.max(v0 + 20, Math.min(sun.sunset + pick(30, 90), v1 - 30)), { approach: 50, hold: 400, clear: 60, fog: pick(0.3, 0.6), cloud: 0.15, dark: 0.1 });
    }
  }
  // Rain on most runs, not all: about three runs in four see some (more in the monsoon, fewer in the dry
  // winter), usually one spell, sometimes two, often soon after casting off; a squall on about one run in
  // four. The season still decides what kind: north-westers before the monsoon, showers and drizzle in it.
  if (mode !== 'clear' && mode !== 'fog') {
    const wet = () => P.events.filter((e) => e.rain > 0.15).length;
    const monsoon = P.season === 'monsoon';
    const forced = mode === 'rain' || mode === 'storm';
    const pRain = forced ? 1 : { winter: 0.55, pre: 0.75, monsoon: 0.92, autumn: 0.7 }[P.season];
    if (rand() < pRain) {
      if (!P.events.some((e) => e.kind === 'squall' || e.kind === 'depression') && rand() < (forced ? 0.25 : 0.2)) squall(when(kalHour), monsoon);
      // often the first rain comes soon after casting off
      if (!wet() && rand() < 0.6) shower(pick(depart + 10, depart + 50), 0.25 + rand() * 0.7);
      const want = 1 + (rand() < (monsoon || mode === 'rain' ? 0.6 : 0.3) ? 1 : 0);
      for (let i = 0; wet() < want && i < 4; i++) shower(when(), rand());
      // sometimes it is already raining at the ghat
      if (rand() < 0.15) ev('drizzle', depart - 12, { ghat: true, approach: 10, hold: pick(10, 30), clear: 15, rain: pick(0.25, 0.5), cloud: 0.8, dark: 0.55, wind: 2, dir: P.wind.a });
    }
  }
  P.events.sort((a, b) => a.a - b.a);
  P.forecast = forecastFor(P, rand);
  return P;
}

// move the river's weather (not the rain already falling at the ghat, nor the fog, which keeps to the night)
// by dt minutes, when the launch casts off early or late
export function shiftWeather(P, dt) {
  if (!P || !dt) return;
  for (const e of P.events) {
    if (e.ghat || e.kind === 'fog') continue;
    e.a += dt; e.b += dt; e.c += dt; e.d += dt;
  }
}

// what the weather office said in the morning. Usually right, not always.
function forecastFor(P, rand) {
  const k = new Set(P.events.map((e) => e.kind));
  let key = k.has('depression') ? 'fc_depression' : k.has('squall') ? (P.season === 'monsoon' ? 'fc_thunder' : 'fc_storm') :
    k.has('fog') ? (P.events.find((e) => e.kind === 'fog').c - P.events.find((e) => e.kind === 'fog').b > 300 ? 'fc_mist' : 'fc_fog') :
    k.has('drizzle') ? 'fc_drizzle' : k.has('shower') ? 'fc_shower' : k.has('distant') ? 'fc_distant' :
    P.season === 'pre' ? 'fc_hot' : P.season === 'monsoon' ? 'fc_cloudy' : P.season === 'winter' ? 'fc_haze' : 'fc_clear';
  // the forecast misses one time in eight: a storm nobody saw coming, or one that never came
  if (P.mode === 'auto' && rand() < 0.125) {
    const wrong = { fc_storm: 'fc_hot', fc_shower: 'fc_cloudy', fc_hot: 'fc_storm', fc_cloudy: 'fc_shower', fc_fog: 'fc_haze', fc_haze: 'fc_fog' }[key];
    if (wrong) key = wrong;
  }
  return key;
}

// The weather at clock minute m: the numbers everything else reads.
//   cloud 0..1 (cover), dark 0..1 (how black the sky is: a squall's shelf cloud is black, a drizzle grey),
//   rain 0..1, fog 0..1, wind (extra m/s from the squall or shower) and windDir, calm (0..1: the hush
//   before a squall's gust front), near / far (lightning, 0..1), rainbow (0..1, before the sun check),
//   storm (0..1: the squall's strength, for the waves and the launch's slamming)
export function weatherAt(P, m, out = {}) {
  out.cloud = P ? P.cloud : 0; out.dark = out.cloud * 0.35; out.rain = 0; out.fog = 0; out.wind = 0; out.windDir = P ? P.wind.a : 0;
  out.calm = 0; out.near = 0; out.far = 0; out.rainbow = 0; out.storm = 0; out.hail = 0;
  out.wall = 0; out.wallDir = 0; out.wallDark = 0;
  if (!P) return out;
  // the storm's cloud seen from afar: climbing over the horizon it comes from, then sinking away the way it goes
  const wall = (e, amt, dark) => {
    if (amt <= out.wall) return;
    out.wall = amt; out.wallDark = dark;
    out.wallDir = m < (e.b + e.c) / 2 ? e.dir + Math.PI : e.dir;
  };
  // slow swells in the rain: sheets and curtains sweeping across
  const curtain = 0.62 + 0.22 * Math.sin(m * 1.37 + 1.1) + 0.16 * Math.sin(m * 3.11 + 0.3);
  const or = (a, b) => 1 - (1 - a) * (1 - b);
  for (const e of P.events) {
    if (m < e.a - 40 || m > e.d + 40) continue;
    const { a, b, c, d } = e;
    if (e.kind === 'squall') {
      // the cloud leads: a black wall climbing out of the north-west while the air goes still
      const cl = env(m, a - 8, b - 2, c, d + 10);
      out.cloud = Math.max(out.cloud, cl);
      out.dark = Math.max(out.dark, cl * e.dark);
      out.calm = Math.max(out.calm, env(m, a + (b - a) * 0.4, b - 4, b - 4, b + 0.5));
      wall(e, env(m, a - 25, b, c, d + 25), 1);
      // the gust front: a sudden blast that eases off through the storm
      const w = env(m, b - 1, b + 1.2, b + (c - b) * 0.35, c + (d - c) * 0.6);
      if (w * e.wind > out.wind) { out.wind = w * e.wind * (0.85 + 0.15 * Math.sin(m * 2.3)); out.windDir = e.dir; }
      out.storm = Math.max(out.storm, w * clamp(e.wind / 16, 0, 1.2));
      // the rain: big drops a few minutes after the gust, then a downpour, then a long light trail
      const rn = env(m, b + 1.5, b + 5, c, c + (d - c) * 0.45) * e.rain * (0.75 + 0.25 * curtain) + env(m, c, c + 1, c + (d - c) * 0.4, d) * 0.3 * e.rain;
      out.rain = or(out.rain, rn);
      if (e.hail) out.hail = Math.max(out.hail, env(m, b + 3, b + 4, b + 7, b + 9));
      out.near = Math.max(out.near, env(m, b - 3, b + 2, c, c + (d - c) * 0.4) * e.light);
      out.far = Math.max(out.far, env(m, a - 5, a + 5, b - 2, b) * e.light, env(m, c, c + (d - c) * 0.3, d, d + 15) * e.light * 0.7);
      if (e.rainbow) out.rainbow = Math.max(out.rainbow, env(m, c + (d - c) * 0.35, c + (d - c) * 0.55, d - 2, d + 10));
    } else if (e.kind === 'shower' || e.kind === 'drizzle' || e.kind === 'depression') {
      const cl = env(m, a - 6, b, c, d + 6);
      out.cloud = Math.max(out.cloud, cl * e.cloud);
      out.dark = Math.max(out.dark, cl * e.dark);
      if (e.kind === 'shower') wall(e, env(m, a - 15, b, c, d + 15) * e.cloud, e.dark * 0.8);
      const swell = e.kind === 'drizzle' ? 0.7 + 0.3 * Math.max(0, Math.sin(m * 0.21)) : curtain;
      out.rain = or(out.rain, env(m, b - 2, b + 2, c, d) * e.rain * swell);
      const w = env(m, b - 2, b, c, d) * e.wind;
      if (w > out.wind) { out.wind = w; out.windDir = e.dir; }
      out.near = Math.max(out.near, env(m, b, b + 3, c, c + 5) * e.light);
      if (e.rainbow && e.kind === 'shower') out.rainbow = Math.max(out.rainbow, env(m, c + 2, c + (d - c) * 0.5, d, d + 12));
    } else if (e.kind === 'fog') {
      out.fog = Math.max(out.fog, env(m, a, b, c, d) * e.fog);
      out.cloud = Math.max(out.cloud, env(m, a, b, c, d) * e.cloud);
    } else if (e.kind === 'distant') {
      out.far = Math.max(out.far, env(m, a, b, c, d) * e.light);
      out.cloud = Math.max(out.cloud, env(m, a, b, c, d) * 0.3);
      if (!e.dir) e.dir = P.wind.a + Math.PI * 0.75;
      if (0.22 * env(m, a, b, c, d) > out.wall) { out.wall = 0.22 * env(m, a, b, c, d); out.wallDark = 0.9; out.wallDir = e.dir + Math.PI; }
    }
  }
  out.dark = Math.max(out.dark, out.rain * 0.55);
  return out;
}

// the messages as the weather changes (keys in text.js), once each
export function weatherNotes(P, m, wx) {
  const notes = [];
  for (const e of P.events) {
    if (e.kind === 'squall') {
      if (e.said === 0 && m > e.b - 14 && m < e.c) { e.said = 1; notes.push([P.season === 'monsoon' ? 'w_squall' : 'w_storm', 'warn']); }
      if (e.said === 1 && m > e.b + 0.5) { e.said = 2; notes.push(['w_gust', 'warn']); }
      if (e.said === 2 && e.hail && m > e.b + 3.5) { e.said = 2.5; notes.push(['w_hail', 'warn']); }
      if (e.said >= 2 && e.said < 3 && m > e.c + (e.d - e.c) * 0.5) { e.said = 3; notes.push(['w_stormEnd', '']); }
    } else if (e.kind === 'shower' && e.said === 0 && m > e.b - 1 && m < e.c) { e.said = 1; if (e.rain > 0.3) notes.push([e.rain > 0.7 ? 'w_downpour' : 'w_shower', '']); }
    else if (e.kind === 'drizzle' && e.said === 0 && m > e.b && m < e.c) { e.said = 1; notes.push(['w_drizzle', '']); }
    else if (e.kind === 'depression' && e.said === 0 && m > e.b) { e.said = 1; notes.push(['w_depression', 'warn']); }
    else if (e.kind === 'distant' && e.said === 0 && m > e.b + 4 && m < e.c) { e.said = 1; notes.push(['w_distant', '']); }
    else if (e.kind === 'fog') {
      if (e.said === 0 && m > e.b - 10 && m < e.c) { e.said = 1; notes.push([e.fog > 0.65 ? 'w_fog' : 'w_mist', 'warn']); }
      if (e.said === 1 && m > e.c + (e.d - e.c) * 0.5) { e.said = 2; notes.push(['w_fogLift', 'good']); }
    }
  }
  if (!P.rainbowSaid && wx.rainbowSeen > 0.35) { P.rainbowSaid = true; notes.push(['w_rainbow', 'good']); }
  return notes;
}

// The calls to prayer the run will hear: each prayer time that falls between t0 and t1, and for each, the
// mosques that take it up: the nearest first, then a farther one or two a little later.
export function planAzan(sun, t0, t1, bigCity, rand = Math.random) {
  const out = [];
  for (const day of [0, 1440]) {
    for (const name of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
      const T = sun[name] + day;
      if (T < t0 + 2 || T > t1) continue;
      // the nearest mosque, clear; then one or two farther off, softer, starting a little later so the
      // voices overlap only as an echo of each other, never as a crowd
      const n = 1 + (bigCity ? 2 : rand() < 0.6 ? 1 : 0);
      const callers = [];
      let at = T + rand() * 1.5;
      for (let i = 0; i < n; i++) {
        callers.push({ at, gain: i === 0 ? 1 : 0.35 + rand() * 0.2, far: i > 0, started: false });
        at += 4 + rand() * 6;
      }
      out.push({ name, T, callers, said: false });
    }
  }
  return out;
}
