# Illini Theft Auto

![Illini Theft Auto: campus at dusk, a car drifting down a wet, neon-lit street towards Altgeld Hall](docs/title-banner.png)

An open-world game set on the real University of Illinois campus and the Champaign area
around it: drive and walk around a 3D map of the real streets and buildings. It is a work in
progress; see `PLAN.md` for what works and what is next.

- **Drive**: a car seen from behind. W accelerates, S brakes and reverses, A and D steer, and
  Space is the handbrake, H honks the horn for as long as it is held; the arrow keys and on-screen buttons work too. Gauges show speed
  and revs, and a minimap in the corner shows the streets around you.
- **Crashes**: buildings, trees, lamp posts, hydrants, bus shelters and planters stop the
  car. Head-on it stops dead and bounces back; at an angle it scrapes along. The camera
  shakes and there is a crunch. Hard crashes damage the car, which smokes, loses top speed
  and pulls to one side (each car keeps its damage when parked), and very hard ones hurt
  you. Bins, benches, signs and bike racks are knocked over. People hit fast are knocked
  down and slow the car; hit slowly, they stumble aside. The police hear about it. Cars and
  buses in traffic are solid too: hit one and both are shunted by how fast and heavy each is
  (a bus barely moves). Traffic brakes and queues for the cars ahead, takes turns at
  crossings, and stops for you, in a car or on foot.
- **Map and waypoints**: M opens a full-screen map of campus, with a pin on every landmark
  and an arrow where you are. Click a pin to set a waypoint: a blue beam of light marks it in
  the world, a label over it says how far it is, and the minimap shows the way. Click the pin
  again, press Backspace in the game, or arrive, and it clears. M or Esc closes the map.
  While you play, only other players and the waypoint carry floating names.
- **Deliveries**: press B, or the button in the panel, while driving. The game picks a campus
  landmark, marks its drop-off with a beam of light and a line on the minimap, and starts a
  countdown. Drive into the beam in time to make the delivery.
- **Grainger Dash**: press J, or the button in the panel, while driving. The car is put at
  the Illini Union on Green Street with 75 seconds to reach Grainger Library on Springfield
  Avenue. Run out of time and it puts you back at the Union to go again.
- **Campaign**: "First Week", six story chapters told in text cutscenes. Press C, or the
  button in the panel, while driving or walking. Each chapter sends you to campus landmarks
  in order, some by car, some on foot, most against the clock. Progress is saved in the
  browser.
- **Inventory**: on foot, 1, 2 and 3 pick empty hands, a blaster or an energy blade from the
  bar at the bottom, and Q or a click uses it. The blaster fires stun bolts and the blade
  swings in an arc; both knock security drones out of the sky, and work on people too.
- **Fights**: fists, stun bolts and the blade all take health off whoever they hit (a punch
  a third, a bolt half, the blade most of it). A small health bar shows over someone for a
  few seconds after they are hit, and over whoever is under the crosshair nearby. People hit
  stagger, then run or fight back; out of health, they are knocked out, fall, and are gone a
  few seconds later. People who see it, or hear the blaster, panic: most run, some cower
  where they stand, and some phone the police. It is cartoonish: no blood, and nobody is
  shown killed.
- **Wanted level and police**: trouble the police hear about, including witnesses phoning
  them, earns 1 to 5 stars (top right). Officers on foot come first, then black-and-white
  police cars with flashing lights and sirens, which ram your car from three stars. An
  officer who catches you means BUSTED; losing all your health means WASTED; either way you
  get up again on Green Street with the stars cleared. Stay out of sight, best of all outside
  the search zone shaded on the minimap, and the stars go one at a time.
- **Helicopter**: choose Fly (or the Heli tab), or walk up to it and press E. It waits on a
  helipad in the car park south of the Main Quad. W and S tilt the nose down and up, A and D
  bank, Q and E or the mouse turn, Space climbs and Shift descends; it picks up speed and
  slows down gradually, and hovers when let go. Its rotor blurs as it spins up, and blows
  dust, leaves, snow or spray about when low; airspeed, height and heading show on dials.
  Land gently on the ground or a roof; walls and trees damage it, and a bad crash wrecks it.
  E once landed gets out, on the ground or on a roof, where you can walk about and E beside
  the helicopter gets back in. G in the air jumps out. At four stars, police helicopters circle overhead
  with searchlights.
