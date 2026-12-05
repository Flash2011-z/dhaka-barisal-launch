# Launch Captain: the next-level plan

The next version of *Dhaka to Barisal Launch*. You are the captain of a big multi-deck river launch. You load passengers at the ghat, race a rival down the Buriganga and Meghna, survive fog and kalbaishakhi storms, and dock on time without sinking.

- **Phase 1 (this plan):** Captain mode.
- **Phase 2 (later):** Living Launch: walk around inside the launch as a passenger. The current game's stories, memories and needs move into this mode.

---

## 1. Decisions so far

| Topic | Decision |
|---|---|
| Core game | Captain mode: you steer and make quick management calls |
| Audience | Bangladeshi players and the diaspora (nostalgia, recognition) |
| Run length | 3 to 5 minutes. One route leg per run |
| Platforms | Mobile browser first, then itch.io and the Play Store |
| Look | Real 3D, not pixel art. Big multi-deck launches in the style of M Khan and Sundarban, built in code |
| Launch names | Real names allowed. All names live in one data file so they are easy to swap |
| Loading | Fare and passenger-count slider with a live risk meter. The launch visibly sits lower |
| Failure | The launch can sink. Shown seriously and respectfully, with a real safety message |
| Rivals | Price war at the ghat, then a race on the river |
| Score | Profit + on-time arrival + passenger safety and comfort. Online leaderboard |
| Money | Counts toward your score and pays to unlock routes. No upgrade shop |
| Routes | Dhaka → Chandpur (starter), Dhaka → Barisal (unlockable) |
| Controls | Player chooses drag steering or left/right buttons |
| Audio | Real recordings, Bangla voice lines, bhatiyali-style music, with procedural sound as fallback |
| Money-making | Free, with a tip button |
| Old game | Rebuild from scratch. Reuse text, stories and route data |
| Backend | Supabase free tier for the leaderboard |
| Who builds | Claude builds everything. You test, give feedback, and supply recordings and route facts |

---

## 2. Tech stack

- **Three.js** for 3D, **Vite** for the dev server and builds. Plain JavaScript (ES modules), no TypeScript.
- **No physics engine.** A small custom boat model (heading, speed, drift, roll) is easier to tune and runs fast on phones.
- **Supabase** for the leaderboard: one table plus one edge function that checks scores.
- **PWA** (installable, plays offline except the leaderboard).
- **Capacitor** to wrap the web build as an Android app for the Play Store. **itch.io** gets a zipped HTML build.
- **Performance target:** 60 fps on a mid-range Android phone and 30 fps or better on a cheap one. Low polygon counts, merged and instanced meshes, one cheap shadow, a simple water shader, and a quality setting (Low/High).

### Project layout

```
src/
  main.js              start-up, scene switching
  core/                loop, input (drag / buttons / tilt), save, i18n, audio manager
  data/                routes.js, launches.js, fares.js, events.js, text/en.js, text/bn.js
  world/               river (spline, banks, chars), water, sky & day-night, ghats, villages, traffic
  ships/               launchBuilder.js (procedural launch), boatPhysics.js, ai/rival.js, ai/traffic.js
  game/                phases: ghat.js, voyage.js, docking.js, results.js; scoring.js; risk.js
  ui/                  HUD, menus, route map, leaderboard, settings
  net/                 leaderboard.js (Supabase)
public/
  audio/               recordings (optional; procedural fallback if missing)
  icons/, manifest.webmanifest
```

---

## 3. The run (3 to 5 min, one leg)

### Phase A: At the ghat (about 45 s)
- A 3D Sadarghat pontoon with launches moored side by side, crowds, khalashis shouting, and the rival launch next to yours.
- **Set your fare.** Cheaper than the rival means more passengers choose you. A price war: the rival AI reacts.
- **Passenger slider.** The bar fills from green through amber to red as you pass the legal capacity. The launch's waterline sinks in 3D as you board more.
- **Cargo choice (optional):** rice sacks, cement, goats. Extra money, extra weight.
- **Radio weather report:** e.g. "Signal 2 on the Meghna tonight". You decide how much risk to take.
- **Departure clock.** Leave late and you hurt your on-time score, but more passengers keep arriving. That is the temptation.
- *Possible:* a coast-guard or BIWTA inspector event that randomly checks your load.

