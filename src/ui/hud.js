import { t, num, money, clock, launchName, getLang } from '../core/i18n.js';
import { LAUNCHES } from '../data/launches.js';
import { ROUTES } from '../data/routes.js';

const $ = (id) => document.getElementById(id);
const cache = {};
function setText(id, v) { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } }
function setHTML(id, v) { $(id).innerHTML = v; }
export function show(id, on) { $(id).classList.toggle('hide', !on); }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// arc on the roll gauge between two angles (radians, 0 = upright)
function arc(a0, a1, r = 46) {
  const p = (a) => `${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`;
  return `M ${p(a0)} A ${r} ${r} 0 0 ${a1 > a0 ? 1 : 0} ${p(a1)}`;
}
const GAUGE = 1.3;   // the gauge shows ±GAUGE*capsize angle across ±75°

export class HUD {
  constructor() {
    this.toastT = 0;
    this.toastPri = 0;
    this.gToastT = 0;
    $('rollArc').setAttribute('d', arc(-1.31, 1.31));
  }

  clearCache() { for (const k in cache) delete cache[k]; }

  // forget the last trip's messages and title cards (quitting to the menu, or sailing again)
  clearMessages() {
    this.titleQ = []; this.titleT = 0; $('title').className = '';
    this.toastT = 0; this.toastPri = 0; $('toast').className = '';
  }

  toast(msg, kind = '', sec = 3.5, pri = 1) {
    if (this.toastT > 0 && pri < this.toastPri) return;
    const el = $('toast');
    el.textContent = msg;
    el.className = 'on ' + kind;
    this.toastT = sec;
    this.toastPri = pri;
  }

  gToast(msg) { setText('gToast', msg); this.gToastT = 4; }

  // a big name across the screen when passing a town, bridge or landmark
  title(e) {
    this.titleQ = this.titleQ || [];
    this.titleQ.push(e);
    if (!this.titleT || this.titleT <= 0) this.nextTitle();
  }
  nextTitle() {
    const e = this.titleQ.shift();
    const el = $('title');
    if (!e) { el.className = ''; return; }
    const bn = getLang() === 'bn';
    $('titleMain').textContent = bn ? e.bn : e.en;
    $('titleSub').textContent = (bn ? e.sub_bn : e.sub_en) || (bn ? e.en : e.bn);
    el.className = 'on' + (e.big ? ' big' : '');
    this.titleT = e.big ? 4.2 : 3.2;
  }