- **Walk**: on foot, in first person. Click the game to lock the mouse for looking around
  (Esc frees it), or drag to look. W A S D or the arrow keys move, Shift sprints until the
  stamina bar runs out, Space jumps, and R and F raise and lower the view. Switching between
  Drive and Walk keeps you where you are. Walk off a roof's edge and you fall: a drop of more
  than 3 m hurts, more the higher it is, about 25 m is fatal, and water breaks a fall. Drones' zaps, punches and rams cost health, which
  comes back after a rest; the screen's edges turn red as it runs low.
- **Buildings**: walk up to a door and press E to go in, and E at the door to leave. Inside
  are rooms by kind of building, different in every building: lecture halls, classrooms
  and lockers in campus halls; shelves and study tables in Grainger; the Union's lobby and
  food court; labs in engineering buildings; a theatre in Krannert; corridors, a lounge and
  a student's room in dorms; and cafes, pizza places, bars, shops and bookstores on Green
  Street, with people inside.
- **Look around**: a free camera over the map, with labels on campus landmarks (which only
  show here, not while playing).
- **Weather**: T, or the badge at the top right, changes the weather; the badge shows it and
  the time of day. The choice is remembered in the browser.
- **Menu**: Esc pauses and opens the menu: Resume, Weather, Controls, Settings (graphics
  quality, glow, labels, sound, picture sharpness), Credits, and Quit to main menu (which asks first). As you move, the name of each part of campus
  (Main Quad, Green Street, Engineering Quad and so on) sweeps across the screen.

## The map

The 3D map is the game's own, built from open data and public-domain photos. It needs no
account or key, and everything it is made of is in the repository, under `public/world` and
`public/textures`:

