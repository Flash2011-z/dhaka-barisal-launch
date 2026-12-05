# Launch Captain (লঞ্চের ক্যাপ্টেন)

A 3D river-launch game for phones and browsers. You captain a multi-deck launch from Sadarghat to Chandpur: set your fare, decide how many passengers to take, race the rival launch, steer around bulkheads and sandbars, and dock without sinking.

See [PLAN.md](PLAN.md) for the full plan and milestones.

## Run it

You need [Node.js](https://nodejs.org) installed. In VS Code's terminal, inside this folder:

```
npm install      (first time only)
npm run dev
```

It prints two addresses:

- `Local: http://localhost:5173/`: open this on your computer.
- `Network: http://192.168.x.x:5173/`: open this on **your phone** (it must be on the same Wi-Fi) to test with touch.

To stop it, press `Ctrl + C` in the terminal.

## How to play

- **At the ghat:** the fare slider sets your ticket price. A cheaper fare wins more passengers than the rival. The second slider sets how many you let on board. Past the licensed number, the launch sits lower and becomes unstable. Then tap **Raise the gangway and depart**. The launch is parked nose-first, so you back her out yourself: press ▼ (astern), reverse until she is clear of the launches beside her, swing the bow downstream, then ▲ ahead. Watch for boats passing behind you. Waiting longer brings more passengers but makes you late.
- **On the river:** turn the ship's wheel (bottom left) by dragging round it; a little less than half a turn is hard over. Let go and it springs back to straight. (Settings also offers drag-to-steer or ◀ ▶ buttons.) ▲ ▼ change the throttle. **Horn** makes boats ahead move aside, and you must use it when a bulkhead comes down your lane.
- **The roll gauge** (top left) is the key danger. Hard turns, waves and the rival's wash roll the launch. A heavy launch rolls further. In the red zone she capsizes.
- **Docking:** slow down and bring the launch into the yellow rectangle beside the Chandpur pontoon, pointing the same way as the pontoon.
- **Camera:** drag anywhere on the screen to look all round the launch (360°), pinch to zoom, double-tap to put the camera back. The 👁 button (or C) switches between five views: Chase, High, Bridge (from the wheelhouse), Left wing and Right wing (standing on the bridge wings, as the driver does when docking).
- **Current and wind:** the river carries the launch downstream (gently on the Buriganga, strongly on the Meghna; calm in the shelter of Chandpur ghat), and the wind pushes her high sides sideways, most when she is slow. The small arrow under the speed shows where the wind is blowing, relative to the bow (up = ahead).
- **Engine bells:** each throttle change rings the order down to the engine room (stop or slow 1, half 2, full 3, astern 4), and the engine room rings back.
- **Tying up:** at Chandpur the crew throw ropes from the bow and stern to the pontoon and haul her in.
- **Smoothness:** on a slow phone the game lowers its resolution by itself, and if that is not enough it turns off shadows and then the glow. Settings → **Show FPS** puts a frame counter at the bottom of the screen.
- **Weather (Settings):** *Real seasons* picks a new day of the year for every run. Rain comes on most trips (about three in four, more in the monsoon), often soon after casting off, and a squall on about one in four; the season decides its kind: dry haze and dense river fog after midnight in winter; the kalbaishakhi squall (black wall of cloud from the north-west, a hush, the gust front, a downpour, sometimes hail, then a rainbow if the sun is out) before the monsoon; showers, drizzle, monsoon squalls and the odd depression in the Bay in the monsoon; clearing skies and evening mist in autumn. The ghat shows the date and the morning forecast (right most of the time). *Clear*, *Monsoon rain*, *Kalbaishakhi* and *Winter fog* fix the weather. When a squall comes, slow down and keep the bow into the waves: at full speed she rolls hard and the passengers suffer.
- **Fishing boats:** on the Meghna the ilish boats lay their drift nets across the river: a line of white and orange floats with a flag (and at night a lantern) on a bamboo at the far end. Go round the end; run over a net and the fishermen want paying for it. A fast pass close to a small boat rocks it with your wash. In the October ilish ban and in the March–April sanctuaries hardly a net is out.
- **Sun and azan:** the sun follows its real path for the run's date, and the azan comes at that day's real prayer times for the river (Islamic Foundation method). Each call is taken up by several mosques one after another, each heard from its place on the bank: louder as you pass, fading behind.
- Keyboard: ← → (or A D) turn the wheel (it returns to straight when you let go), ↑ ↓ throttle, Space horn, Enter depart, C camera, P pause.

## The route

Sadarghat → Postogola Bridge → Fatullah → Pagla → Dhaleshwari → Muktarpur Bridge (Munshiganj) → Meghna → Gazaria → Shatnol → Eklaspur → Chandpur.

On the way you pass Ahsan Manzil, Lalkuthi, the Keraniganj dockyards, Idrakpur Fort, Boro Station Molehead and Ilish Chattar. Babubazar Bridge is behind you at the start. The river is shortened for the game (7.2 km, about 9 to 10 minutes at full speed), so distances are not to scale. Places, bridges and landmarks are listed in `src/data/routes.js`.

**Dhaka → Barisal (via Chandpur)** (open from the start; pick it in the route menu): the overnight voyage. Sadarghat at night, past Chandpur around midnight, then down the wide lower Meghna past Haimchar, Hizla and Mehendiganj, through the Kalabadar, and up the Kirtankhola past Charkaua to the Barisal river port on the right bank, arriving around first light. The Fajr azan comes before dawn.

**Dhaka → Bhola (Ilisha)** (open from the start): the morning launch, as Karnafuli-14 runs it. Leave Sadarghat at 09:00, follow the Chandpur route down the Buriganga, Dhaleshwari and Meghna, and sail past Chandpur ghat around noon (the Dhuhr azan comes from the bank). Below Harina ferry ghat the Barisal launches bear off west; you keep straight down the open lower Meghna past Haimchar, the chars of Nilkamal and Char Bhairabi, with Hizla far to the west and the Lakshmipur shore to the east, to Ilisha launch ghat on the Bhola shore in the late afternoon. The river shape is the mapped launch track (119 km, OpenStreetMap data via Overture Maps), squeezed into 11.8 km. The launches are real Dhaka–Bhola ones (Tasrif-1 and -2, Karnafuli-14 and -11, Doel Pakhi-1, Farhan-4, Asa Jaoa-4, Al Walid-9); their colours and sizes are guesses until there are photos.

## Graphics settings

The menu has three graphics levels:

- **Low:** no shadows or effects. Use it on older phones.
- **Medium:** shadows and glowing lights. Phones start here.
- **High:** adds reflections in the water. Computers start here.

If the game stutters, go one level down. Low and Medium also see less far into the distance, which saves work on phones.

## Where things live

| Folder / file | What it holds |
|---|---|
| `src/data/launches.js` | The launches: names, colours, size, capacity, speed, turning, stability. M Khan-7 and Adventure-9 are copied from photos (`style`: openings, stripes, lattice, curtains, lettering, pillars, signs, logo). The player's and the rival's launch are built in full 3D (`buildDecks3D` in `src/ships/launchBuilder.js`: walls with real openings, walkways, railings, cabins, balconies, passengers); launches moored at the ghats use the lighter painted version |
| `src/data/routes.js` | The routes and their legs (Sadarghat → Chandpur, Chandpur → Barisal, Chandpur → Ilisha; the long voyages join them): length, river shape, ghats at each end, sandbars, traffic, fares, timetable |
| `src/data/text.js` | Every word in English and Bangla |
| `src/ships/launchBuilder.js` | Builds a 3D launch from code (hull, decks, cabins, lights, flag) |
| `src/ships/physics.js` | How the launch moves and rolls; overloading weakens stability here |
| `src/ships/undock.js` | Backs the rival launch out of its nose-first berth at departure |
| `src/ships/smallcraft.js` | Country boats, engine boats, sand bulkheads, ilish fishing boats, cast-net dingis and bamboo lift nets (smooth lofted hulls, painted bands) |
| `src/ships/fishing.js` | The fishermen, new every trip: ilish boats with drift nets laid across the Meghna (thickest round Chandpur and down the lower Meghna to Bhola), cast-net dingis near the banks, lift nets at the water's edge, hurricane lanterns and their reflections at night, and the ilish season (the October ban, the March–April sanctuaries) |
| `src/world/smoke.js` | Exhaust smoke from the launches, and brick-kiln chimney smoke on the banks |
| `src/world/climate.js` | The run's date, the real sun and prayer times, and the seasonal weather plan (squalls, showers, drizzle, fog, depressions) |
| `src/world/weather.js` | What the weather looks like: rain, splashes on the river, lightning bolts, the storm wall and fog over the sky, the rainbow (smog, mist and the sky's colours are in `sky.js`) |
| `src/world/azan.js` | The calls to prayer, each placed at a mosque on the bank |
| `src/world/ropes.js` | The mooring ropes thrown to the pontoon at Chandpur |
| `src/world/hullFoam.js` | White water along both sides of the hull, the bow cushion, the stern wash, and bow spray |
| `src/core/input.js` | The ship's wheel, steering, throttle keys, and the camera drag and pinch |
| `src/world/vehicles.js` | Buses, painted trucks, CNG auto-rickshaws and cars on the bridges |
| `src/ships/traffic.js` | Bulkheads, country boats, trawlers, and the rival launch's driver |
| `src/world/` | River, banks and towns, water, sky and day-to-night, ghats, bridges (`bridge.js`), landmarks and village landings (`landmarks.js`), code-drawn textures (`textures.js`) |
| `src/game/game.js` | The rules: boarding, the voyage, collisions, docking, scoring, sinking |
| `src/ui/hud.js` | On-screen gauges, menus and result screens |
| `src/core/audio.js` | Sound. Real recordings in `public/audio/` (mp3, m4a or wav) replace the synthetic ones; the file names are listed at the top of the file |
| `public/audio/` | The recordings in use: thunder, rain and the azan (the horn is the game's own), from Wikimedia Commons (sources and licences in `CREDITS.md`) |
| `tools/` | Developer tools: screenshots (`shot.mjs`), preparing recordings (`audioprep.mjs`), measuring what is drawn (`perfprobe.js`) |
| `legacy/` | The earlier 2D passenger game, kept for the Living Launch mode later |
| `tools/shot.mjs` | A developer tool that takes screenshots of the game for checking |

## Build for hosting

```
npm run build
```

This makes a `dist/` folder that you can upload to Netlify Drop, GitHub Pages or itch.io (zip the contents of `dist`).
