import { RIVERS } from '/home/user/dhaka-barisal-launch/src/data/rivers.js';
import { chromium } from 'playwright';
const legs = Object.entries(RIVERS);
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${legs.length*420}" height="1700" style="background:#6a8a4a">`;
legs.forEach(([id, r], li) => {
  const sc = 0.1, ox = li*420 + 210;
  const L = [], Rr = [];
  r.x.forEach((x, i) => { const s = r.start + i*r.step; const y = 50 + (s - r.start)*sc; L.push(`${ox + (x - r.w[i]/2)*sc},${y}`); Rr.push(`${ox + (x + r.w[i]/2)*sc},${y}`); });
  svg += `<polygon points="${L.join(' ')} ${Rr.reverse().join(' ')}" fill="#4a6a8a"/>`;
  svg += `<text x="${ox-60}" y="30" font-size="20" fill="#fff">${id}</text>`;
});
svg += '</svg>';
const b = await chromium.launch(); const p = await b.newPage(); await p.setContent(svg); await p.screenshot({ path: '/tmp/rivers.png', fullPage: true }); await b.close();