- **Buildings, streets, footpaths, trees, lawns, car parks and water** come from
  [OpenStreetMap](https://www.openstreetmap.org/copyright): the real outline and height of
  3,900 buildings, 9,400 streets and paths, and 4,500 individually mapped trees.
- **The ground** is public-domain aerial photos from the USDA's NAIP programme, served by the
  USGS, with the fine grain of real grass added so it looks like ground up close. From high
  up the photo is what you see; near the ground the drawn streets and lawns fade in over it.
- **Surfaces and sky** are photo-scanned materials from [Poly Haven](https://polyhaven.com),
  all public domain (CC0): red brick and limestone walls, asphalt, pavement, grass and bark,
  each shown at its real size, and a photographed sky that is both the backdrop and the
  light the scene is lit by, with the sun's own light casting the shadows.
- **Buildings** have walls of brick or stone chosen by the kind of building, a framed window
  of sky-reflecting glass in every bay of every floor, shop windows along the ground floor
  of shops, and parapets with coping round flat roofs. They have the right shape and place
  but not their real faces, because nobody publishes free photos of every wall.
- **Roofs** differ from their neighbours'. Flat roofs are gravel, white membrane, black
  rubber, bitumen sheet, green sedum or terrace paving, stained, patched and seamed, with
  stairwells or hatches, air-conditioning units with turning fans, ducts, vents, drains,
  skylights, solar panels, dishes and masts, or planters and sunshades on terraces. Old campus
  roofs are slate, houses shingled, with caps, gutters and dormers, copper gone green on some.
  Roofs get snow in winter and puddles in the rain, and tall buildings flash red lights for
  aircraft at night.
- **Landmarks** are built in code on their real buildings: Altgeld Hall's clock tower,
  Foellinger Auditorium's dome and columned porch, the Illini Union's cupola and porch, and
  Memorial Stadium's seats and colonnades. They are recognisable rather than exact copies.

The title art (the key-art banner, the scene on the loading screen and the logo on the
menu) is drawn in code by `scripts/build-banner.mjs`, as SVG so it is sharp at any size,
with its own lettering rather than a font. `npm run build:banner` draws it again, and, if
Google Chrome is installed, saves `docs/title-banner.png` and `docs/social-preview.png`.

`npm run build:world` downloads the map data again, for example to pick up changes in
OpenStreetMap or to change the area covered (set near the top of `scripts/build-world.mjs`).
`npm run fetch:textures` downloads the surfaces and sky again from Poly Haven
(`scripts/fetch-textures.mjs` lists which ones). The minimap is the one part that still loads
from the internet as you play.

## Credits

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, under the
  Open Database License. The minimap is drawn by [MapLibre GL JS](https://maplibre.org) with
  tiles from [OpenFreeMap](https://openfreemap.org) and OpenMapTiles.
- Aerial photos: USDA National Agriculture Imagery Program, public domain.
- Surfaces and sky: [Poly Haven](https://polyhaven.com), CC0 (public domain): "Red Brick 03",
  "Beige Wall 001", "Asphalt 02", "Gravel Embedded Concrete", "Leafy Grass", "Bark Brown 02"
  and the "Kloofendal 48d Partly Cloudy (Pure Sky)" sky. No credit is required; it is given
  anyway.
- Car model: "Car Concept" by Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, from the
  [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept),
  licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The Khronos logos
  on it are trademarks of the Khronos Group. The file is `public/models/car-concept.glb`,
  unchanged.

Built with TypeScript, [Vite](https://vite.dev) and [three.js](https://threejs.org).

## Requirements

[Node.js](https://nodejs.org) 22 or newer.

## Commands

```bash
npm install          # install dependencies (once, after cloning)
npm run dev          # run the app at http://localhost:5173
npm run server       # run the multiplayer server, needed only to host or join a game
npm test             # run the tests
npm run test:e2e     # run the tests in real browser windows: solo play and multiplayer (needs Google Chrome)
npm run build        # type-check and build the app into dist/
npm run deploy       # build and put the game online (see Hosting)
npm run format       # format the code with Prettier
npm run measure      # measure the frame rate at three fixed spots (needs Google Chrome)
npm run build:world  # download the map data again
npm run fetch:textures  # download the surfaces and sky again
npm run build:banner    # draw the title art again, and its PNGs
```

## Multiplayer

There is one shared world that everyone plays in together. Choose **Play online**, type the
name others will see, and press **Play**: no codes and no accounts. Playing alone needs no
server: the game only connects to one when you press Play. A name someone already has gets a
number ("Sam 2"); offensive names are refused; names are at most 16 letters. The count at the
top shows how many are online, and holding **Tab** lists everyone.

**How the server keeps it fair and fast:** it decides positions, health and every hit. A move
too fast to be real (walking faster than a sprint, driving faster than the car, a teleport) is
refused and the player is put back; respawns and new starts are allowed every few seconds.
Each connection may send 30 messages a second, and one address may have 8 players at once.
Each player is sent only the players within 300 m (interest management), every update from
their 16 nearest, and fewer from the rest. The world is designed for 100 players at once.

**Fighting other players:** fists, stun bolts and the blade work on other players on foot,
and a health bar shows over whoever you hit or aim at. The server keeps everyone's health and
decides every hit, so nobody can change their own. Knocked out, you get up on Green Street.

**Duels:** look at another player and press **X** to challenge them; they press **Y** to
accept or **N** to decline. After a 3-2-1 countdown, the first to knock the other out three
times wins. Between rounds the one knocked out gets up where the duel began. While it lasts,
nobody else can hit either of you. The result shows your duels won and knockouts this session.

**On your laptop**, run the multiplayer server in a second terminal, beside `npm run dev`:

```bash
npm run server
```

It is `server/index.ts`, a small Node program, listening on port 8787 (or `PORT`). The rules
of the world (`server/world.ts`) are shared with the hosted version below, so both behave the
same.

The game finds the server like this:

- `VITE_MULTIPLAYER_URL`, if it is set when the game is built or `npm run dev` starts: the
  server's address, starting `ws://` or `wss://` (`/ws` is added if it names no path). Put it
  in a `.env.local` file (see `.env.example`). It is not a secret: it ends up in the page, for
  anyone to read, so never put a password or key in it.
- Otherwise, while developing (`npm run dev`), the same computer the page came from, on port
  8787: `ws://<host>:8787/ws`. Someone else on your network can join by opening
  `http://<your-address>:5173` (start the game with `npm run dev -- --host` for that).
- Otherwise, as built and hosted, the page's own address: `wss://<site>/ws`. A page served over
  `https` connects over `wss`, as browsers require.

## Hosting

**Play it at <https://illini-theft-auto.aayushshailesh5.workers.dev>.**

The game is hosted on [Cloudflare](https://www.cloudflare.com)'s free plan, with no card on
file. The built game (`dist/`) is served as plain files, and multiplayer runs on Cloudflare
Workers and Durable Objects (`server/cloudflare.ts`, set up in `wrangler.jsonc`):

- The one shared world is a single Durable Object. It sleeps (hibernates) whenever nobody in it
  says anything, so an empty world costs nothing, and Cloudflare answers the game's
  once-every-30-seconds "ping" without waking it.
- Only pages from the game's own site may connect (`ALLOWED_ORIGINS` in `wrangler.jsonc` can
  add others), and messages over 16 KB are refused.
- A player who stands still sends nothing; one only looking round sends 4 updates a second, and
  one moving sends 12.

**First time only** (Aayush does these; nobody else needs to):

1. Make a free account at <https://dash.cloudflare.com/sign-up> and confirm your email.
2. In the dashboard, open **Workers & Pages** and choose your **workers.dev subdomain**.
3. In this folder, run `npx wrangler login`, and allow access in the browser window it opens.

**Deploying**, the first time and after every change:

```bash
npm run deploy
```

This type-checks and builds the game, then sends it to Cloudflare. The game is then at
`https://illini-theft-auto.<your-subdomain>.workers.dev`. A deploy drops everyone's
connection for a moment (they reconnect by themselves), so deploy when few are playing. `npm run test:e2e:live` then runs the multiplayer browser
tests against the live game (or against `E2E_BASE_URL`, if that is set).

**Inviting someone:** send them that link. They choose **Play online**, type a name and press
Play, and they are in the same world as you. It works in any up-to-date browser on a
computer, with no install.

**The free plan's daily limits** reset at midnight UTC, which is 6 pm Central in winter and 7
pm in summer. The game's files are unlimited. Multiplayer gets 100,000 requests a day, where
20 messages from players count as one: about 15 hours a day of three players all moving
non-stop, 4½ hours of ten, or half an hour of a hundred, and far more in real play, since players
standing still send nothing. Once it is used up, Play online says when multiplayer is back, and
single player carries on as normal.

**Testing the hosted version on your laptop:** `npm run preview:cloudflare` builds the game and
runs Cloudflare's own server locally at <http://localhost:8788>; `npm run test:e2e:cloudflare`
runs the multiplayer browser tests against it, and `npm run test:e2e` against the Node server.

Everything the game is made of may be hosted publicly: the map data, aerial photos, surfaces,
car and fonts are all openly licensed or public domain, and the credits they ask for are on
the start screen, under the minimap, and in the menu's Credits (see Credits above).

## Layout

- `index.html`: the page shell (the game area and the panels drawn over it).
- `server/`: the multiplayer server. `server/world.ts` holds the rules of the shared world
  (names, who sees whom, keeping a place for 20 seconds, players' health, checking hits,
  knockouts and duels), tested in `server/world.test.ts`; `server/movement.ts` checks moves are
  possible; `src/playerNames.ts` refuses offensive names and numbers taken ones;
  `src/duel.ts` words what players are told about duels; `server/index.ts` is the network side.
- `src/netSync.ts`: what the game and the server say to each other, and how other players'
  movement is smoothed, tested in `src/netSync.test.ts`.
- `src/multiplayer.ts`: the game's connection to the server, with reconnecting and getting a
  place back after a refresh, tested against a real server in `src/multiplayer.test.ts`.
- `src/onlinePlay.ts`, `src/onlineRoster.ts`: the Play online and Online pages, the count at
  the top and the Tab list, who is in the world and where each player starts (tested in
  `src/onlineRoster.test.ts`);
  `src/worldPlayers.ts` draws the other players.
- `e2e/`: tests in real browser windows, including several players together
  (`e2e/multiplayer.spec.ts`).
- `src/main.ts`: loads the map, and wires up the start screen and the switch between
  driving, walking and looking around.
- `src/game.ts`: the game loop: driving with a chase camera, walking, collisions, deliveries
  and the on-screen readouts.
- `src/car.ts`: how the car speeds up, brakes and steers, tested in `src/car.test.ts`.
- `src/campaign.ts`: the campaign's story and the rules of its missions, tested in
  `src/campaign.test.ts`; `src/campaignPanel.ts` shows it in the panel and
  `src/cutscene.ts` plays its cutscenes.
- `src/missions.ts`: the rules of a delivery (where it goes, how long it gets, when it counts),
  tested in `src/missions.test.ts`.
- `src/walk.ts`: moving over the ground, bumping into buildings, finding somewhere to stand,
  and what is nearby, tested in `src/walk.test.ts`.
- `src/places.ts`: the campus landmarks, their drop-off points, and where the game starts.
- `src/worldData.ts`: loads and checks the map files, and answers the game's questions about
  the map (what is near a point, how tall a building is, where the edge is).
- `src/worldStage.ts`: draws the world with three.js: the sky photo and the sun, shadows, the
  car, the delivery beam, landmark labels and the cameras.
- `src/worldSurfaces.ts`: loads the photo-scanned surfaces and the sky, finds the sun in the
  sky photo, and makes materials from them.
- `src/worldBuildings.ts`, `src/worldStreets.ts`, `src/worldTrees.ts`: turn the map data into
  buildings with windows and roofs, drawn ground surfaces, and trees with leafy crowns.
  Tested, with the map files themselves, in `src/world.test.ts`.
- `src/roofPlan.ts`, `src/worldRoofs.ts`: what stands on each roof, planned so neighbours
  differ (tested in `src/roofPlan.test.ts`), and drawn with instancing, with the roofs'
  surfaces, slates and shingles.
- `src/worldFacades.ts`: what makes buildings look like the real ones: Georgian trim,
  windows and slate roofs on campus, shopfronts on main streets, and floor bands on towers,
  tested in `src/worldFacades.test.ts`. `src/meshData.ts` holds the shared mesh helpers.
- `src/traffic.ts` and `src/worldTraffic.ts`: parked cars, traffic and MTD buses, and how
  people get out of the player's way, tested in `src/traffic.test.ts`. `src/trafficFlow.ts`:
  how traffic brakes, queues and takes turns; `src/carCollisions.ts`: vehicles' outlines
  overlapping and sharing momentum in a crash; `src/spatialGrid.ts`: finding what is near a
  spot quickly. Each has its tests beside it. `src/worldCrowd.ts`:
  the crowds: walkers (thickest on the Quad and Green Street, some in groups), cyclists,
  people on scooters, and people sitting on benches or waiting at bus stops.
- `src/streetFurniture.ts` and `src/worldFurniture.ts`: lamp posts, benches, bins, hydrants,
  bus shelters, bike racks, planters, street signs, manholes, crossings, curbs and leaves.
- `src/gearbox.ts` and `src/gauges.ts`: the simulated gearbox and the dashboard dials.
- `src/pauseMenu.ts`, `src/weather.ts`, `src/zones.ts`: the pause menu and settings, the
  kinds of weather and the clock, and the named parts of campus.
- `src/worldLandmarks.ts`: the clock tower, domes, porches and stadium, tested in
  `src/worldLandmarks.test.ts`.
- `src/meshWinding.ts`: keeps flat surfaces facing up so they are lit correctly.
- `src/gameStage.ts`: what the game loop needs from the 3D view.
- `src/tunables.ts`: the numbers to adjust how the game looks and plays, in one place: how
  busy the crowd is, how wet the ground is in each weather, how bright the night is, how many
  stars there are.
- `src/meshChunks.ts`: splits the town's big meshes into squares of the map, so those out of
  view are not drawn.
- `src/minimap.ts`: the small street map that follows the player. `src/bigMap.ts`: the
  full-screen map opened with M, where a landmark is picked as the waypoint.
- `src/frameMeter.ts`, `src/devProfiler.ts`, `scripts/measure-performance.mjs`: the FPS counter
  (F3: frames a second, draw calls, triangles, lights), and the profiler behind
  `npm run measure`, which stands the player on Green Street, the Main Quad and a lawn, measures
  each the same way, and adds the numbers to `docs/performance.md`. Pass `-- --label "what
changed"`, and `--quality high` to measure the High graphics setting. It always starts its own
  server for its own folder on port 5199 (refusing to run if something is already there) and
  records which commit it measured, so an older checkout can be measured for a before-and-after.
- `src/geo.ts`: distance and direction helpers, tested in `src/geo.test.ts`.
- `src/dom.ts`: small helpers for building page elements.
- `scripts/build-world.mjs`: downloads the map data into `public/world`.
- `scripts/fetch-textures.mjs`: downloads the surfaces and sky into `public/textures`.
- `scripts/build-banner.mjs`: draws the title art into `src/assets` and `docs`.
