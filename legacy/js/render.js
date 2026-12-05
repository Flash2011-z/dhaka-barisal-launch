/* Pixel scene drawing. Everything is drawn from rectangles on a 320x180 canvas. */
window.Render = (function () {
  var W = 320, H = 180, WORLD = 2400;
  var SK = [[0, "#3b3a6b", "#f08a4b"], [.12, "#1b1f3f", "#6b3f6b"], [.3, "#0a0d24", "#141a40"], [.7, "#0a0d24", "#141a40"], [.88, "#2a2f5e", "#8a5a7a"], [1, "#5aa0c8", "#ffd9a0"]];
  var CC = ["#d94f4f", "#4f8fd9", "#e0c050", "#6fbf73", "#c47bd1", "#e8e2d0"];
  var g;

  function R(a, b, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(a), Math.round(b), w, h); }
  function Hh(n) { n = Math.imul(n ^ 61, 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return (n ^ (n >>> 16)) >>> 0; }
  function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lp(a, b, t) { return a + (b - a) * t; }
  function md(a, n) { return ((a % n) + n) % n; }
  function hx(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function rgb(a) { return "rgb(" + a.map(Math.round).join(",") + ")"; }
  function tint(h, d) { var a = hx(h), k = 1 - .78 * d; return rgb([a[0] * k, a[1] * k, a[2] * k + 18 * d]); }
  function disc(cx, cy, r, c) { for (var dy = -r; dy <= r; dy++) { var w = Math.floor(Math.sqrt(r * r - dy * dy)); R(cx - w, cy + dy, 2 * w + 1, 1, c); } }
  function skyAt(p) {
    var i = 0; while (i < SK.length - 2 && p > SK[i + 1][0]) i++;
    var a = SK[i], b = SK[i + 1], t = cl((p - a[0]) / (b[0] - a[0]), 0, 1);
    function m(x, y) { var A = hx(x), B = hx(y); return A.map(function (v, j) { return lp(v, B[j], t); }); }
    return [m(a[1], b[1]), m(a[2], b[2])];
  }
  function dark(p) { return p < .3 ? .25 + .75 * p / .3 : p < .7 ? 1 : 1 - (p - .7) / .3; }

  // A floating ghat with a building, trees and a crowd. cx = screen centre.
  function ghat(cx, big, d, lit, t, busy, seed, label) {
    var bw = big ? 190 : 110;
    for (var i = 0; i < (big ? 26 : 16); i++) R(cx - bw / 2 - 20 + i * ((bw + 40) / (big ? 26 : 16)), 68 + Hh(i + seed) % 8, 8, 24, tint("#3f7a3a", d));
    R(cx - bw / 2, big ? 80 : 90, bw, big ? 40 : 30, tint(big ? "#9a8460" : "#b8a47a", d));
    R(cx - bw / 2 - 4, big ? 76 : 86, bw + 8, 4, tint(big ? "#5b4a36" : "#7a3a2c", d));
    var n = Math.floor(bw / 13);
    for (i = 0; i < n; i++) R(cx - bw / 2 + 6 + i * 13, (big ? 88 : 96), 6, 10, lit ? "#ffd36b" : tint("#3d4a55", d));
    R(cx - 25, big ? 82 : 92, 50, 6, tint("#2f6f4f", d));
    if (label) { g.fillStyle = "#fff"; g.font = "bold 6px sans-serif"; g.textAlign = "center"; g.fillText(label, cx, big ? 87 : 97); g.textAlign = "left"; }
    var pw = big ? 340 : 230;
    R(cx - pw / 2, 118, pw, 14, tint("#6b5640", d));
    R(cx - pw / 2, 114, pw, 1, tint("#3b2f22", d));
    var cnt = Math.floor(pw / 7 * (busy ? 1 : .45));
    for (i = 0; i < cnt; i++) {
      var hd = 3 + Hh(i + seed) % 3, bob = busy ? Math.round(Math.sin(t * 5 + i) * .8) : 0;
      R(cx - pw / 2 + 5 + i * 7, 112 - hd + bob, 2, hd + 2, tint(CC[Hh(i + 3 + seed) % 6], d * .7));
    }
  }

  function barge(e, d, lit, t) {
    var w = e.w, sc = e.lane === "far" ? .6 : 1, y = e.y;
    var hw = w * sc, hh = 8 * sc;
    R(e.x, y, hw, hh, tint("#4b2f26", d)); // hull, low in the water
    R(e.x, y, hw, 2 * sc, tint("#8a4a36", d));
    // sand pile
    for (var i = 0; i < 6; i++) { var px = e.x + hw * .1 + i * (hw * .13), ph = (4 + Math.sin(i * 1.3) * 2) * sc * (1 - Math.abs(i - 2.5) / 6); R(px, y - ph, hw * .13, ph + 1, tint("#d1b878", d)); }
    R(e.x + hw * .85, y - 8 * sc, hw * .14, 8 * sc, tint("#cfc9b8", d)); // little cabin at the back
    if (lit) R(e.x + hw * .88, y - 6 * sc, 3 * sc, 3 * sc, "#ffd36b");
    for (var j = 0; j < 4; j++) R(e.x - 4 - j * 5, y + hh + (j % 2), 4 * sc, 1, "rgba(255,255,255,.35)"); // wash
  }
  function sampan(e, d, lit) {
    var y = e.y;
    R(e.x, y, 20, 3, tint("#4a3a2a", d)); R(e.x + 5, y - 4, 10, 4, tint("#6b5a3a", d));
    if (lit) R(e.x + 17, y - 3, 2, 2, "#ffd36b");
  }

  function draw(ctx, S, t, nm) {
    g = ctx;
    var p = S.p || 0, d = dark(p), sk = skyAt(p), off = p * WORLD, i, y, lit = d > .4;
    for (y = 0; y < 92; y += 2) R(0, y, W, 2, rgb(sk[0].map(function (v, j) { return lp(v, sk[1][j], y / 92); })));
    var sa = cl((d - .5) * 2, 0, 1);
    if (sa > 0) {
      for (i = 0; i < 45; i++) if ((i + Math.floor(t * 2)) % 7) R(Hh(i) % W, Hh(i + 500) % 80, 1, 1, "rgba(255,255,255," + (sa * .9) + ")");
      disc(250, 22, 6, "#f2ecd0"); disc(253, 20, 5, rgb(sk[0]));
    }
    if (p > .8) disc(70, 96 - cl((p - .8) / .2, 0, 1) * 18, 9, "#ffe2a0");
    for (y = 92; y < H; y += 2) {
      var q = (y - 92) / 88;
      R(0, y, W, 2, rgb(sk[1].map(function (v, j) { return lp(v * .6, [20, 48, 52][j] * (1 - .6 * d), q); })));
    }
    for (i = 0; i < 46; i++) { var ry = 96 + Hh(i) % 80; R(md((Hh(i + 99) % 360) - off * (.4 + ry / 200), 360) - 20, ry, 6 + Hh(i + 7) % 8, 1, "rgba(255,255,255," + (.13 * (1 - d * .6)) + ")"); }
    if (d > .5) for (y = 96; y < 150; y += 4) R(250 + Hh(y) % 5 - 2, y, 3, 1, "rgba(255,240,200,.3)");
    for (var sx = 0; sx < W; sx += 4) {
      var n = Hh(Math.floor((sx + off * .15) / 4)), h = 3 + n % 7;
      R(sx, 92 - h, 4, h, tint("#2f4a2c", d));
      if (n % 13 === 0 && d > .5) R(sx + 1, 90, 2, 1, "#ffd36b");
    }
    // far lane traffic
    (S.ents || []).forEach(function (e) { if (e.lane === "far") { if (e.kind === "bulk") barge(e, d, lit, t); else sampan(e, d, lit); } });
    // ghats
    var stops = window.DATA.stops;
    for (i = 0; i < stops.length; i++) {
      var cx = stops[i].p * WORLD - off + 160;
      if (cx > -230 && cx < W + 230) ghat(cx, stops[i].big, d, lit, t, S.dock && S.dock.i === i, i * 31, nm ? nm(stops[i]) : "");
    }
    if (S.dol) { var dl = S.dol, u = dl.t / 1.5, dy = 134 - Math.sin(u * Math.PI) * 24, df = u < .5 ? -1 : 1;
      R(dl.x - 5, dy, 10, 4, "#8ea3ad"); R(dl.x - 1, dy - 2, 3, 2, "#8ea3ad"); R(dl.x - 8, dy + df, 3, 2, "#8ea3ad"); R(dl.x + 5, dy + 1, 3, 2, "#8ea3ad"); }
    // launch
    var rock = S.storm ? Math.sin(t * 9) * .05 : Math.sin(t * 1.3) * .012 + (S.kick || 0) * Math.sin(t * 7) * .06;
    g.save(); g.translate(160, 126); g.rotate(rock);
    R(-48, -8, 96, 10, "#e8e2d0"); R(-48, -3, 96, 3, "#b3342b"); R(48, -6, 4, 6, "#e8e2d0");
    R(-42, -18, 84, 10, "#f3efe4");
    for (i = 0; i < 10; i++) R(-38 + i * 8, -16, 5, 5, lit ? "#ffd36b" : "#7fa7bd");
    R(-34, -27, 68, 9, "#f3efe4");
    for (i = 0; i < 8; i++) R(-31 + i * 8, -25, 5, 5, lit ? "#ffd36b" : "#7fa7bd");
    R(-36, -29, 72, 2, "#8a8f94");
    R(8, -42, 8, 13, "#b3342b"); R(8, -38, 8, 2, "#e8e2d0");
    R(-46, -40, 1, 18, "#ddd"); R(-45, -40, 9, 5, "#006a4e"); R(-42, -39, 3, 3, "#f42a41");
    var pc = ["#d94f4f", "#4f8fd9", "#e0c050", "#6fbf73"], pn = 6 + Math.round((S.crowd || .5) * 10);
    for (i = 0; i < pn; i++) R(-30 + i * (60 / pn), -33 + Math.sin(t * 2 + i) * .6, 2, 4, pc[i % 4]);
    if (!S.dock) for (i = 0; i < 5; i++) { var ph = (t * .8 + i * .2) % 1; R(12 - ph * 30, -44 - ph * 14, 3 + ph * 3, 3 + ph * 3, "rgba(180,180,190," + (.5 * (1 - ph)) + ")"); }
    g.restore();
    if (!S.dock) for (i = 0; i < 6; i++) R(112 - i * 9 - (t * 20 % 9), 132 + i % 2, 6, 1, "rgba(255,255,255,.4)");
    // near lane traffic
    (S.ents || []).forEach(function (e) { if (e.lane !== "far") { if (e.kind === "bulk") barge(e, d, lit, t); else sampan(e, d, lit); } });
    // weather
    if (S.fogA > .01) { g.fillStyle = "rgba(205,215,220," + (S.fogA * .5) + ")"; g.fillRect(0, 0, W, H); }
    if (S.storm) {
      g.fillStyle = "rgba(10,15,30,.3)"; g.fillRect(0, 0, W, H);
      for (i = 0; i < 70; i++) R(Math.random() * W, Math.random() * H, 1, 4, "rgba(190,210,230,.5)");
    }
    if (S.flash > 0) { g.fillStyle = "rgba(255,255,255," + S.flash + ")"; g.fillRect(0, 0, W, H); }
    if (S.sl) { g.fillStyle = "rgba(0,0,15,.4)"; g.fillRect(0, 0, W, H); g.fillStyle = "#fff"; g.font = "10px sans-serif"; g.fillText("Z z z", 150 + Math.sin(t * 2) * 4, 60 - (t * 10 % 20)); }
  }
  return { draw: draw, WORLD: WORLD, W: W, H: H, skyAt: skyAt, dark: dark };
})();