  tick(dt) {
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) { $('toast').className = ''; this.toastPri = 0; }
    }
    if (this.titleT > 0) {
      this.titleT -= dt;
      if (this.titleT <= 0.6 && this.titleT + dt > 0.6) $('title').className = $('title').className.replace('on', 'off');
      if (this.titleT <= 0) this.nextTitle();
    }
    if (this.gToastT > 0) { this.gToastT -= dt; if (this.gToastT <= 0) setText('gToast', ''); }
  }

  // ---- on the river ----
  setupRoll(capsize) {
    this.cap = capsize;
    const k = 1.31 / GAUGE;   // radians of gauge per capsize fraction
    $('rollAmberL').setAttribute('d', arc(-0.55 * k, -0.8 * k));
    $('rollAmberR').setAttribute('d', arc(0.55 * k, 0.8 * k));
    $('rollRedL').setAttribute('d', arc(-0.8 * k, -1.31));
    $('rollRedR').setAttribute('d', arc(0.8 * k, 1.31));
  }

  river(d) {
    const pl = d.place ? (getLang() === 'bn' ? d.place.bn : d.place.en) : '';
    // a place named after its river (Kirtankhola on the Kirtankhola) is named once
    const here = pl && pl !== t(d.zone) ? pl + ' · ' : '';
    setText('place', `${here}${t(d.zone)} · ${t('hud_next', { place: t(d.toName), d: num(d.km) })}`);
    setText('clock', `${clock(d.mins)} · ${t('hud_due', { t: clock(d.due) })}`);
    $('clock').classList.toggle('late', d.mins > d.due);
    $('meDot').style.left = (d.me * 100).toFixed(2) + '%';
    $('rivDot').style.left = (d.riv * 100).toFixed(2) + '%';
    const frac = d.roll / this.cap;
    const ang = Math.max(-1.31, Math.min(1.31, (frac * 1.31) / GAUGE));
    $('rollNeedle').setAttribute('transform', `rotate(${(ang * 180 / Math.PI).toFixed(1)})`);
    $('rollNeedle').setAttribute('stroke', Math.abs(frac) > 0.8 ? '#ff6b5b' : Math.abs(frac) > 0.55 ? '#ffd24a' : '#fff');
    setText('rollLbl', `${t('hud_roll')} ${num(Math.round(Math.abs(d.roll) * 180 / Math.PI))}°`);
    setText('paxL', t('hud_pax'));
    setText('paxV', `${num(d.pax)} / ${num(d.cap)}`);
    $('paxV').style.color = d.pax > d.cap ? '#ffb3a8' : '';
    setText('comfL', t('hud_comfort'));
    setText('hullL', t('hud_hull'));
    $('comfB').style.width = d.comfort + '%';
    $('comfB').classList.toggle('low', d.comfort < 35);
    $('hullB').style.width = d.hull + '%';
    $('hullB').classList.toggle('low', d.hull < 35);
    setText('spd', num(Math.round(Math.abs(d.speed) * 1.94)));
    if (d.windKmh !== undefined) {
      // the arrow shows where the wind blows, relative to the bow (up = ahead)
      $('windA').style.transform = `rotate(${(d.windRel * 180 / Math.PI).toFixed(0)}deg)`;
      setText('windT', `${num(Math.round(d.windKmh))} ${t('kmh')}`);
    }
    setText('thrLbl', t('thr_' + (d.throttle < 0 ? 'R' : d.throttle)));
    document.querySelectorAll('#thrSteps i').forEach((el) => {
      const v = +el.dataset.t;
      el.classList.toggle('on', d.throttle < 0 ? v === -1 : v >= 1 && v <= d.throttle);
    });
    setText('hornB', t('horn'));
    $('hornB').classList.toggle('pulse', !!d.hornUrgent);
    $('vignette').style.opacity = Math.max(0, (Math.abs(frac) - 0.6) * 2.2).toFixed(2);
  }

  // ---- ghat ----
  ghat(d) {
    setText('gTitle', t(d.title || 'g_title'));
    setText('gClock', `${t('g_now', { t: clock(d.mins) })} · ${d.mins > d.sched ? t('g_late', { m: num(Math.round(d.mins - d.sched)) }) : t('g_sched', { t: clock(d.sched) })}`);
    $('gClock').classList.toggle('late', d.mins > d.sched);
    setText('gFareL', t('g_fare'));
    setText('gFareV', money(d.fare));
    setText('gRival', d.rivalLeft ? t('g_rivalLeft', { name: d.rivalName }) : t('g_rivalFare', { name: d.rivalName, f: money(d.rivalFare) }));
    setText('gLimitL', t('g_limit'));
    setText('gLimitV', num(d.limit));
    const lf = d.boarded / d.cap;
    const full = 2;
    $('loadFill').style.width = Math.min(100, (lf / full) * 100) + '%';
    $('loadCap').style.left = (100 / full) + '%';
    const risk = lf <= 0.9 ? 'risk_ok' : lf <= 1.05 ? 'risk_full' : lf <= 1.3 ? 'risk_over' : 'risk_danger';
    const col = { risk_ok: '#3fbf7f', risk_full: '#9ccf4a', risk_over: '#f2b705', risk_danger: '#e0412f' }[risk];
    $('loadFill').style.background = col;
    setText('gBoarded', `${t('g_boarded')}: ${num(Math.floor(d.boarded))} · ${t('g_licensed', { c: num(d.cap) })}`);
    setText('gRisk', t(risk));
    $('gRisk').style.color = col;
    setText('gWaiting', t('g_waiting', { n: num(Math.max(0, Math.floor(d.waiting))) }));
    setText('departB', t('g_depart'));
  }

  // ---- menu ----
  menu(state) {
    setText('mTitle', t('title'));
    setText('mSub', t('sub'));
    setText('mRouteL', t('routes'));
    setText('mLaunchL', t('yourLaunch'));
    setText('mSetL', t('settings'));
    setText('playB', t('play'));
    setText('mBank', `${t('bank', { m: money(state.bank) })} · ${t('best', { s: num(state.best || 0) })}`);
    setText('mHow', t('howto'));
    setText('mKeys', t('keys'));
    // a route is open once bought (or free); a locked one can be bought when the bank has enough
    setHTML('routes', ROUTES.map((r) => {
      const open = !r.unlock || state.unlocked.includes(r.id);
      const canBuy = !open && state.bank >= r.unlock;
      const note = open ? t('via_' + r.id) : t(canBuy ? 'unlock' : 'locked', { cost: money(r.unlock) });
      return `<button class="route ${r.id === state.route ? 'sel' : ''}" data-route="${esc(r.id)}" ${open || canBuy ? '' : 'disabled'}><b>${esc(t('r_' + r.id))}</b><small>${esc(note)}</small></button>`;
    }).join(''));
    const spec = LAUNCHES[state.launchIdx];
    setText('pName', launchName(spec));
    setText('pCap', t('cap', { n: num(spec.capacity) }));
    setText('bSpdL', t('st_speed')); setText('bTrnL', t('st_turn')); setText('bStbL', t('st_stab'));
    $('bSpd').style.width = ((spec.speed - 0.85) / 0.3) * 100 + '%';
    $('bTrn').style.width = ((spec.turn - 0.75) / 0.5) * 100 + '%';
    $('bStb').style.width = ((spec.stab - 0.8) / 0.4) * 100 + '%';
    setText('sCtrl', `${t('ctrl')}: ${t({ wheel: 'ctrl_wheel', drag: 'ctrl_drag', buttons: 'ctrl_btn' }[state.controls] || 'ctrl_wheel')}`);
    setText('sQual', `${t('quality')}: ${t('q_' + state.quality)}`);
    setText('sAutoQ', `${t('autoQ')}: ${t(state.autoQ ? 'on' : 'off')}`);
    setText('pzAuto', `${t('autoQ')}: ${t(state.autoQ ? 'on' : 'off')}`);
    setText('pzFps', `${t('fpsSet')}: ${t(state.fps ? 'on' : 'off')}`);
    setText('pzSnd', `${t('sound')}: ${t(state.mute ? 'off' : 'on')}`);
    setText('sFps', `${t('fpsSet')}: ${t(state.fps ? 'on' : 'off')}`);
    setText('sWx', `${t('wx')}: ${t('wx_' + (state.weather || 'auto'))}`);
    setText('sSnd', `${t('sound')}: ${t(state.mute ? 'off' : 'on')}`);
    setText('sLang', t('langBtn'));
    setText('pzT', t('paused')); setText('pzResume', t('resume')); setText('pzQuit', t('quit'));
  }

  results(r) {
    const row = (a, b, cls = '') => `<span class="${cls}">${esc(a)}</span><span class="${cls}">${esc(b)}</span>`;
    const timeTxt = r.late <= 0 ? (r.late > -3 ? t('res_ontime') : t('res_early', { m: num(Math.round(-r.late)) })) : t('res_late', { m: num(Math.round(r.late)) });
    setHTML('resCard', `
      <h2>${esc(t(r.title || 'res_title'))}</h2>
      <p class="mut">${esc(t('res_time', { t: clock(r.arrive), d: clock(r.due) }))} · ${esc(timeTxt)}</p>
      <div class="res">
        ${row(t('res_fares', { n: num(r.pax), f: money(r.fare) }), money(r.fares))}
        ${row(t('res_fuel'), money(-r.fuel), 'neg')}
        ${r.damage ? row(t('res_damage'), money(-r.damage), 'neg') : ''}
        ${r.fines ? row(t('res_fines'), money(-r.fines), 'neg') : ''}
        ${row(t('res_profit'), money(r.profit), 'tot')}
      </div>
      <div class="res">
        ${row(t('res_profit'), t('pts', { n: num(r.pts.profit) }))}
        ${row(timeTxt, t('pts', { n: num(r.pts.time) }))}
        ${row(t('res_safety'), t('pts', { n: num(r.pts.safety) }))}
        ${row(r.beatRival ? t('res_rivalBeat', { name: r.rivalName }) : t('res_rivalLost', { name: r.rivalName }), t('pts', { n: num(r.pts.rival) }))}
      </div>
      <div class="mut" style="text-align:center">${esc(t('res_score'))}</div>
      <div class="score">${num(r.score)}</div>
      ${r.newBest ? `<div class="badge">${esc(t('res_newBest'))}</div>` : ''}
      <button id="resAgain" class="p big">${esc(t('res_again'))}</button>
      <button id="resMenu">${esc(t('res_menu'))}</button>`);
  }

  sunk(d) {
    setHTML('sunkCard', `
      <h2>${esc(t(d.cause === 'hull' ? 'sunk_title_hull' : 'sunk_title'))}</h2>
      <p>${esc(t(d.cause === 'hull' ? 'sunk_hull' : d.over ? 'sunk_body' : 'sunk_roll', { n: num(d.pax), c: num(d.cap) }))}</p>
      <p class="mut">${esc(t('sunk_safety'))}</p>
      <button id="sunkAgain" class="p big">${esc(t('sunk_try'))}</button>
      <button id="sunkMenu">${esc(t('res_menu'))}</button>`);
  }
}
