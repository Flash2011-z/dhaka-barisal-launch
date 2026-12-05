// usage: node shot.mjs <outPrefix> <width> <height> <steps.json>
// steps: [{eval: "js"}, {wait: ms}, {shot: "name"}, {click: "#id"}]
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const [, , out, w, h, stepsFile] = process.argv;
const steps = JSON.parse(fs.readFileSync(stepsFile, 'utf8'));
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
});
const page = await browser.newPage();
await page.setViewport({ width: +w, height: +h, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => logs.push(m.type() + ': ' + m.text()));
page.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message));
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle0', timeout: 60000 });
await new Promise((r) => setTimeout(r, 4000));
for (const s of steps) {
  try {
    if (s.wait) await new Promise((r) => setTimeout(r, s.wait));
    if (s.eval) { const v = await page.evaluate(s.eval); if (v !== undefined) logs.push('eval: ' + JSON.stringify(v)); }
    if (s.click) await page.click(s.click);
    if (s.shot) await page.screenshot({ path: `${out}-${s.shot}.png` });
  } catch (e) { logs.push('STEP ERROR ' + JSON.stringify(s) + ': ' + e.message); }
}
console.log(logs.slice(-40).join('\n'));
await browser.close();
