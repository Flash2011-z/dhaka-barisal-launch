# Dhaka to Barisal Launch

A pixel-art launch journey for phones and browsers. No build step and no install: open `index.html`, or serve the folder.

## Run it

- Quick: double-click `index.html`.
- Better (matches how it will be hosted): in VS Code's terminal run `npx serve .` and open the address it prints.

## Where things live

| File | What it holds |
|---|---|
| `js/data.js` | Route and stops, ticket classes and prices, memories, badges, passenger story effects, **your tip link** |
| `js/text.js` | All English and Bangla text, including the stories |
| `js/render.js` | Drawing: river, sky, ghats, launch, sand bulkheads, weather |
| `js/audio.js` | Procedural sound: engine, water, rain, horn, thunder |
| `js/game.js` | Rules: needs, landings, events, alerts, badges, saving, share card |
| `style.css` | Page layout and colours |

## What is in this version

- Five stops from Sadarghat to Barisal. At each landing the launch docks for 16 seconds. You can step onto the ghat to buy hilsa fry and cheap chai, but if you are not back aboard when time runs out, the launch leaves without you.
- Sand-carrying bulkheads in three river lanes, plus small boats. One heads straight for the launch and you must sound the horn in time.
- Eight passenger stories with choices, plus fog, a nor’wester storm, a thief while you sleep on deck or seat, and dolphins.
- Ten memories and eight badges. Progress, language and sound choice are saved in the browser.
- A trip card you can save or share as an image.
- English and Bangla, switchable in game.

## Things to do before you share it

1. **Check the route.** The stops in `js/data.js` (Munshiganj, Chandpur, Hizla) are a best guess. Ask someone who travelled recently, then edit `stops` and the matching `s_` and `arr_` text.
2. **Set your tip link.** Put it in `DATA.tip.url` in `js/data.js`. Until then the button shows a placeholder.
3. **Replace the sample prices** in `classes`, and the food prices in `PRICE` at the top of `js/game.js`.
4. **Add real sounds.** The built-in sounds are synthetic. Recordings of a real launch horn, engine and ghat noise will make a big difference.
5. **Get proper pixel art.** Everything is drawn from rectangles in code. A pixel artist can replace `js/render.js` drawing with sprites.

## Host it for free

Upload the folder to Netlify Drop, GitHub Pages or itch.io (zip it, choose “HTML”).
