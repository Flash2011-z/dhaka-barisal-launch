/* Game logic: needs, route and landings, events, bulkheads, stories, badges, saving, share card. */
(function () {
  "use strict";
  var D = window.DATA, TX = window.TXT, Rn = window.Render, Au = window.Sound;
  var $ = function (i) { return document.getElementById(i); };
  var cv = $("c"), g = cv.getContext("2d"); cv.width = 320; cv.height = 180;

  // ---- saved progress ----
  var KEY = "dbl_save_v1", sv = { lang: "en", mute: false, trips: 0, ach: {}, cls: {}, best: 0 };
  try { var raw = localStorage.getItem(KEY); if (raw) { var o = JSON.parse(raw); for (var k in o) sv[k] = o[k]; } } catch (e) {}
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(sv)); } catch (e) {} }

  var L = sv.lang === "bn" ? "bn" : "en";
  function tr(key) { var v = TX[L][key]; return v === undefined ? (TX.en[key] === undefined ? key : TX.en[key]) : v; }
  function num(n) { return L === "bn" ? String(n).replace(/\d/g, function (c) { return "০১২৩৪৫৬৭৮৯"[c]; }) : String(n); }
  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  var BASE = 1 / 230;      // trip progress per second at full speed
  var DOCK_TIME = 16;      // seconds the launch stays at each landing
  var PRICE = { snack: 30, chai: 10, fish: 80, dchai: 5 };
  var S = { run: false, p: 0, ents: [], mem: [], money: 0, hun: 0, en: 0, bat: 0, ns: 1, crowd: .5 };
  var tt = 0, last = 0, cache = {};

  function say(s) { $("toast").textContent = s; }
  function mem(id) { if (S.mem.indexOf(id) < 0) { S.mem.push(id); say(tr("memo") + tr(id)); Au.ding(); } }
  function nameOf(stop) { return tr("s_" + stop.id); }
  function setText(id, v) { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } }
  function show(id, on) { var e = $(id); if (e) e.classList.toggle("hide", !on); }

  // ---- starting a trip ----
  function begin(c) {
    var k = D.classes[c];
    S = { run: true, cls: c, k: k, p: 0, money: 800 - k.cost, hun: 90, en: 85, bat: 90, sl: false, chg: false, mem: [],
      ns: 1, storm: false, stormDone: false, fogOn: false, fogDone: false, fogA: 0, flash: 0, kick: 0,
      dock: null, off: {}, alert: null, choice: null, seen: {}, evT: 12, spT: 1, bulkDone: false, bulkSeen: false,
      ents: [], dol: null, crowd: .8, thiefT: 0, thiefDone: false, slept: false, stall: 0, t0: 0, deadSaid: false, result: null, hornCool: 0 };
    spawn("far"); spawn("far"); spawn("mid");
    S.ents.forEach(function (e, i) { e.x = 60 + i * 90; });
    show("start", false); show("end", false); show("tipn", false);
    cache = {}; say(tr("go")); Au.init(); Au.horn(true);
  }

  // ---- river traffic ----
  function spawn(lane, forceBulk) {
    var bulk = forceBulk || Math.random() < (lane === "far" ? .55 : .5);
    var e = { lane: lane, kind: bulk ? "bulk" : "boat", x: 340 + Math.random() * 40, w: bulk ? rnd(70, 96) : 20,
      v: bulk ? rnd(-6, 24) : rnd(-4, 14) };
    e.y = lane === "far" ? 100 : lane === "mid" ? 142 : 150;
    if (lane === "far" && bulk) e.y = 102;
    S.ents.push(e); return e;
  }
  function speedPx() { return S.dock ? 0 : (S.sl ? 2 : 1) * BASE * Rn.WORLD * (S.fogOn ? .6 : 1) * (S.stall > 0 ? 0 : 1); }

  // ---- alerts (timed button the player must press) ----
  function setAlert(kind, t, need) { S.alert = { k: kind, t: t, need: need || 1, cnt: 0 }; }
  function resolveAlert(ok) {
    var a = S.alert; if (!a) return; S.alert = null;
    if (a.k === "grip") {
      S.storm = false;
      if (ok) { mem("m_storm"); S.stormOk = true; say(tr("stormOk")); } else { S.en = Math.max(0, S.en - 25); say(tr("stormBad")); }
    } else if (a.k === "horn") {
      var e = S.missEnt;
      if (ok) { Au.horn(); mem("m_horn"); S.hornOk = true; say(tr("bulkOk")); if (e) { e.swerve = true; } }
      else { S.kick = 1; S.en = Math.max(0, S.en - 10); say(tr("bulkBad")); }
      if (e) e.miss = false; S.missEnt = null;
    } else if (a.k === "thief") {
      S.thiefDone = true;
      if (ok) { mem("m_thief"); S.thiefOk = true; say(tr("thiefOk")); }
      else { S.money = Math.max(0, S.money - 120); say(tr("thiefBad")); }
      S.sl = false;
    }
  }

  // ---- stories ----
  function eligibleStories() {
    var night = Rn.dark(S.p) > .55;
    return D.stories.filter(function (s) { return !S.seen[s.id] && S.p >= s.from && S.p <= s.to; });
  }
  function openStory(s) {
    S.seen[s.id] = true; S.choice = s;
    setText("chq", tr(s.id + "_q")); setText("cha", tr(s.id + "_a")); setText("chb", tr(s.id + "_b"));
    show("choice", true);
  }
  function applyEffect(fx) {
    if (fx.m) S.money = Math.max(0, S.money + fx.m);
    if (fx.h) S.hun = cl(S.hun + fx.h, 0, 100);
    if (fx.e) S.en = cl(S.en + fx.e, 0, 100);
    if (fx.b) S.bat = cl(S.bat + fx.b, 0, 100);
    if (fx.stall) S.stall = fx.stall;
    if (fx.mem) mem("m_story");
  }
  function choose(which) {
    var s = S.choice; if (!s) return;
    if (which === "a" && s.a.m && S.money < -s.a.m) { say(tr("nomoney")); return; }
    S.choice = null; show("choice", false);
    var res = tr(s.id + "_r" + which); applyEffect(s[which]);
    say(res);
  }

  // ---- landings ----
  function arrive(i) {
    var st = D.stops[i];
    S.sl = false; S.chg = S.chg;
    if (st.id === "bar") { S.p = 1; finish("arrived"); return; }
    S.dock = { i: i, t: DOCK_TIME, off: false, warned: false };
    S.crowd = rnd(.35, 1);
    say(tr("arr_" + st.id)); Au.horn();
  }
  function depart() {
    S.dock = null; S.ns++; S.p += .0015; S.crowd = rnd(.4, 1); say(tr("depart")); Au.horn(true);
  }

  // ---- finishing ----
  function finish(result) {
    S.run = false; S.result = result; S.alert = null; S.choice = null; S.storm = false;
    Au.setLevels({}); show("choice", false); show("alertb", false); show("dockrow", false);
    var newB = [];
    function award(id) { if (!sv.ach[id]) { sv.ach[id] = true; newB.push(id); } }
    if (result === "arrived") {
      sv.cls[S.cls] = true; sv.trips++;
      if (S.mem.length >= D.memories.length) award("a_all");
      if (S.money >= 300) award("a_frugal");
      if (sv.cls.deck && sv.cls.seat && sv.cls.cabin) award("a_every");
      if (!S.slept) award("a_awake");
      if (Object.keys(S.off).length >= D.stops.length - 2) award("a_stops");
      if (S.hornOk) award("a_horn");
      if (S.thiefOk) award("a_thief");
      if (S.stormOk) award("a_storm");
      sv.best = Math.max(sv.best, S.mem.length);
      mem("m_dawn");
    }
    persist();
    var ok = result === "arrived";
    setText("endT", tr(ok ? "endT" : "endLT")); setText("endS", tr(ok ? "endS" : "endLS"));
    var h = "<p>" + tr("mems") + ": " + num(S.mem.length) + " / " + num(D.memories.length) + "</p><ul>" +
      S.mem.map(function (m) { return "<li>" + tr(m) + "</li>"; }).join("") + "</ul>" +
      "<p>" + tr("left") + ": ৳" + num(S.money) + "</p>" +
      "<p>" + tr("stopsOff") + ": " + num(Object.keys(S.off).length) + "</p>";
    if (newB.length) h += "<p><b>" + tr("newBadge") + ":</b> " + newB.map(tr).join(", ") + "</p>";
    $("sum").innerHTML = h; cache.sum = null;
    show("end", true);
    $("share").disabled = !ok;
  }

  // ---- update ----
  function update(dt) {
    if (!S.run) return;
    var docked = !!S.dock, nxt = D.stops[S.ns];
    S.kick = Math.max(0, S.kick - dt * .8);
    S.flash = Math.max(0, S.flash - dt * 3);
    S.hornCool = Math.max(0, S.hornCool - dt);

    if (!docked) {
      var dist = nxt.p - S.p;
      var v = BASE * (S.fogOn ? .6 : 1) * (S.sl ? 2 : 1) * (S.stall > 0 ? 0 : 1) * cl(dist / .02, .2, 1);
      S.p = Math.min(nxt.p, S.p + v * dt);
      if (nxt.p - S.p < .0006) { arrive(S.ns); if (!S.run) return; docked = true; }
    } else {
      S.dock.t -= dt;
      if (S.dock.t <= 4 && !S.dock.warned) { S.dock.warned = true; Au.horn(); say(tr("hornWarn")); }
      if (S.dock.t <= 0) { if (S.dock.off) { finish("left"); return; } depart(); docked = false; }
    }
    if (S.stall > 0) S.stall = Math.max(0, S.stall - dt);

    // needs
    var d = dt * (S.sl ? 2 : 1);
    S.hun -= .4 * d * (S.sl ? .6 : 1);
    S.bat -= .35 * d;
    if (S.chg && S.k.charge) S.bat += 2.2 * d;
    if (S.sl) { S.en += .9 * S.k.rest * d; S.slept = true; } else S.en -= (S.hun <= 0 ? .6 : .28) * d;
    S.hun = cl(S.hun, 0, 100); S.en = cl(S.en, 0, 100); S.bat = cl(S.bat, 0, 100);
    if (S.bat <= 0) { S.chg = S.chg && S.k.charge; if (!S.deadSaid) { S.deadSaid = true; say(tr("dead")); } }
    if (S.t0 < 1.2 && (S.t0 += dt) >= 1.2) mem("m_ghat");
    if (S.p > .5) mem("m_meg");

    // weather
    if (S.p > .3 && !S.fogDone) { S.fogOn = true; S.fogDone = true; say(tr("fog")); }
    if (S.fogOn && S.p > .4) { S.fogOn = false; say(tr("fogEnd")); }
    S.fogA += ((S.fogOn ? 1 : 0) - S.fogA) * Math.min(1, dt * 1.2);
    if (S.p > .58 && !S.stormDone && !docked && !S.alert) { S.stormDone = true; S.storm = true; S.sl = false; setAlert("grip", 9, 6); say(tr("storm")); Au.thunder(); }
    if (S.storm && Math.random() < dt * .35) { S.flash = .5; Au.thunder(); }

    // alert timer
    if (S.alert) { S.alert.t -= dt; if (S.alert.t <= 0) resolveAlert(false); }

    // river traffic
    var sp = speedPx(); S.spT -= dt;
    if (S.spT <= 0) { spawn(Math.random() < .5 ? "far" : (Math.random() < .5 ? "mid" : "near")); S.spT = rnd(5, 11); }
    for (var i = S.ents.length - 1; i >= 0; i--) {
      var e = S.ents[i]; e.x -= (sp + e.v) * dt;
      if (e.swerve && e.y < 168) e.y += dt * 14;
      if (e.kind === "bulk" && e.lane !== "far" && e.x < 230 && e.x > 90 && !S.bulkSeen) { S.bulkSeen = true; mem("m_bulk"); say(tr("bulkPass")); }
      if (e.miss && !S.alert && e.x < 270) { S.missEnt = e; setAlert("horn", 4, 1); say(tr("bulkWarn")); Au.horn(); }
      if (e.miss && e.x < 130 && S.alert && S.alert.k === "horn") { /* time runs out in the alert timer */ }
      if (e.x < -130) S.ents.splice(i, 1);
    }
    if (!S.bulkDone && S.p > .38 && !docked && !S.alert && !S.storm) {
      S.bulkDone = true; var b = spawn("near", true); b.miss = true; b.w = 96; b.v = 36; b.y = 140;
    }

    // thief while sleeping on deck or seat
    if (S.sl && S.k.thief && !S.thiefDone && Rn.dark(S.p) > .6) {
      if (S.thiefT <= 0) S.thiefT = rnd(7, 14);
      S.thiefT -= dt; if (S.thiefT <= 0 && !S.alert) { setAlert("thief", 3.5, 1); say(tr("thief")); }
    } else if (!S.sl) S.thiefT = 0;

    // stories and ambient lines
    if (!S.alert && !S.choice && !S.storm && S.stall <= 0 && !(S.dock && S.dock.off)) {
      S.evT -= dt;
      if (S.evT <= 0) {
        S.evT = rnd(13, 22);
        var el = eligibleStories();
        if (el.length && Math.random() < .65) openStory(pick(el)); else say(tr("v" + (1 + Math.floor(Math.random() * 6))));
      }
    }

    // dolphin
    if (!S.dol && S.p > .15 && S.p < .9 && !docked && !S.alert && Math.random() < dt / 22) { S.dol = { x: 90 + Math.random() * 140, t: 0 }; say(tr("dol")); }
    if (S.dol) { S.dol.t += dt; if (S.dol.t > 1.5) S.dol = null; }

    Au.setLevels({ eng: docked ? .25 : .6, water: docked ? .3 : .5, rain: S.storm ? 1 : 0 });
  }

  // ---- interface ----
  function clockText(p) {
    var mins = Math.round(18 * 60 + 30 + p * 720) % 1440, hh = Math.floor(mins / 60), mm = mins % 60;
    return num((hh < 10 ? "0" : "") + hh) + ":" + num((mm < 10 ? "0" : "") + mm);
  }
  function zoneOf(p) { for (var i = 0; i < D.zones.length; i++) if (p < D.zones[i].to) return D.zones[i].id; return "z_kir"; }
  function ui() {
    var p = S.p || 0, nxt = D.stops[Math.min(S.ns || 1, D.stops.length - 1)];
    $("barf").style.width = (p * 100) + "%"; $("ship").style.left = (p * 100) + "%";
    setText("pl", tr(zoneOf(p)) + "  ·  " + clockText(p) + "  ·  " + tr("next") + ": " + nameOf(nxt));
    [["nh", "hun"], ["ne", "en"], ["nb", "bat"]].forEach(function (r) {
      var e = $(r[0]), v = S[r[1]] || 0; e.querySelector("b").style.width = v + "%"; e.classList.toggle("low", v < 20);
    });
    setText("money", "৳" + num(Math.round(S.money || 0)));
    setText("sleep", S.sl ? tr("wake") : tr("sleep"));
    setText("charge", S.chg ? tr("unch") : tr("charge"));
    $("sleep").disabled = !!(S.storm || S.dock);
    var a = S.alert;
    show("alertb", !!a);
    if (a) setText("alertb", tr("al_" + a.k) + (a.need > 1 ? "  " + num(a.cnt) + "/" + num(a.need) : "") + "  (" + num(Math.ceil(a.t)) + ")");
    var dk = S.dock; show("dockrow", !!dk && S.run);
    if (dk) {
      setText("stepb", dk.off ? tr("stepOn") + " (" + num(Math.ceil(dk.t)) + ")" : tr("stepOff") + " (" + num(Math.ceil(dk.t)) + ")");
      show("fishb", dk.off); show("dchaib", dk.off);
      $("stepb").classList.toggle("p", dk.t < 5);
    }
  }
  function nm(stop) { return nameOf(stop); }

  var viewS = null;
  function loop(ts) {
    var dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts; tt += dt;
    update(dt); Rn.draw(g, S, tt, nm); ui();
    requestAnimationFrame(loop);
  }

  // ---- language ----
  function applyLang() {
    document.documentElement.lang = L; document.title = tr("title");
    document.querySelectorAll("[data-i]").forEach(function (e) { e.textContent = tr(e.getAttribute("data-i")); });
    setText("lang", L === "en" ? "বাংলা" : "English");
    setText("snack", tr("snack")); setText("chai", tr("chai")); setText("horn", tr("horn"));
    setText("fishb", tr("fish")); setText("dchaib", tr("dchai"));
    setText("mute", sv.mute ? tr("sndOff") : tr("sndOn"));
    document.querySelectorAll("[data-c]").forEach(function (b) {
      var c = b.getAttribute("data-c"); b.querySelector("span").textContent = tr(c + "N") + " ৳" + num(D.classes[c].cost);
    });
    var a = 0; for (var id in sv.ach) if (sv.ach[id]) a++;
    $("stats").textContent = tr("stats").replace("{t}", num(sv.trips)).replace("{m}", num(sv.best)).replace("{n}", num(D.memories.length)).replace("{b}", num(a)).replace("{nb}", num(D.badges.length));
    if (S.choice) { setText("chq", tr(S.choice.id + "_q")); setText("cha", tr(S.choice.id + "_a")); setText("chb", tr(S.choice.id + "_b")); }
  }

  // ---- share card ----
  function shareCard() {
    var c = document.createElement("canvas"); c.width = 1080; c.height = 1350; var x = c.getContext("2d");
    var gr = x.createLinearGradient(0, 0, 0, 1350); gr.addColorStop(0, "#1b1f3f"); gr.addColorStop(.55, "#8a5a7a"); gr.addColorStop(1, "#ffd9a0");
    x.fillStyle = gr; x.fillRect(0, 0, 1080, 1350);
    x.fillStyle = "#143a4a"; x.fillRect(0, 900, 1080, 450);
    x.fillStyle = "#f3efe4"; x.fillRect(300, 760, 480, 120); x.fillRect(360, 690, 360, 70);
    x.fillStyle = "#b3342b"; x.fillRect(300, 850, 480, 24); x.fillRect(560, 610, 50, 80);
    x.fillStyle = "#fff"; x.textAlign = "center";
    var font = '"Hind Siliguri", system-ui, sans-serif';
    x.font = "700 78px " + font; x.fillText(tr("title"), 540, 190);
    x.font = "500 40px " + font; x.fillText(tr("shareT"), 540, 260);
    x.textAlign = "left"; x.font = "600 46px " + font;
    var rows = [tr("mems") + ": " + num(S.mem.length) + " / " + num(D.memories.length), tr("left") + ": ৳" + num(S.money), tr("stopsOff") + ": " + num(Object.keys(S.off).length)];
    rows.forEach(function (r, i) { x.fillText(r, 120, 1020 + i * 70); });
    x.font = "400 34px " + font; x.fillStyle = "rgba(255,255,255,.85)";
    S.mem.slice(0, 5).forEach(function (m, i) { x.fillText("• " + tr(m), 120, 420 + i * 60); });
    x.textAlign = "center"; x.font = "400 30px " + font; x.fillText(location.host || "", 540, 1300);
    c.toBlob(function (b) {
      if (!b) return;
      try {
        var f = new File([b], "my-launch-trip.png", { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: tr("title"), text: tr("shareT") }).catch(function () {}); return; }
      } catch (e) {}
      var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "my-launch-trip.png";
      document.body.appendChild(a); a.click(); a.remove();
    }, "image/png");
  }

  // ---- wiring ----
  function buy(cost, fn) { if (!S.run) return; if (S.money < cost) return say(tr("nomoney")); S.money -= cost; fn(); }
  $("snack").onclick = function () { buy(PRICE.snack, function () { S.hun = Math.min(100, S.hun + 30); }); };
  $("chai").onclick = function () { buy(PRICE.chai, function () { S.hun = Math.min(100, S.hun + 6); S.en = Math.min(100, S.en + 12); }); };
  $("fishb").onclick = function () { buy(PRICE.fish, function () { S.hun = Math.min(100, S.hun + 50); say(tr("fishT")); }); };
  $("dchaib").onclick = function () { buy(PRICE.dchai, function () { S.hun = Math.min(100, S.hun + 4); S.en = Math.min(100, S.en + 10); say(tr("dchaiT")); }); };
  $("sleep").onclick = function () { if (S.run && !S.storm && !S.dock) S.sl = !S.sl; };
  $("charge").onclick = function () { if (!S.run) return; if (!S.k.charge) return say(tr("nocharge")); S.chg = !S.chg; };
  $("horn").onclick = function () {
    if (!S.run || S.hornCool > 0) return; S.hornCool = 1; Au.horn();
    if (S.alert && S.alert.k === "horn") resolveAlert(true); else say(tr("hornOnly"));
  };
  $("alertb").onclick = function () {
    var a = S.alert; if (!a) return; a.cnt++;
    if (a.cnt >= a.need) resolveAlert(true);
  };
  $("stepb").onclick = function () {
    var dk = S.dock; if (!dk) return;
    dk.off = !dk.off;
    if (dk.off) { S.off[D.stops[dk.i].id] = true; mem("m_stop"); say(tr("stepOffT")); } else say(tr("stepOnT"));
  };
  $("cha").onclick = function () { choose("a"); };
  $("chb").onclick = function () { choose("b"); };
  cv.addEventListener("pointerdown", function (ev) {
    if (!S.dol) return;
    var r = cv.getBoundingClientRect(), mx = (ev.clientX - r.left) / r.width * 320, my = (ev.clientY - r.top) / r.height * 180;
    if (Math.abs(mx - S.dol.x) < 22 && Math.abs(my - 125) < 30) { S.dol = null; mem("m_dol"); }
  });
  $("lang").onclick = function () { L = L === "en" ? "bn" : "en"; sv.lang = L; persist(); cache = {}; applyLang(); };
  $("mute").onclick = function () { sv.mute = !sv.mute; Au.setMuted(sv.mute); persist(); cache = {}; applyLang(); };
  document.querySelectorAll("[data-c]").forEach(function (b) { b.onclick = function () { begin(b.getAttribute("data-c")); }; });
  $("tipb").onclick = function () {
    if (D.tip && D.tip.url) { window.open(D.tip.url, "_blank", "noopener"); } else show("tipn", true);
  };
  $("share").onclick = shareCard;
  $("again").onclick = function () { S = { run: false, p: 0, ents: [], mem: [], money: 0, hun: 0, en: 0, bat: 0, ns: 1, crowd: .5 }; cache = {}; show("end", false); show("start", true); applyLang(); say(""); };

  // stop ticks on the progress bar
  D.stops.forEach(function (s) { var t = document.createElement("u"); t.style.left = (s.p * 100) + "%"; $("bar").appendChild(t); });
  Au.setMuted(sv.mute);
  applyLang(); requestAnimationFrame(loop);
})();