### Phase B: On the river (2 to 3 min)
**Controls**
- Steer: drag the thumb, or left/right buttons (set in Settings). Optional tilt.
- Throttle: three settings (slow, cruise, full). Full speed uses more fuel and makes the boat less stable in waves.
- Horn button, and a searchlight button at night or in fog.

**Hazards**
- **Bulkheads (sand barges):** low, dark and hard to see at night. Sound the horn and give way.
- **Country boats, trawlers, ferries:** small and they wander. Your wash rocks them, which costs comfort points.
- **Chars (sandbars):** light brown shallow water. Running aground costs minutes, and a hard grounding damages the hull.
- **Current:** pushes you sideways near river bends and where the rivers meet at Chandpur.
- **Fog:** you can see much less. Use the searchlight and the horn, and slow down.
- **Kalbaishakhi storm:** wind gusts push you, waves roll the boat. Point the bow into the waves. Overloaded boats roll more.
- **Rival launch:** races you to the next ghat. Overtaking in narrow water is dangerous, and its wash rolls you too. Whoever docks first takes the waiting passengers at that ghat, which matters on multi-leg routes.

**Stability (the heart of the game)**
- A roll gauge on the HUD. Roll comes from turns, waves, wind and wash. How much the boat rolls, and how slowly it recovers, depends on **load**.
- Past the amber line, passengers panic and comfort drops. Past the red line for too long, **the launch capsizes**.
- So a heavy load pays more, but every turn and every wave becomes dangerous. This is the main dilemma.

