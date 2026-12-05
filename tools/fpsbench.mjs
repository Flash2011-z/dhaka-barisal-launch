// Frame-cost bench for the four test spots in PLAN.md: Sadarghat, mid-river, the storm and night.
// usage: node tools/fpsbench.mjs [quality,...] [cpuSlowdown]
//   e.g. node tools/fpsbench.mjs low,medium,high 4
// Needs the game served at URL (default http://localhost:5173/): npm run build, then npx vite preview --port 5173
// (npm run dev works too, but is slower to start). Set CHROME to your Chrome / Chromium binary.
// The GPU is software (SwiftShader), so the fps here are only good for comparing scenes and settings,
// not as phone numbers. What carries over to a phone: draw calls, triangles (all passes, shadows and
// reflection included), pixels drawn, and the game's own JavaScript time per frame (with the CPU slowed
// down to roughly an old phone's).
import puppeteer from 'puppeteer-core';

const quals = (process.argv[2] || 'low,medium,high').split(',');
const slow = +(process.argv[3] || 1);
const URL = process.env.URL || 'http://localhost:5173/';
const CHROME = process.env.CHROME || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/opt/pw-browsers/chromium');
const SECS = +(process.env.SECS || 5);
// LEVELS=0,2,4 also measures the auto-quality steps (see qLevels in src/game/game.js)
const LEVELS = (process.env.LEVELS || '0').split(',').map(Number);

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--autoplay-policy=no-user-gesture-required']
});

const SCENES = {
  // at the pontoon, boarding passengers, before departure
  sadarghat: `game.startGhat()`,
  // the open Meghna, half way, in daylight, under way
  midriver: `place(0.5, 15.6 * 60, null)`,
  // the storm at its height (rain, lightning, steep waves), late afternoon
  storm: `place(0.55, 16.5 * 60, 'storm')`,
  // full night mid-river: launch lights, searchlight, glow
  night: `place(0.45, 19.5 * 60, null)`,
  // the ilish grounds off Chandpur: the most fishing boats and nets, by day and by night (lanterns)
  fishing: `place(0.86, 16 * 60, null); game.fishing?.reset(200, game.player.s)`,
  fishnight: `place(0.86, 19.5 * 60, null); game.fishing?.reset(200, game.player.s)`
};

const results = [];
for (const q of quals) {
  for (const lvl of LEVELS) for (const [name, setup] of Object.entries(SCENES)) {
    const page = await browser.newPage();
    // a typical older Android: 720 x 1600 screen, devicePixelRatio 2
    await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.evaluateOnNewDocument((q) => {
      localStorage.setItem('launch_captain_v1', JSON.stringify({ quality: q, autoQ: false, ctrlV2: true, controls: 'wheel', lookHint: true, weather: 'clear', mute: true }));
    }, q);
    await page.goto(URL, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction('window.game && game.shown', { timeout: 120000 });
    await page.evaluate(`(() => {
      const g = window.game;
      g.noAdapt = true; g.adapt = () => {};
      window.place = (k, mins, wx) => {
        g.startGhat(); g.depart();
        const R = g.R, p = g.player, rv = g.river;
        const s = rv.L * k;
        Object.assign(p, { s, x: rv.center(s), heading: rv.dir(s), v: 6, throttle: 2 });
        R.undockStage = 3; R.mins = mins; R.sunsetSaid = true; R.azanSaid = true;
        Object.assign(g.rival, { s: s + 120, x: rv.center(s + 120) + 60, heading: rv.dir(s + 120), v: 6 });
        if (wx === 'storm') R.stormPlan = { s0: s - 2000, rise: 700, hold: 6000, fall: 800 };
        else R.stormPlan = null;
        for (const v of g.traffic.list.slice()) g.traffic.remove(v);
        g.traffic.populate(Math.max(0, s - 600), s + 1600);
      };
      ${setup};
      g.setLevel(Math.min(${lvl}, g.qLevels().length - 1));
      // count every pass (reflection, shadows, main, glow) in one frame
      const info = g.renderer.info; info.autoReset = false;
      const f0 = g.frame.bind(g);
      window.__b = { n: 0, js: 0, all: 0, calls: 0, tris: 0, on: false };
      g.frame = () => {
        const b = window.__b, t0 = performance.now();
        info.reset();
        f0();
        const t1 = performance.now();
        if (b.on) { b.n++; b.all += t1 - t0; b.calls += info.render.calls; b.tris += info.render.triangles; }
      };
      // measure the logic separately by wrapping the update functions
      for (const fn of ['updateGhat', 'updateVoyage', 'syncMeshes', 'updateCamera', 'updateWorld']) {
        const o = g[fn].bind(g);
        g[fn] = (...a) => { const t = performance.now(); const r = o(...a); if (window.__b.on) window.__b.js += performance.now() - t; return r; };
      }
    })()`);
    // let it settle (shaders compile, scenery LOD catches up)
    await new Promise((r) => setTimeout(r, 4000));
    const cdp = await page.createCDPSession();
    if (slow > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
    await page.evaluate('window.__b.on = true');
    const t0 = Date.now();
    await new Promise((r) => setTimeout(r, SECS * 1000));
    const b = await page.evaluate('({ ...window.__b, night: game.sky.night, storm: game.R.storm, pr: game.renderer.getPixelRatio(), w: innerWidth, h: innerHeight, mirror: !!game.mirror, shadows: game.renderer.shadowMap.enabled })');
    const secs = (Date.now() - t0) / 1000;
    const row = {
      quality: q, level: lvl, scene: name,
      swFps: +(b.n / secs).toFixed(1),
      frameMs: +(b.all / b.n).toFixed(1),
      jsMs: +(b.js / b.n).toFixed(2),
      calls: Math.round(b.calls / b.n),
      triK: Math.round(b.tris / b.n / 1000),
      px: Math.round(b.w * b.pr) + 'x' + Math.round(b.h * b.pr),
      night: +b.night.toFixed(2), storm: +b.storm.toFixed(2),
      errs: errs.length ? errs.slice(0, 2).join(' | ') : ''
    };
    results.push(row);
    console.error(JSON.stringify(row));
    await page.close();
  }
}
await browser.close();
console.log(`\nCPU slowdown x${slow}. swFps/frameMs are software-GPU numbers (compare only). jsMs = game logic per frame.`);
console.table(results);