**Small moments (reusing the current game's stories)**
- Crew messages over the radio or intercom, each with a quick yes/no choice. For example: a passenger is sick, so do you stop at a small ghat? A hawker asks to board mid-river. The engine overheats, so do you slow down? Each choice pays off or costs you in money, time or comfort.

### Phase C: Docking (about 20 s)
- Line up with the pontoon and come in slowly. Too fast means a hard hit, which damages the hull and passenger comfort.
- A good docking gets a bonus, and the crowd cheers.

### Phase D: Results
- **Profit:** fares plus cargo, minus fuel, fines and damage.
- **On time:** bonus or penalty against the schedule.
- **Safety and comfort:** max roll, near misses, overloading, groundings.
- **Total score** goes to the leaderboard, with a share card image (a new version of the current one).
- Money is banked toward unlocking routes.

### Sinking (serious, respectful)
- When roll passes the limit: the alarm, the tilt, then the camera slowly pulls away and the sound fades to quiet water. No bodies, nothing graphic.
- An end screen in Bangla and English with a short, real message, e.g. "Overloading has cost many lives on Bangladesh's rivers. Real captains face this choice every day." Then a link or line about life jackets and launch safety.
- The run counts as a failure: no score, and you lose that run's money.

---

## 4. Routes and progression

| Route | Legs (one run each) | Unlock | Character |
|---|---|---|---|
| Dhaka → Chandpur | Sadarghat → Munshiganj, Munshiganj → Chandpur | Free (includes the tutorial) | Daytime, busy Buriganga, the Meghna joins |
| Dhaka → Barisal | Sadarghat → Chandpur, Chandpur → Hizla, Hizla → Barisal | Pay ৳ from banked money | Overnight, fog, storms, bulkheads in the dark, Kirtonkhola at dawn |

- You can play any unlocked leg on its own. **Full voyage** chains a route's legs, so the passengers you won from the rival and the time you lost carry over.
- Leaderboards: one per leg, plus one per full voyage.
- **Easy to add later:** Bhola, Patuakhali, Hatiya. Routes are data only (a river spline, ghats, hazards and a time of day).
- ⚠️ **To check with you or a real traveller:** the actual stops, legal capacities, real fare ranges and typical durations.

---

## 5. Visual plan (3D)

### The launches (built in code)
- One `buildLaunch(spec)` function makes any launch from parameters: length, 3 or 4 decks, hull color, stripe colors, rows of cabin windows, name board in Bangla and English, funnel, wheelhouse, railings, lifeboats, deck lights and a searchlight.
- Real names (e.g. M Khan 7, Sundarban 16) and their color schemes go in `data/launches.js`. The player picks their own launch from a list.
- At night: rows of warm window lights, colored deck lighting, and reflections on the water.
- The waterline moves up and down with load, and the boat rolls with the physics.

### The river world
- The river follows a spline per leg, with banks made from it: mud, grass, coconut and palm trees, villages, brick-kiln chimneys, mosques, small ghats, and chars.
- **Sadarghat:** a dense row of moored launches, the terminal building, crowds (instanced little people), and small boats ferrying people.
- Water: a cheap shader with waves, reflection tint and wake trails behind boats.
- **Sky and time:** dusk → night → dawn for Barisal, daytime for Chandpur. A moon, stars, fog volume, rain, and lightning flashes.
- **Camera:** chase camera behind and above. It sways with the roll, and pulls back in storms and when docking.

---

## 6. Audio plan

Everything works with procedural sound first. Recordings replace it as they arrive, file by file.

**Recordings needed (from you):**
- Launch horn (long and short), engine at idle and cruise, water against the hull, the Sadarghat crowd, rain, thunder.

**Bangla voice lines** (record friends or family):
- Khalashi: "Chandpur! Chandpur!", "Barishal! Barishal! Uthen uthen!", "Jaiga nai, jaiga nai!"
- Hawkers: "Cha, gorom cha!", "Badam, badam!"
- Radio / sareng: weather warnings, "Shamne bulkhead!", "Dhire, dhire!"

**Music:** a bhatiyali-style folk tune, calm on the river and tense in storms. Commission one or use clearly licensed music. The source and license of every file gets written down.

---

## 7. Interface

- Bangla and English everywhere (Bangla digits, as now).
- **HUD:** speed and throttle, roll gauge, fuel, clock against schedule, a route strip showing you and the rival, passenger count and comfort.
- **Menus:** route map (unlocks), choose your launch, settings (controls, quality, sound, language), leaderboard, how to play.
- **Tutorial:** the first leg (Sadarghat → Munshiganj) teaches one thing at a time.

---

## 8. Online leaderboard (Supabase)

- Table `scores` with: route, leg, name, score, profit, time, safety, launch, date, version.
- No accounts. The player types a nickname, and the device keeps a random ID.
- An edge function rejects impossible scores (simple range checks plus a run summary). It cannot stop determined cheaters, but it is fine for a hobby game.
- Views: global top 100, today's top, and your best.
- A short privacy note (needed for the Play Store), because nickname and score are stored.

---

## 9. Milestones

Each milestone ends with something you can play on your phone.

**Progress (4 Dec 2026):** M0 and M1 are built. Sadarghat → Chandpur is playable end to end: boarding with fare and load, the rival price war and race, steering, roll and capsize, bulkheads, chars, docking, results, and the sinking screen. A small part of M2 is in too: the sinking sequence, sunset to night, and the searchlight. Next: play-test on a phone and tune the feel, then the rest of M2.

**Update (4 Dec 2026), real route and graphics pass, after the first play-test feedback:**
- **Real places, in order:** Sadarghat, Keraniganj, Postogola, Fatullah, Pagla, the Dhaleshwari mouth, Munshiganj, the Meghna, Gazaria, Shatnol, Eklaspur, Chandpur. They show as name cards on screen, in the top bar, and on bank signboards.
- **Bridges:** Babubazar (behind the ghat), Postogola and Muktarpur, with piers to steer between.
- **Landmarks:** Ahsan Manzil, Lalkuthi, the Keraniganj dockyards, Idrakpur Fort, a power-line crossing, Boro Station Molehead and Ilish Chattar.
- **Towns:** dense Old Dhaka and Keraniganj, plus the towns along the way.
- **Graphics:** water reflections, sun shadows, glow on lights at night, a moonlight path, a night sky, textured banks, palms and leafy trees, paddy fields, water hyacinth and kilns.
- **Settings:** three graphics levels: Low, Medium and High.
- **Fixes:** Sadarghat and Chandpur moved to the left bank, which is correct. The rival no longer cuts across the player.
- **Still to check:** exact positions and look of the landmarks need checking against photos; the 'Molehead monument' is a stand-in.

**Update (4 Dec 2026), second play-test feedback:**
- **Longer trip:** the river is now 7.2 km instead of 2.6 km, about 9 to 10 minutes at full speed. The game clock runs slower to match, so the trip still takes about 4 hours of game time. Places are spread out, roughly 40 to 60 seconds apart.
- **Gentler river:** long, smooth bends like the real Buriganga and Meghna, instead of tight wiggles.
- **Bridges:** each bridge measures where the water really ends along its own line, so it always lands on dry ground. Its road carries on over land on an embankment.
- **Solid rival:** the rival launch can no longer pass through bridge piers, landings, moored launches, boats, sandbanks or the banks. Other traffic no longer overlaps piers or each other either.
- **Cities (`src/world/city.js`):** three building styles (painted apartment blocks with balconies, old colonial buildings with arched windows, raw concrete frames with brick infill), muted and weathered colours, and rooftop water tanks, stair rooms, tin sheds, advert boards and mobile masts. Old Dhaka has its riverfront: an embankment wall, a promenade and road, street lamps, steps down to the water and rows of wooden boats. Keraniganj has dockyards, sand heaps, brick stacks and tin godowns. Small towns have tin market stalls and boats at the bank.

**Update (5 Dec 2026), third play-test feedback (checked against real photos from Wikimedia Commons):**
- **Natural horn reactions:** after the horn, each boat waits a moment (a heavy bulk carrier waits longer), then eases sideways. It speeds up and slows down smoothly and leans its nose into the turn instead of sliding.
- **Sadarghat, as in the photos:** launches park nose-first in a row, side by side against the pontoon. That includes yours and the rival's. When you depart, the crew backs her out and swings her downstream, then hands you the helm (`src/ships/undock.js`).
- **Launches rebuilt from photos (`src/ships/launchBuilder.js`):**
  - a rounded bow and rounded, tiered decks
  - arched openings on the upper decks
  - an open front balcony with spotlights, golden pillars and a lattice railing
  - a route board ("ঢাকা - চাঁদপুর - ঢাকা")
  - the name painted on the hull and on a glowing name board
  - a blue-grey waterline band and tyre fenders
- **Chandpur rebuilt from photos:**
  - a small green town of low 1 to 5 storey buildings and tin sheds among trees
  - a long low terminal with a red tiled roof and a verandah
  - blue tin-roofed walkways out to a blue-roofed pontoon
- **Seeing far:**
  - Each graphics level sees further (High 3.2 km).
  - The haze is lighter.
  - Distant tree lines and city skylines fill the horizon.
  - The colours and sky are richer.
- **Camera button** (👁, or the C key) switches between three views: Chase (default), High and Bridge (from the wheelhouse).
- **Fixes:**
  - Traffic boats no longer drive onto sandbanks.
  - Boats can no longer pass through each other: the bigger vessel shoves the smaller one.
  - The rival no longer pushes through bulk carriers.
  - The full-route test shows no overlaps.

**Update (5 Dec 2026), fourth play-test feedback:**
- **You back out yourself:** at Sadarghat you go astern (▼), reverse until the launch is clear of its neighbours, swing the bow downstream and go ahead. Hints guide you. Steering astern works like a car in reverse. The rival still backs out by itself.
- **Traffic gives way while you manoeuvre:** when your launch is slow, boats steer round it or wait. At speed you still need the horn. Collision damage now depends on how fast the hulls really close, so a scrape alongside costs little.
- **New river boats (`src/ships/smallcraft.js`), from photos:**
  - All boats have smooth wooden hulls with up-swept ends and painted bands along the sheer.
  - Country boats have plank floors, woven bamboo or tarpaulin roofs, passengers and a rowing boatman.
  - Engine boats have a high bow, a tin canopy with passengers (or sacks or bananas as cargo), an engine with a long propeller shaft, tyres and a flag.
  - Sand bulkheads have a lumpy sand heap, a two-storey wheelhouse, exhausts and tyres.
- **New bridge vehicles (`src/world/vehicles.js`):**
  - painted buses with window bands and stripes
  - Bangladeshi trucks with the cab visor and truck art
  - green CNG auto-rickshaws
  - sedans

### The perfection pass (planned 5 Dec 2026)

The game is built end to end. This pass goes over everything for realism, in this order (biggest gain first):

1. **Water and life on the river:**
   - real wakes: a bow wave, V-shaped wake arms and churned propeller wash behind every vessel
   - the searchlight lights the water at night
   - better night water (dark, with soft moonlight, no glare)
   - swarms of small ferry boats crossing the Buriganga at Sadarghat
   - fishing boats with net floats on the Meghna
2. **The launches:**
   - colourful LED light strips at night, as on real Dhaka launches
   - passengers sitting on the roof
   - stern details: rudders, flag, crowd
   - life rafts and water tanks on the roof
   - funnel smoke
   - moving crowds
3. **The banks and places:**
   - bigger, smoking brick kilns
   - muddy bank slopes with steps and moored boats
   - kash grass on the chars
   - more mosques and minarets
   - cattle, fishermen and stilt houses
   - a fuller Sadarghat terminal and crowds
   - the Chandpur confluence
4. **Sky and weather:**
   - golden hour and twilight colours
   - smog over Dhaka
   - evening river fog
   - an optional kalbaishakhi storm with rain
   - the call to prayer at sunset
5. **Handling:**
   - the river current and wind push the launch (most noticeable when docking)
   - engine-room bells when the throttle changes
   - tying up with ropes at Chandpur
6. **Sound and speed:**
   - real recordings (supplied by you)
   - a speed pass on a cheap phone

**Progress on the perfection pass (5 Dec 2026):**
- **Step 1 done:**
  - Wakes: churned propeller wash, bow waves, and wake arms that drift apart into a V.
  - The searchlight lights a moving pool on the water.
  - Night water is dark blue-grey, with a soft moon path and no hard reflection edges.
  - About 14 ferry boats row passengers across the Buriganga at Sadarghat.
  - Fishing boats with lines of net floats work near the Meghna banks.
  - Traffic gives way to slow launches, the rival included.
- **Step 2 mostly done:**
  - Chasing LED light strips round every deck, the roof and the wheelhouse. Each launch has its own colours (rainbow, blue-white, red-green-gold and so on).
  - Passengers sit on the roof, and more come when the launch is crowded.
  - Diesel smoke trails from the exhaust stacks (`src/world/smoke.js`).
- **Step 2 also:** a new hull from the photos: tall raked bow, sweeping sheer line, flared sides, red boot-top, a bow flagpole with an anchor flag, and the rings of ceiling lights under each deck front. Still to do: stern details, life rafts and water tanks on the roof.
- **Step 2 done (5 Dec 2026), the rest of the launch models (`src/ships/launchFittings.js`):**
  - The stern: twin rudders behind the transom, the name and "ঢাকা" (port of registry) painted on the transom, a railing along it, mooring bollards, and the national flag on a staff at the after end of the roof.
  - An open gallery across the stern of every deck, with passengers at the rail watching the wake; more people stand at the stern rail when the launch is crowded.
  - White life-raft canisters with orange straps in cradles tilted outboard along both roof edges, 3 to 5 a side depending on the licensed capacity.
  - Black ribbed plastic water tanks on stands on the top cabin roof.
  - Phone cost: at Sadarghat, about 3.5% more triangles and draw calls. The parts share geometry and the launch's own materials, the moored launches get lower-polygon versions, and the flag material is now shared by every launch.
  - `tools/launchview.html` shows one launch on its own for checking the model (see the top of `tools/launchview.js` for the URL options).
- **Open lower deck (5 Dec 2026), after the user's feedback that real launches have no cabins on the lower deck (`src/ships/openDeck.js`):**
  - The main deck of every launch is now one open hall for the deck passengers: mats, kantha and bedrolls on the floor, people sitting on them (more as the launch fills), two rows of steel pillars, tube lights, piles of jute sacks and bundles under blue tarpaulin, a stair up to the cabin decks, and a closed block aft for the canteen, toilets and engine-room hatch. Cabins are only on the upper decks.
  - The moored launches show the same through their lower-deck openings (no doors), on every style.
  - Phone cost at Sadarghat: about 1% more triangles and 1.5% more draw calls.
- **Asked for by the user on 5 Dec, done:**
  - A ship's wheel on screen (tap the hub to centre).
  - A 360° camera: drag to look round, pinch to zoom, double-tap to reset.
  - Five views: Chase, High, Bridge, Left wing, Right wing.
  - White water hugging both sides of the hull, the bow cushion, a long stern wash, and bow spray at speed.
- **Step 3 started:**
  - Brick kilns with tall chimneys and drifting smoke.
  - Kash grass on the chars.
  - Grazing cattle.
  - Some village houses on stilts at the water's edge.
  - Brick bathing ghats with people in the water, small village mosques, and eroded Meghna banks with fallen trees.
  - Sadarghat: red-shirted porters with loads on their heads, and hawkers under umbrellas.
- **Step 3 done.**
- **Step 4 done:**
  - A warm afterglow after sunset.
  - Brown smog over Dhaka.
  - Mist on the river after dusk.
  - A kalbaishakhi storm (Settings → Weather) with black cloud, rain, lightning and thunder, and steep waves that punish speed.
  - The Maghrib azan at sunset. It plays only if `public/audio/azan.mp3` is supplied; otherwise only the message shows.
  - The Bridge view now looks out from inside the wheelhouse.
- **Step 5 done:**
  - River current: 0.35 m/s on the Buriganga, about 0.95 m/s on the Meghna, slack near the banks and in the lee of Chandpur ghat.
  - A steady southerly wind for each run, with gusts, and the storm's north-westerly squall; it pushes the launch sideways, most when she is slow. A wind arrow sits under the speed.
  - Engine-room bells on every throttle change.
  - Mooring ropes are thrown and hauled taut at Chandpur, for the player and for the rival.
  - A warning about the current before Chandpur.
- **Step 6 done (first pass):**
  - Real recordings from Wikimedia Commons: a ship's horn, monsoon thunder (recorded in India), heavy rain, and the azan. Sources and licences are in `public/audio/CREDITS.md`.
  - The engine, crowd and water sounds are still synthetic. Recordings of a real launch would beat anything found online.
  - Speed:
    - Far trees switch to simple shapes, and small far things (cows, posts, water tanks) are not drawn. Mid-river went from 1.27 M to about 0.6–0.75 M triangles a frame.
    - Trees cast shadows only on High; Medium uses a smaller shadow map and lighter anti-aliasing.
    - Automatic quality steps: no shadows, then resolution down to 85%, then no glow, then 70%.
    - An FPS counter in Settings.
- **Speed pass 2 (5 Dec 2026): measured, then tuned the automatic quality.**
  - New bench `tools/fpsbench.mjs` (`npm run build`, `npx vite preview --port 5173`, then `node tools/fpsbench.mjs low,medium,high 4`). It puts the launch at the four test spots (Sadarghat, mid-river, the storm at its height, full night) on a 720×1600 phone screen, with the CPU slowed 4× to stand in for an old phone. The GPU is software, so its fps are not phone fps; what carries over is draw calls, triangles and the game's own main-thread time per frame.
  - Main-thread ms per frame, CPU slowed 4× (under 33 ms is needed for 30 fps):

    | Quality | Sadarghat | Mid-river | Storm | Night | Draw calls |
    |---|---|---|---|---|---|
    | Low | 22 | 17 | 21 | 23 | 276–540 |
    | Medium | 45 | 39 | 39 | 43 | 512–1105 |
    | Medium, no shadows | 36 | 28 | 28 | 29 | 348–561 |
    | High | 95 | 77 | 68 | 75 | 947–1640 |
    | High, no reflection | 51 | 35 | 35 | 40 | 570–1112 |
    | High, no reflection or shadows | 30 | 27 | 31 | 32 | 408–562 |

  - What it shows: draw calls are the cost, not the game logic (3 to 5 ms) and not view distance (cutting it barely changes the calls). Sadarghat is the worst spot (15 moored launches at about 45 calls each). The shadow pass doubles the calls on Medium, and on High the water reflection draws the whole scene a second time. The old auto steps never switched the reflection off, so a slow tablet on High could never get below about 70 ms.
  - Tuning:
    - Auto steps now depend on the quality. High: reflection off first, then shadows, 85%, no glow, 70%. Medium: shadows, 85%, no glow, 70%. Low: 85%, 70% (it used to spend 6 s on steps that did nothing on Low).
    - Steps down under 28 fps (was 30), so phones locked to 30 fps in battery saver do not step down on every dip. Under 18 fps it skips a step.
    - The level a phone settles on is saved per quality, and the next trip starts there instead of stuttering while it finds it again. It still steps back up when frames are fast.
    - First guess: phones with 4 cores or fewer, or 3 GB of memory or less (Chrome reports it), start on Low. Tablets and laptops that weak start on Medium instead of High.
    - The FPS counter shows "no reflections" when that step is active.
- **Next:** the user's phone test (turn on Show FPS in Settings and read it at Sadarghat, mid-river, in the storm and at night), to check these numbers on real hardware. If Low is still slow at Sadarghat, the next lever is fewer draw calls there: merge the moored launches further or show fewer of them on Low.

| # | Milestone | What you get |
|---|---|---|
| **M0** | Setup | Vite + Three.js project, folder layout, Bangla/English text ported, phone testing over Wi-Fi |
| **M1** | **Playable vertical slice** | Sadarghat → Chandpur: a basic 3D launch, a river with banks, steering (drag + buttons), throttle, the loading slider with risk meter and waterline, bulkheads and boats, one rival racing you, docking, a results screen. Ugly in places, but it should already be fun |
| **M2** | Danger and feel | Roll and stability tuned, capsize and sinking sequence, fog + searchlight, kalbaishakhi storm, chars and grounding, horn, camera polish, tutorial |
| **M3** | Make it beautiful | Detailed launch builder with real names and colors, the Sadarghat scene, day/night lighting, night lights and reflections, water shader, low/high quality, performance pass on a cheap phone |
| **M4** | Content | Price war at the ghat, the Barisal route (3 legs), full-voyage mode, radio moments (reusing the current stories), route unlocks, voice lines and music hooks |
| **M5** | Online | Supabase leaderboard, nickname, new share card |
| **M6** | Release | PWA, itch.io build, Android build with Capacitor, store listing, icon, screenshots, privacy page, testing on several phones |
| **Phase 2** | Living Launch | Walk around inside your launch as a passenger: canteen, roof, cabins. The current game's needs, stories and memories live here |

---

## 10. What you need to supply (no rush; nothing blocks M1)

1. **Route facts:** the real stops on each route, typical times, fares, and passenger capacity.
2. **Launch list:** which real launches to include, plus photos so I can match their colors and stripes.
3. **Recordings:** horn, engine, ghat crowd, and Bangla voice lines (a phone recording in a quiet room is fine).
4. **Music:** a source you have rights to, or say so and I keep it procedural.
5. **Accounts when we reach them:** Supabase (M5), Google Play Console, a one-time US$25 fee (M6), itch.io (free).
6. **Tip link** (bKash QR page, Ko-fi, etc.).

## 11. Risks and notes

- **Real launch names on the Play Store:** you said it is fine. If Google or an owner ever objects, it is a one-file change in `data/launches.js`.
- **The sinking theme:** keep it respectful. The store listing should present the game as being about safe captaincy.
- **Cheap phones:** 3D is the biggest performance risk. The quality setting and testing on a low-end phone from M1 onward handle that.
- **Scope:** the plan is large. The vertical slice (M1) is the test. If steering plus the overload dilemma is not fun there, we fix it before adding art and content.
