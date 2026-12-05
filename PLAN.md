# Project Plan

<!-- Claude keeps this file current; see "Keeping PLAN.md" in CLAUDE.md. -->

## The App

GTA: UIUC Edition (called Campus Drive until 2026-10-21): an open-world game set on the real University of Illinois campus,
in the spirit of GTA. The player drives and walks around a life-like 3D Champaign-Urbana with
a minimap, and missions are planned. It is for Aayush and classmates to play. Aayush switched to
it on 2026-10-13 because "a game is more fun to build" than the apartment finder the project
started as. Fights are cartoonish: fists, stun bolts and an energy blade knock people out,
with no blood and nobody shown killed, because it is a real campus.

## Done

- 2026-10-13: First prototype. The 3D map loads on Campustown, ten apartment buildings are
  orange with name labels, and clicking a building, a label or a name in the list shows its
  address and an estimated walk to the Main Quad. Tried by Aayush.
- 2026-10-13: Satellite view. A Map/Satellite switch shows aerial photos under the 3D
  buildings. Checked by Claude in the browser; Aayush chose to skip trying it.
- 2026-10-13: Flyover video. With an apartment selected, "Record flyover video" circles the
  camera once around the building for 10 seconds and downloads an MP4 (WebM where the browser
  cannot record MP4) with the name, address and walk time as a caption. Checked by Claude in
  the browser; Aayush chose to skip trying it.
- 2026-10-13: Sublease board. A Buildings/Subleases switch in the sidebar, a posting form with
  checks on every field, search by keyword, max rent, bedrooms, building and date, a count on
  each map label, Email and Text buttons that open a filled-in message, removal with a
  confirmation, and made-up examples that can be loaded and removed. Subleases are saved in
  this browser only. Checked by Claude in the browser; Aayush chose to skip trying it.
- 2026-10-13: Walk mode. "Walk the streets" on the map, or "Walk around this building" in a
  building's details, puts the camera at eye level. W A S D or the arrow keys walk, dragging
  looks around, Shift runs, Esc stops, and on-screen buttons do the same for touch. Buildings
  block the way. A panel names the nearest apartment building, how far and which way it is,
  and its subleases, and counts the distance walked with the real-life walking time. Checked
  by Claude in the browser; Aayush chose to skip trying it.
- 2026-10-13: Realistic view. A third view button shows Google's photorealistic 3D buildings,
  streamed through Aayush's free Cesium ion account, with the apartment labels on them. Walk
  mode works in it with the same controls, and R and F (or the Height buttons) raise and
  lower the view in every view. Tried by Aayush.

The entries above this line describe the apartment finder, which the project was until
2026-10-13. That version is in git history at commit 98abf4d. Entries below are the game.

- 2026-10-13: Driving, the first build of the game. A start screen offers Drive and Walk.
  Drive puts an orange car on Green St, seen from behind, in Google's 3D campus when the
  token is set and on the block map otherwise. W A S D or the arrow keys drive, Space is the
  handbrake, buildings stop the car, a speedometer shows miles an hour, and a minimap shows
  the streets around the player. A switch at the top changes between Look around, Drive and
  Walk without moving the player. Tried by Aayush.
- 2026-10-13: A realistic car: the Khronos "Car Concept" model, drawn in the Google 3D view.
  Tried by Aayush: "the car worked but didn't look natural in google's environment".
- 2026-10-13: A sharper Google 3D view (drawn at the screen's full resolution) and timed
  deliveries (press M; a beam of light and a minimap line mark a landmark's drop-off; a
  countdown runs). Checked by Claude only in part and not confirmed by Aayush, who moved on
  to replacing the Google view: Claude saw a delivery start, count down and be called off,
  but not the beam in the Google view, nor a delivery being completed in the running game.
- 2026-10-13: The game's own 3D map, replacing Google's model: 3,900 OpenStreetMap buildings
  with generated brick walls and windows and roofs from aerial photos, 9,400 streets and
  paths with painted lines, 4,500 trees at their mapped positions, lawns, car parks, sky,
  sun and shadows. Driving, walking, collisions, the minimap and deliveries carry over.
  Tried by Aayush, who said on 2026-10-19 that it "doesn't look like campus".
- 2026-10-28: Rooftop landings: after landing the helicopter on a roof, E gets out there; the
  player can walk the roof (its edges and taller towers hold them in, low skylights can be
  stepped over) and E beside the helicopter gets back in. Asked for by Aayush in the
  "Discuss ideas" lesson: done is "fly up to a building, set down on its roof, step off, and
  take off again without crashing". Type-checked and unit-tested; not yet tried by Aayush,
  and not flown by Claude (the browser pane was hidden, which pauses the game).
- 2026-11-09: A profiler and the Energy Blade freeze fixed (phase 1 of Aayush's seven-phase
  list; see Next, item 15). `npm run measure` stands the player on Green Street, the Main Quad
  and the Quad's lawn in a real Chrome on this Mac's graphics card and logs frame rate, draw
  calls, triangles, lights and shaders to `docs/performance.md`; the F3 counter shows draw
  calls, triangles and lights too. Picking up the blade no longer freezes the game, and
  swinging it costs about 0.1 ms a frame. Measured by Claude; not yet tried by Aayush.
- 2026-11-09: Cars hit cars (phase 2). Traffic looks at the road ahead: it brakes, queues
  with a gap, takes turns at crossings, stops for the player's car and the player on foot, and
  is never moved into another vehicle or a parked car. The player's car stops against traffic
  and the two share momentum by speed and weight (a bus barely moves, a car is shunted); a
  blow from the side turns the car; the camera shakes and the crash sounds, and the vehicle hit
  is knocked off its line and steers back. A walker cannot walk through a moving car, and one
  that cannot stop in time hurts them. Parked cars sit tighter to the kerb and traffic keeps
  clear of them. Checked by Claude: no vehicle overlapped another in a scripted drive, 85 to
  95% of traffic is moving at any moment, and it costs about 1 ms a frame. Not yet tried by
  Aayush. Police cars and other players' cars still pass through traffic.
- 2026-11-10: A solo-play browser test (`e2e/singlePlayer.spec.ts`, part of `npm run test:e2e`),
  asked for by Aayush after a list of ways to check the game: the campus loads, the game
  starts from the main menu, W drives the car and walks the player, Esc pauses and resumes,
  and nothing throws an error. It waits on distance moved rather than a fixed time, because
  under load the game's clock runs slow (see Problems). It fails when W is broken.
- 2026-11-10: A readable night, less water, fewer people, and 60 frames a second (phases 3
  and 4). Every tunable is in `src/tunables.ts`. Neon night has more sky fill, moonlight and
  exposure, so the Quad's grass, paths and trees read clearly; lamps line the footpaths of
  the Main, Engineering and South Quads, with pools of lamplight under every lamp (no real
  lights); more campus windows are lit; half the stars, dimmer, and a fainter Milky Way;
  puddles are set per weather apart from wetness (Sunny nearly dry, Neon night damp with
  scattered puddles, Rainy a little less than before). The crowd is half what it was (one
  `density` number, with a share out per weather), nobody appears within 2.4 m of anyone
  else or where 7 are already within 10 m, and people over 70 m away are drawn as one block.
  Frame rate on High in Neon night: 27-32 before, 60 at all three spots now (Sunny 58-60,
  Rainy 45-53, Medium 60). What did it: reflections every other frame; far shadow maps every
  2nd and 4th frame, and half as often again under moonlight; buildings and streets split
  into 600 m squares so off-screen ones are skipped; nothing drawn beyond where the haze hides
  it; window frames, trim, doors and steps only within 320 m; the crowd's pool sized to its
  density; and no ambient occlusion at night, where it cannot be seen. Checked by Claude in
  screenshots and with `npm run measure`; not yet tried by Aayush.
- 2026-11-10: Combat on people (phase 5). Fists, the blaster's stun bolts and the energy
  blade all take health off people and police officers (settings in `src/tunables.ts`);
  a small health bar shows over someone for 4 seconds after a hit and over whoever is under
  the crosshair within 30 m, 8 at most, never one for everyone; people out of health are
  knocked out, lie there 7 seconds and are gone, freeing their place; hits raise the wanted
  level as punches did; people within 25 m of a hit, or 40 m of the blaster being fired,
  panic once, found through the grid of who is near: most run, a quarter cower crouched,
  a fifth phone the police. Indoors the weapons do nothing to people. Checked by Claude in
  the game: stun bolts brought up a health bar, two stars and police; the blade on people
  is covered by tests only. Not yet tried by Aayush. People sitting or on bikes cannot be
  hit, as before.
- 2026-11-10: Fights and duels between players online (phase 6). The server (the Durable
  Object, and the Node server, sharing `server/rooms.ts`) keeps every player's health,
  decides damage by weapon (punch 12, stun bolt 25, blade 40), knockouts, respawns and the
  whole duel; a player's game only claims a hit, and the server checks range, cooldown, that
  the attacker faces the target, that both are on foot and up, and the duel's rules. A
  player's own game can lower their health (a fall, a crash) but never raise it. Health bars
  show over other players by the same rule as over people. Duels: look at a player and press
  X to challenge; they press Y or N; a 3-2-1 countdown; first to three knockouts; the one
  knocked out gets up where the duel began and the next round counts down; a result screen
  with this session's duels won and knockouts; leaving forfeits, an unanswered challenge
  lapses after 20 s, and nobody outside a duel can hit or be hit by the duellists. Knocked
  out in the open world, a player gets up on Green Street as before. Stun bolts now stop at
  walls. Settings in `src/tunables.ts`. Checked: 14 server tests, and a browser test of a
  whole duel in two windows (`e2e/multiplayer.spec.ts`); all 10 multiplayer browser tests
  pass on the laptop servers. Not yet tried by Aayush, nor run against Cloudflare. Limits:
  the server has no map, so walls are only checked by the attacker's game (bolts stop at
  them); other players in cars or helicopters cannot be hit.
- 2026-11-10: Names only over players, and a full-screen map with waypoints (phase 7).
  While playing, landmarks no longer carry floating names (they still do in the look-around
  view from above); other players keep their name tags. M opens a full-screen map of campus
  with a pin on each landmark and an arrow where the player is; clicking a pin sets it as
  the waypoint, shown as a blue beam of light in the world, a label over it with its
  distance, and a dot and line on the minimap; clicking it again, Backspace in the game, or
  arriving within 35 m clears it; M or Esc closes the map. Deliveries moved from M to B.
  Checked in the game and by a browser test (`e2e/singlePlayer.spec.ts`), which found that
  Altgeld Hall's pin covered the Illini Union's, so pins now alternate above and below their
  landmarks. Not yet tried by Aayush.

- 2026-11-19: The Grainger Dash, a set timed drive (from the Find the Right Level lesson). J,
  or a button in the deliveries panel, puts the car at the Illini Union on Green Street with
  75 s to reach Grainger Library on Springfield Avenue, using the delivery beam, minimap line
  and HUD clock; running out of time puts the car back at the Union with a full clock.
  Checked by unit tests and two browser tests (`e2e/graingerDash.spec.ts`). Tried by Aayush,
  who liked how it showed the route and the objective.
- 2026-11-20: One shared multiplayer world (part 1 of Aayush's three-part list of 2026-11-20).
  Room codes, hosting and the gatekeeper are gone: Play online, a name, Play, and the player is
  walking on Green Street among everyone else. Taken names get a number ("Sam 2"), offensive
  ones are refused (also spelled with numbers, symbols or spaces), and names are cut to 16
  letters. The server refuses moves too fast to be real and puts the player back, allowing a
  respawn or new start every 3 s; each connection may send 30 messages a second and one
  address may have 8 players. Each player is sent only players within 300 m, every update from
  their 16 nearest and 2 to 4 a second from the rest. A count at the top, a Tab list and the
  Online page show who is playing; a dropped player is listed as reconnecting for 20 s.
  Designed for 100 players. Checked by 70 server tests, the client tests, and 11 browser tests
  on the Node server and on Cloudflare's local copy of its servers. Not yet tried by Aayush,
  and not deployed.
- 2026-11-20: The Alma Mater (part 2). Lorado Taft's group in Alma Mater Plaza at Green and
  Wright, where OpenStreetMap puts it: Alma in a robe, risen from her great chair with arms
  held wide and sleeves hanging, and Learning and Labor behind the chair clasping hands over
  its back, in weathered bronze (verdigris where rain runs) on a two-step granite base,
  facing north towards Green Street with Altgeld's tower behind. The base is solid to walkers,
  cars and police, and a helicopter comes down on its top. Floodlit at night like the other
  landmarks; two draw calls. Built from simple shapes, so the figures are a likeness in
  outline, not a sculpture. Checked by tests against the game's map and by screenshots by day,
  from behind, and at night (`e2e/almaMater.spec.ts`). Not yet tried by Aayush.
- 2026-12-02: Parts 1 and 2 deployed by Aayush (`npm run deploy`); the check of the live
  site with the browser tests was stopped before it finished, so it is not yet confirmed.
- 2026-12-02: Visuals stage 1, headroom. Ambient occlusion works from the picture's own depth
  rather than drawing the town again for it: by day a frame went from about 2,070 draw calls
  to about 990. High, Sunny, uncapped: Green Street 65 to 80 fps, Main Quad 81 to 92, open
  lawn 63 to 78; Medium holds 60. Tree crowns now add a little shade under their leaves,
  which the old pass left out. Screenshots in `docs/visuals/stage1-*`. Not yet looked at by
  Aayush.
- 2026-12-02: Visuals stage 2, first part: buildings with depth. Window frames stand 13 cm out
  of the wall with the glass set back inside them (9 cm on shopfronts, 5 cm on modern
  buildings); plain brick buildings have solid stone sills and lintels, and campus buildings'
  sills and lintels are solid too, so the sun casts their shadows down the wall. Walls are
  weathered in their shader: grime splashed up from the pavement to an uneven line, broad
  lighter and darker patches, and faint rain streaks. Walls of one surface now share a
  material whatever their tint. High, Sunny, uncapped: Green Street 80 to 71 fps, Main Quad
  92 to 86; Medium holds 60. Screenshots in `docs/visuals/stage2b-*`. Not yet looked at by
  Aayush.
- 2026-12-02: Visuals stage 3, first part: light in the shade. A sky-and-ground light, sky
  blue from above and the warm colour of a sunlit street from below, set per weather (strong
  in sun and snow, weaker in rain, almost none at night), so walls in shade show their brick
  and stone instead of going flat and dark. Shop windows show the lit shop inside by day as
  well as at night (at about half the night's strength), instead of black glass. No change in
  frame rate (Green Street 74 on High; Medium 60). Screenshots in `docs/visuals/stage3a-*`.
  Not yet looked at by Aayush.
- 2026-12-02: Visuals stage 3, second part: sunlight beams (`src/worldSunShafts.ts`). Looking
  towards the sun, a warm glare spreads round it and light streams past the edges of buildings
  and leaves near it, from the open sky in the picture's depth. In sun and snow only, and only
  with the sun in or near the picture; off on Low. Tuned by eye: at twice the strength chosen
  the picture washed out. Sharp separate beams need something partly covering the sun.
  Looking straight at the sun on High: 98 fps; the usual measurement is unchanged (Green
  Street 73). Screenshots in `docs/visuals/stage3b-*`. Not yet looked at by Aayush. Still to
  do in stage 3: ground fog, and small shadows where people and props touch the ground.
- 2026-12-02: Visuals stage 3 finished: ground fog and contact shadows. Fog lies low over the
  streets (`src/worldGroundFog.ts`), thickest at the ground and thinning with height, worked
  out from the picture's depth: heavy in rain (Green Street fades into mist), light at night
  and in snow, barely there in sun. Soft round shadows lie under everyone in the crowd near
  the player (`src/footShadows.ts`), one draw call for all, so people stand on the street
  rather than floating, in any weather. No measurable cost: High in sun 72 fps on Green
  Street; High in rain 57 to 65, the same as without them that day; Medium 60 in rain.
  Screenshots in `docs/visuals/stage3c-*` and `stage3d-*`. Not yet looked at by Aayush.
  Deployed at Aayush's request (commit c3ad1c4); the live server answers and serves the new
  build. Not covered: other players and police have no contact shadows yet.
- 2026-12-02: Deployed everything up to the sunlight beams (commit ad73977) at Aayush's
  request. Checked: the live server answers and serves the new build. Not run: the browser
  tests against the live site.

## Next

1. Make the world look photorealistic (in progress on 2026-10-19, waiting for Aayush to try
   it). Aayush's verdict after trying the own-map version: "the current layout doesn't look
   like campus and the google earth thing is too blocky and pixelated"; what was off:
   missing landmarks, and colours and lighting. Their finish line is both views: at street
   level on Green St the walls are real brick and stone, windows reflect the sky, the road
   is real asphalt and the light and shadows are a sunny afternoon; and from above it looks
   like a real aerial view of a town with natural colours and soft shadows.
2. Campaign with text cutscenes (built 2026-10-19, waiting for Aayush to try it). Aayush
   asked for "more objectives and fun missions" and "a campaign with cutscenes", which
   "doesn't have to be full visual"; text is fine.
3. Built 2026-10-19, waiting for Aayush to try: a 100 mph top speed; moving during
   cutscenes; getting in and out of cars with E, with about 2,000 parked cars to take;
   traffic and people walking near the player; jumping with Space on foot; and sharp
   ground up close instead of the blurry aerial photo ("make the ground not look blocky").
   Also, from Aayush's "make the city feel alive" and "geometry on buildings based on ... what
   uiuc buildings and green street actually looks like": more traffic, white MTD buses,
   people on the pavements, Georgian campus buildings (limestone trim, sash windows, steep
   slate roofs with chimneys), Green St shopfronts with awnings, modern towers with floor
   bands, shading where walls meet the ground, and warm light bounced off the ground.
   Then, from "make the shops and campus buildings actually have names" and "add a cyperpunk
   vibe to the whole game make it look like cyperpunk 2077 add raytraced lighting": 64
   made-up shop names on signs in different fonts and colours, carved names on the campus
   landmarks, glowing billboards on towers, and a Neon night mood (night sky, purple haze,
   lit windows, neon signs, wet streets lit by coloured lights, car lamps, glow).
   Then, from "every building still looks the same add some personality and lower the glow
   and add blasters and lightsabers you can use from your inventory": every building has its
   own window style, storey height, frame colour and glass tint; houses have hipped shingle
   roofs; towers have stepped tops with antennas; some rooflines are neon at night; the glow
   is about half as strong; and an inventory (1 hands, 2 blaster, 3 energy blade; Q or a
   click to use) for knocking hostile security drones out of the sky.
4. Built 2026-10-20 from Aayush's seven-part list, none yet tried by Aayush: sprint with
   stamina; street furniture, crossings, curbs, varied paths and Quad trees; neighbouring
   buildings that differ, with entrances, sills, gables and a modern engineering style; a
   game HUD with a pause menu (Esc) and area names; a gauge cluster with a gearbox; weekday
   crowds that make way for the player; and Sunny, Rainy, Winter and Neon night weather (T
   to cycle) that blends smoothly. Still to check: Winter and Sunny in the game (only Rainy
   was looked at), and breath fog in winter was not done.
5. Built 2026-10-20 from Aayush's five-part list (graphics, aiming, fights, police, crashes),
   none yet tried by Aayush: a Graphics setting (Low, Medium, High) with soft shadows in
   stretches from near to far, shading in corners, film-like colour, smoothed edges and a
   vignette; the mouse locks to the game on a click for looking round, with a crosshair that
   turns red on a person and spreads when moving; and cartoonish fist fights: a click with
   empty hands throws a jab, people stagger, then run or fight back, three punches knock
   them out and they fall and stay down, and people who see it run or phone the police.
   Then a wanted level of 1 to 5 stars: officers on foot, then black-and-white police cars
   with flashing roof lights (that light the street at night) and a siren, which ram the
   player's car from three stars; officers can be punched; BUSTED when caught and WASTED when
   health runs out, both with a grey screen and a respawn on Green Street; the screen's
   edges turn red at low health; the search zone and police show on the minimap, and the
   stars go one at a time once out of sight outside it. A Sound switch is in Settings.
   Then crashes: trees, posts, hydrants, shelters and planters stop the car as buildings do,
   bouncing it back head-on or scraping at an angle, with a camera shake and a crunch; hard
   crashes damage the car (smoke from the bonnet, lower top speed, a pull to the right) and
   hurt the player; bins, benches, signs and bike racks topple over; people (walking,
   sitting or waiting) are knocked down at speed or pushed aside slowly, slowing the car,
   and the police hear about it. Known gaps: traffic cars and cyclists can still be driven
   through, and the siren and crash sounds have not been heard in a check yet.
   Aayush tried it on 2026-10-20 and sent screenshots of Neon night, Sunny, Rainy and Winter
   from 40 m up, with mouse look working. What they asked for next (item 6) says what was
   off: a flat purple night sky, pastel window squares on black buildings, and a flat white
   winter with trees like black poles.
6. Started 2026-10-20 from Aayush's next five-part list, to check from street level and from
   40 m up: (1) a real night sky, (2) Neon night lighting like a Cyberpunk-style reference
   image they sent, (3) enterable buildings with interiors by building type, (4) reflective
   puddles and wet ground in the rain, (5) varied winter snow with real winter trees. Done
   so far, not yet tried by Aayush: (1) the night sky, with about 9,000 stars of varied
   size, brightness and colour, a few twinkling and fading near the horizon, the Milky Way
   arcing across the southern sky with dust lanes, a moon with a soft glow in the
   west-north-west, and the city's glow on the haze near the horizon. (2) Neon night
   lighting: every window shows a room (warm, amber or fluorescent light varying by floor
   and room, some dark, some with blinds, curtains or a silhouette, a few flickering, TVs
   in dark flats, bright shop interiors); each building lit by kind (campus halls dim and
   warm with floodlit walls, Green Street loud with sign-coloured walls, towers with whole
   floors lit and light strips up their corners and colour-cycling crowns, homes warm);
   walls lit enough to show their brick; floodlit landmarks with glowing clock faces;
   upright blade signs, rooftop signs, lit awnings and more billboards on Green Street;
   halos round signs in the air; stronger coloured light on pavements, walls and people.
   70 fps on High at 1,213 pixels wide. (3) Enterable buildings: E at a door (with an
   "E Enter <name>" prompt, a lamp over every entrance and a frame on every shop door) fades
   into an inside laid out by kind and by a number of the building's own, so no two are
   alike: academic halls (corridor with lockers and noticeboards, a tiered lecture hall
   full of students, classrooms), Grainger (shelves, lamp-lit study tables, computers,
   glass study rooms), the Union (lounge lobby, food court with counters and diners),
   engineering buildings (atrium, labs, lounge), Krannert (lobby, theatre with stage and
   audience), dorms (corridor of doors, a student's room, a lounge with a TV), and Green
   Street's cafes, pizza places, bars, convenience stores, bookstores and phone shops,
   chosen from each shop's name. Insides are built only when entered and thrown away on
   leaving; walls and furniture stop the player, who walks slower indoors and cannot see
   through the ceiling; windows show the weather and the time; people sit and stand
   inside. E at the door leads back out. Known gaps: people inside stand still, and a
   building's inside is not its real shape or more than one floor. (4) Rain: real
   reflections, from the scene drawn again from a camera mirrored under the ground (half
   resolution on High, a third on Medium with only buildings, signs and sky, none on Low),
   in irregular puddles on roads, paths, car parks and paving, sharp and rippling in the
   rain, and soft on the rest of the wet, darker, glossier ground; lawns stay matte. Neon
   night's wet streets now mirror the signs too. Drips fall off roof edges near the player
   and moving cars throw up spray. Not yet measured: the frame rate with reflections,
   because the app was not on screen during the checks. (5) Winter: snow in patches with
   grass showing on lawns, drifts against the foot of walls, ploughed roads with grey slush,
   dark tyre tracks and banks at the kerbs, shovelled pavements and paths with banks at the
   sides and footprints down the middle, a sparkle on fresh snow, a warm low sun with blue
   shade; bare trees with real branches (for the 900 nearest; snowy twigs on the rest),
   and evergreens (one tree in seven) with snow on their boughs; icicles along roof edges
   near the player; frost round the edges of windows; people's breath; and icy patches on
   roads that mirror the light and make the car slide.
7. Built 2026-10-21 from Aayush's next lists, none yet tried by Aayush: a frame-rate counter
   in the corner (off by default; a Settings switch or F3), coloured by how smooth it is;
   the main menu over a live, slow flight round campus (the Quad, Altgeld, Green Street,
   the stadium) with the weather changing as it goes, menu items sliding in and lighting up
   on hover, and the pause menu blurring the frozen game with the camera drifting slowly;
   the rename to "GTA: UIUC Edition" everywhere; and original title art: "GTA" in drawn,
   heavy letters with a thick outline and drop shadow over a navy plate with "UIUC EDITION"
   in Illini orange stencil letters, and a dusk key-art scene (Altgeld's clock tower, the
   Union's dome, Green Street's lit towers and neon, the stadium's colonnade and
   searchlights, a car drifting on a wet street, the player on foot, police lights far
   off). The scene fills the loading screen and crossfades into the live flight; the logo
   is the menu's title, with a shine sweeping across it. PNGs for the README and for
   sharing are in `docs/`. Not yet measured: the menu's frame rate with the logo, because
   the app was not on screen during the check.
8. Started 2026-10-22 from Aayush's next list (rename, then six parts), each checked in the
   game and committed in turn, none yet tried by Aayush: (0) the rename to Illini Theft
   Auto with a redrawn title. (1) The Settings overlap fixed: Settings and Controls opened
   from the main menu used to draw under it, text overlapping, with "Paused" showing
   through. Now one screen shows at a time, each with its own heading on a dark panel: the
   main menu fades out and back; Back and Esc return to whichever screen opened the page
   (the main menu, or the pause list in play, where Esc again resumes). (2) "Quit to main
   menu" in the pause menu (it replaced "Quit to map"; the map is still reached from the
   main menu's Explore and the in-game Map tab), with an "are you sure" page, returns to the
   home screen without reloading, and the flight behind the menu takes up again. The flight
   starts as soon as the campus is drawn, with no click; only sound waits for the first
   click or key, as browsers require. (3) Realistic rooftops, no two neighbours alike: flat
   roofs in gravel, white membrane, black rubber, bitumen, green sedum or terrace paving,
   drawn with seams, stains, tide marks and patches; parapets with an inside face and
   coping; stairwell bulkheads or hatches, air-conditioning units with turning fans and
   ducts, vents, drains, conduits, skylights (lit at night), rows of solar panels, dishes,
   masts, planters and sunshades; slate and shingle roofs drawn course by course with ridge
   and hip caps, gutters, downspouts and dormers, some campus ones in green copper; snow in
   winter, puddles and a wet sheen in rain; red lights flashing at night on buildings 30 m
   and taller, with a glow seen from afar. Props are instanced in square-kilometre blocks
   and left out beyond 1.7 km: the menu flight ran at 57 fps on Medium against 43 before
   (both noisy), so no slowdown. (4) A helicopter: Fly on the menu or the Heli tab, or E
   beside it; it starts on a helipad in the car park south of the Main Quad. Weighty arcade
   flight (W/S pitch, A/D bank, Q/E or mouse turn, Space climb, Shift descend), tilting to
   move and hovering when let go, easing off just above the ground for a gentle landing on
   the ground or a roof; walls and trees damage it, a hard crash wrecks it (WASTED), and a
   new one waits on the helipad. A rotor that blurs into a disc, rotor wash of dust and
   leaves, snow or spray that also ripples puddles, camera shake, a rotor and turbine sound
   that changes with power, smoke when damaged, and airspeed, altimeter and compass dials.
   Police helicopters with searchlights at four and five stars; officers cannot grab, nor
   cars ram, a player flying overhead. Checked in a headless Chrome on this Mac (the app's
   own browser pane was not on screen): take-off, forward flight, banking and turning,
   landing, getting out, a crash into a wall, the police searchlight, and rotor wash in
   sun and snow. The sound has not been heard yet. (5) Multiplayer, unfinished at the end
   of 2026-10-22's session: done and tested are the shared protocol (`src/netSync.ts`: room
   codes, cleaning names and chat, smoothing other players' movement), the server
   (`server/`, Node + ws: rooms of up to 16, host hand-over, 20 s to reconnect, rate limits;
   `npm run server`), the game's connection client with reconnecting (`src/multiplayer.ts`),
   drawing other players with name tags (`src/worldPlayers.ts`), and the game reporting its
   pose and taking hits. On 2026-11-04, from Aayush's review of it, not yet tried by them:
   the server's reason for turning someone away is what they are told; a refresh gets the
   same place back (session storage, kept 20 s); the server checks each punch against its own
   positions; other players carry on for up to 250 ms when updates are late, then hold, and
   blend back rather than snap. Host game and Join game are now on the main menu and the pause
   list: a big room code to copy, a chip at the top with the code and player count or
   "Reconnecting…", Leave game back to single player, and a clear message for a wrong code, a
   full game or no server. The game finds the server from VITE_MULTIPLAYER_URL, or else the
   computer the page came from on port 8787 (see the README). Checked in real browser windows (`e2e/multiplayer.spec.ts`): host
   and join, seeing each other walk, drive and fly, refresh, three tabs, leaving, the host
   leaving, a dropped connection, and no connection at all for playing alone. Still to do:
   chat (T), the player list (Tab), join and leave notices, the host's weather and time
   shared, punches and cars hitting other players with health shown, parked vehicles shown
   to everyone, then a final test with three players. (6) Hosting, 2026-11-05: live at
   https://illini-theft-auto.aayushshailesh5.workers.dev on Cloudflare's free plan (see
   Decisions); deployed with `npm run deploy` after Aayush made the account and logged in. The
   game's files are served free; each game is its own Durable Object that hibernates while
   quiet, with Cloudflare answering the game's heartbeat ping without waking it; a gatekeeper
   object caps games at 50 and holds back an address after 10 wrong codes in 10 minutes; only
   the game's own pages may connect; messages over 16 KB are refused; players standing still
   send nothing, and looking round sends 4 updates a second instead of 12; when the free daily
   allowance is used up, Host and Join say when multiplayer is back (6 pm Central in winter),
   and single player carries on. `server/rooms.ts` stays the shared core for both servers.
   The 9 multiplayer browser tests pass against the Node server, Cloudflare's local version
   and the live site. Measured live from this laptop: a new game is ready in about half a
   second (0.6 s the first time after deploying), joining takes about a quarter of a second,
   and joining a game left quiet for 2 minutes 0.36 s, so there is no cold-start wait. Not yet
   tried by Aayush: the two-network test (laptop on wifi and a phone on cellular, or a
   friend).
9. Built 2026-11-03 and 2026-11-04 in lesson sessions, not yet confirmed by Aayush in play:
   a horn (hold H in a car); falling off roofs on foot, hurting beyond a 3 m drop and fatal at
   about 25 m, with water breaking a fall; G jumps out of the helicopter in the air; and
   parked cars that stop the whole car, not just its middle. Moving traffic can still be driven
   through. Browser tests with Playwright are in `e2e/` (`npm run test:e2e`).
10. The game no longer uses the Cesium ion token, but the one Aayush pasted into the chat is in
   the saved transcripts, so it should still be regenerated or deleted at
   https://ion.cesium.com/tokens. The `.env` file can then be deleted.
11. Make the map look more like the real campus. Ideas, none chosen yet: pitched roofs on
   houses and on Altgeld and the Union; more landmarks (the Main Library, Grainger, the
   Alma Mater statue); collisions with tree trunks; street names on screen; drawing the
   minimap from the game's own data so it needs no internet.
12. More kinds of mission; a checkpoint race was offered and not picked for now.
13. Host the game so a classmate can open it from a link. It now needs no account or token.
14. Known rough edges: walls are generated, so buildings have the right shape and place but
   not their real faces; every window is the same; trees do not stop the car; traffic
   cars can be driven through; building heights are guessed where OpenStreetMap does not give one;
   which corner of Altgeld Hall the tower is on is Claude's guess (south-east).
15. Aayush's seven-phase list of 2026-11-09 (performance, then gameplay): all seven phases
   were built by 2026-11-10 (see Done), each measured, tested and committed in turn. None has
   been tried by Aayush yet except the Energy Blade's look. Still open from it:
   - Aayush to play each part and say what is off: the brighter night, the thinner crowd,
     car crashes with traffic, fights with the three weapons, a duel with a friend, the map.
   - `npm run deploy` to put phases 6 and 7 online (phases 1 to 5 were deployed on
     2026-11-10), then `npm run test:e2e:live` to check duels against Cloudflare itself.
   - Rainy on High is 45 to 53 frames a second, not 60: it keeps ambient occlusion and the
     wettest reflections.
   - Not covered: police cars and other players' cars still pass through traffic; people
     sitting or on bikes cannot be hit; other players in cars or helicopters cannot be hit;
     the server has no map, so only the attacker's game checks walls.
   - Deliveries moved from M to B, because M opens the map.
16. Aayush's three-part list of 2026-11-20, done in order: (1) one shared multiplayer world,
   built, waiting for Aayush to try it and to say whether to deploy; (2) the Alma Mater statue at
   Green and Wright, built, waiting for Aayush to try it; (3) report written
   (`docs/visuals-report.md`, recommending Option A). Aayush chose Option A on 2026-12-02,
   having asked whether Unreal Engine 5 would look better (it would, mainly through art
   assets, at the cost of the link, the multiplayer and 80+ hours). Stage 1 (headroom) done;
   stage 2 (facades and materials) done except people and trees; stage 3 (lighting) done on
   2026-12-02. Next in the report: stage 4, trying three.js's WebGPU renderer on a branch,
   kept only if it measures at least as fast. Rain on High is still just under 60 (57 to 65). Part 3 was: a report on pushing the visuals towards AAA realism (browser/WebGPU vs
   Unreal Engine 5), then building whichever Aayush picks, in stages with a screenshot of the
   same street after each, at 60 fps on a mid-range laptop.
   - Deploying part 1 runs a Cloudflare migration (v2: RoomObject renamed WorldObject, the
     Gatekeeper deleted). It worked on Cloudflare's local copy from scratch, but not yet against
     the live objects.

## Decisions

- 2026-10-13: First version is a 3D campus map, not 3D interiors. Aayush chose it from three
  options (map, interiors, both with map first). Claude recommended the map because real 3D
  building shapes are free from OpenStreetMap, while interiors would have to be hand-modeled
  and would not be real units.
- 2026-10-13: Web app. Claude's recommendation, because a classmate can open it from a link;
  Aayush did not object. Stack is TypeScript, Vite and MapLibre GL JS with OpenFreeMap tiles
  (free, no API key or account).
- 2026-10-13: Apartment list is hand-written (ten buildings; names, addresses and locations
  from OpenStreetMap) instead of scraped, because scraping listing sites breaks their terms.
  Rent is left out for now because there is no free source for it.
- 2026-10-13: Finish line for the first prototype, chosen by Aayush: "See and click
  buildings" (the map loads on campus, apartments stand out, clicking one shows details).
- 2026-10-13: Collaboration style is Conversational.
- 2026-10-13: Satellite photos come from the USDA's NAIP aerial imagery, served by the USGS.
  Claude's choice: it is public domain and needs no account or key. Alternatives were Esri
  World Imagery (sharper, but its terms expect an account) and the USGS basemap tiles (stop
  at a zoom level too blurry to make out buildings). The grey 3D buildings stay on top of the
  photos; also Claude's choice, not yet confirmed by Aayush.
- 2026-10-13: Subleases are saved in this browser only for now. Aayush chose it over a shared
  online database (which needs a Supabase account and sign-in) so it works today with no
  accounts. The storage sits behind an interface so a shared database can replace it without
  redoing the screens.
- 2026-10-13: Contacting a poster is done with Email and Text buttons that open a filled-in
  message. Aayush chose it over chat inside the app, which needs accounts and a shared
  database first.
- 2026-10-13: Claude's choices for the sublease board, not yet confirmed by Aayush: a
  sublease must be in one of the ten buildings on the map; the sidebar is split into
  Buildings and Subleases, opening on Buildings; made-up example subleases can be loaded so
  the search can be tried on an empty board, and they are labelled "Example" with contact
  details that reach no one.
- 2026-10-13: "Move around like a game" means walking the streets at eye level on the existing
  3D map. Aayush chose it over walking inside an apartment, which would need hand-modeled
  typical floor plans (no free data for real units) and a separate 3D engine.
- 2026-10-13: The life-like 3D data is Google's Photorealistic 3D Tiles, reached through a free
  Cesium ion Community account. Aayush chose it over a Google Cloud key (needs a credit card
  on file) and over colouring the existing blocks from the aerial photos (no account, but
  still blocks). Copying imagery out of Google Earth itself was ruled out because it breaks
  Google's terms. The free account allows personal and non-commercial use and 1,000
  sessions a month. Claude checked in Google Earth that Campustown has photorealistic 3D.
- 2026-10-13: The Realistic view is drawn by a second 3D engine, CesiumJS, laid over the block
  map. Claude's choice: Google's data is a textured mesh that the block map library cannot
  draw, and CesiumJS supports it directly. The block map stays loaded underneath because it
  is where the building shapes that stop a walker come from. The engine is about 4 MB, so it
  is only downloaded when the Realistic view is first opened.
- 2026-10-13: Claude's choices for the Realistic view, not yet confirmed by Aayush: walks in
  it start with the view 7 m above the street, not at eye height, because Google's model is
  built from aerial photos and looks soft and blobby from 2 m but right from a few metres
  up (the view can be lowered to 2 m); the view can be raised to 40 m; buildings stop the
  walker using the block map's building shapes, plus Google's model itself close to
  buildings; recording a flyover switches back to Map view.
- 2026-10-13: Claude's choices for Walk mode, not yet confirmed by Aayush: it runs on the
  existing map library instead of a separate 3D engine; walking speed is about five times a
  real walk, with the real-life walking time shown instead; dragging moves the scene with
  the pointer, as in a street-level photo viewer; the view is wider than the map's normal
  one; labels of apartment buildings more than 400 m away are hidden while walking.
- 2026-10-13: "Generate a video" means a flyover of one apartment. Aayush chose it over a tour
  of all apartments and a record-what-I-do button. It is recorded in the browser, so no
  server is needed.

- 2026-10-13: Change of direction: the project is now a campus game, not an apartment finder.
  Aayush's reason: "a game is more fun to build". The apartment list, sublease board and
  flyover video were removed at Aayush's request ("scrap the apartment thing"); the block
  map, the Realistic view and Walk mode were kept as the base of the game.
- 2026-10-13: The game keeps streaming Google's 3D model through Cesium ion. Aayush asked for
  the visuals to be copied into the app's own map so Cesium is not needed each time; that is
  not allowed, because Google's and Cesium's terms only permit streaming the model live with
  their credits on screen. Offered instead: keep streaming (chosen), or an own campus from
  open data that looks stylised.
- 2026-10-13: No weapons and no violence against people in the game. Claude's position,
  because the setting is a real, recognisable campus; Aayush did not object.
- 2026-10-13: First build is driving a car, chosen by Aayush over running on foot, or both
  with a key to switch.
- 2026-10-13: Aayush asked again for Google's 3D model to be taken and made into the game's
  own map "for fluidity". Declined again for the same reason: the terms only allow live
  streaming. Instead the streamed view is being tuned to look sharper and run more smoothly.
- 2026-10-13: The game gets its own 3D map and stops using Google's model. Aayush's reason:
  Google's model "had too many random artifcats and looks really bad", and the car "didn't
  look natural in google's environment". Aayush chose to remove the Google view entirely
  (over keeping it as an option) and chose the style "real photos where we have them":
  public-domain aerial photos on the ground and roofs, generated walls with windows. The
  map is built only from open data (OpenStreetMap and USDA aerial photos), which is what
  makes it legal to bundle. Claude told Aayush it will look like a clean game city with the
  real layout, not like a photograph.
- 2026-10-13: Claude's choices for deliveries, not yet confirmed by Aayush: the drop-off is the
  nearest point on a named public street to each landmark, taken from OpenStreetMap's road
  network, so it can always be reached by car; the time allowed is 20 seconds plus the
  distance driven at about 20 mph; deliveries are only offered while driving, and getting
  out of the car calls one off; the count of deliveries made is kept only until the page is
  reloaded.
- 2026-10-13: Claude's choices for the driving build, not yet confirmed by Aayush: the game
  only loads Google's 3D when Drive or Walk is pressed, not when the page opens, so that
  reloading the page during development does not use up the 1,000 monthly sessions; the car
  is a simple model made of coloured boxes; top speed is about 50 mph; the minimap turns so
  that the way the player faces is up; the working title is "Campus Drive".

- 2026-10-13: The car model file (11.8 MB) is committed to the repository under
  `public/models`, with its credit in the README and on the start screen, because its
  licence (CC BY 4.0) requires a credit.

- 2026-10-13: The game's own map is drawn with three.js, not CesiumJS or the old block map.
  Claude's choice: it is a small, fast game engine that draws textured buildings, shadows
  and the car model directly, where the block map could not draw the car and CesiumJS was
  built for Google's kind of data. The block map library remains only for the minimap.
- 2026-10-13: Claude's choices for the look of the map, not yet confirmed by Aayush: the
  aerial photo shows from above and drawn surfaces fade in below about 300 m, because the
  photo is blurry up close; campus buildings are red brick with some limestone; trees are
  simple low-poly shapes; the sun is fixed in the south-east to match the photos' shadows.

- 2026-10-19: Aayush asked to make the world from drone footage of campus scraped from videos,
  or from Google Street View. Not possible as asked: the videos belong to the people who
  filmed them, and Google's terms forbid copying Street View imagery out of its own viewer.
  Offered instead: scanning a few buildings with a phone app, building landmarks in code,
  free licensed models, or a fully self-made realistic world. Aayush chose the last: "don't
  need to make it specifically uiuc but make all the 3d models and make it actually photo
  realistic so then no copyright issues". The real street layout and landmark buildings are
  kept, so it is still recognisably campus.
- 2026-10-19: The realistic look comes from public-domain (CC0) photo-scanned materials and a
  photographed sky from Poly Haven, about 18 MB in `public/textures`, downloaded by
  `npm run fetch:textures` with Aayush's permission. Claude's choices, not yet confirmed by
  Aayush: the sky photo lights the scene softly from all round while a separate sun casts the
  shadows, at the sky photo's own sun height and turned to the south-east to match the
  aerial photos; lawns and leaves take only the grain of the grass photo, in a lush green of
  Claude's choosing, because the photo itself is a dry brownish green; tree crowns are clouds
  of cards printed with a drawn cluster of leaves; roofs are plain light grey gravel or dark
  shingles instead of cut from the aerial photo, because tall buildings lean in that photo
  and their roofs came out smeared with streets and walls; the landmarks are recognisable
  rather than exact copies.
- 2026-10-19: Claude's choices for the campaign, not yet confirmed by Aayush: a made-up story,
  "First Week", in six chapters (move-in, finding a lecture on foot, a coffee run, a
  hackathon, a concert, game day) with made-up characters; missions have one to three stops
  at the existing landmarks, some on foot, most timed by distance; cutscenes are a caption
  box that types out each line; C plays the next chapter; finished chapters are saved in
  the browser only.
- 2026-10-19: Aayush asked for "guns ... like gta". Not added: the game is set on the real,
  recognisable University of Illinois campus, and shooting people there would read as a
  campus shooting; this is the "no weapons or violence against people" rule from 2026-10-13.
  Non-violent alternatives were offered instead.
- 2026-10-19: Claude's choices for cars and people, not yet confirmed by Aayush: E gets in
  and out (it used to turn right on foot, as Q turned left; both were dropped, and the arrow
  keys still turn); only parked cars can be taken, not ones in traffic; traffic does not
  block the player yet; parked cars do; traffic and walkers only exist near the player;
  Space is the handbrake in the car and jumps on foot.
- 2026-10-19: Sharp ground up close: within about 250 m of the camera, and only when the
  camera is low, the ground is drawn from the grass and pavement textures, with the aerial
  photo only deciding where lawn is (green or dry yellow) and how light the paving is.
  Claude's approach; the alternative, mapping every lawn and pavement by hand, is not
  possible for the whole town.
- 2026-10-19: Building details follow what was found online that day: the historic campus
  is Georgian Revival, "massive red brick buildings with horizontal limestone trim, steep
  roofs, dormers and many mock chimneys" (Illinois News Bureau, Wikipedia); Green Street
  mixes boxy modern high-rises such as the 24-floor 309 Green with small low-rise shops
  (Wikipedia, Smile Politely); newer MTD buses are mostly white. Claude's choices: campus
  buildings without courtyards and up to 26 m tall get a pitched roof; any shop, apartment
  or other building wall within about 22 m of a main road gets a shopfront and awning.
- 2026-10-19: The cyberpunk look is a "Neon night" mood with a switch at the top, and the
  game starts in it; the sunny afternoon stays one click away. Claude's choice, because
  Aayush had also asked for realistic daytime earlier. Real ray tracing is not possible in
  a web browser at game speed (browsers cannot use the graphics card's ray tracing), so the
  look is approximated with real-time coloured lights at the nearest signs shining on wet,
  glossy streets, and a glow round bright lights. All names on shops, billboards and
  companies are made up; campus landmarks show their real names.
- 2026-10-19: Aayush asked for blasters and lightsabers. Added a blaster and an "energy
  blade" (the name "lightsaber" is a Star Wars trademark), used only against hostile
  security drones that circle the player; they never affect people, keeping the rule that
  there is no violence against people on a real campus. Q was freed for "use" (it used to
  turn left on foot; E's turning had already been dropped).
- 2026-10-21: Aayush renamed the game from "Campus Drive" to "GTA: UIUC Edition". Claude
  pointed out that "GTA" is Rockstar Games' trademark: fine for a class project on Aayush's
  laptop, but worth reconsidering before the game is on a public link. The title banner is
  an original design, not an imitation of any Grand Theft Auto logo or cover.
- 2026-10-22: The helicopter is built in code (no model file to license) and flies by simple
  arcade physics in `src/heli.ts`, tested on its own, rather than a full flight model:
  Aayush asked for arcade handling that still feels weighty. Getting out is only allowed
  on the ground, since the game has no walking on roofs. (Changed 2026-10-28: Aayush wanted
  to land on roofs and walk there, because the helicopter "only flies over campus". On a
  roof only its edges hold the walker in; doors, cars and the Drive button are off there,
  since the only way down is the helicopter.)
- 2026-10-22: Rooftop props are instanced (one mesh per kind of shape per square kilometre)
  rather than merged, as Aayush asked, so the browser skips blocks out of view; small ones
  cast shadows only near the camera. Roof puddles show the sky, not the ground's mirror,
  which is drawn for the ground and would be wrong up on a roof.
- 2026-10-22: Aayush renamed the game again, from "GTA: UIUC Edition" to "Illini Theft
  Auto", everywhere, asking that nothing of the old names be left. So the browser's saved
  settings, weather and campaign progress moved to new names too, and the code that read
  them under the old names was removed: saved choices reset once. The title art was
  redrawn: "ILLINI" in heavy outlined Illini orange letters over a navy plate with "THEFT
  AUTO" in the same letters. Claude noted that "Illini" is a University of Illinois
  trademark and the name echoes Grand Theft Auto: fine for a class project, worth knowing
  before a public link.
- 2026-10-21: The title art is drawn in code (`scripts/build-banner.mjs`) as SVG, as Aayush
  asked, so it is sharp at any size, and saved as PNGs with headless Chrome. Every letter
  is drawn rather than set in a font, because a picture shown as an image cannot load web
  fonts and the letters must look the same on every device. Only small things move in it
  (neon, clouds, searchlights, police lights), and the loading screen's art is thrown away
  once the live flight shows, so it costs nothing while playing; falling rain was left
  out of the art because it would make the browser redraw the whole picture every frame.
- 2026-10-20: For the night-time reflections Aayush asked for ("raytracing" as close as a
  browser allows), the game stays on WebGL rather than moving to WebGPU, because WebGPU
  would mean rebuilding the shadows, effects and every custom material. Reflections are to
  be real renders of the scene (a mirror render for puddles and ice, sharper on High) and
  coloured lights that really light their surroundings; screen-space global illumination
  is too heavy for a MacBook.
- 2026-10-20: Aayush asked for fist fights with people, police who chase and shoot, a pistol
  and ammo. Claude agreed to the fights and the police but not to guns pointed at people,
  because it is a real campus: fights are cartoonish (people stagger and fall, no blood),
  officers tackle and police cars ram instead of shooting, and there is no pistol. The
  blaster and energy blade still only affect drones.
- 2026-11-10: The blaster and the energy blade now work on people, reversing the rule of
  2026-10-13, 2026-10-19 and 2026-10-20 that they only hit drones. Aayush asked for it in
  the seven-phase list of 2026-11-09 ("players can damage and kill NPCs with Hands, Blaster,
  and Energy Blade"). Claude said twice that it would build it as stun combat with no blood,
  where people are knocked out and vanish rather than being shown killed, because the campus
  is real, and asked to be told if Aayush wanted otherwise; Aayush did not object and said
  to carry on. So: bolts are stun bolts, the word on screen is never "killed", there is no
  blood, and the weapons do nothing inside buildings (lecture halls, classrooms).

- 2026-11-04: Aayush's calls on multiplayer: the place in a game is kept in session storage,
  not local storage, "so a refresh reclaims your slot but three tabs in one browser stay three
  separate players"; the server checks punches using its own last-known positions and drops
  bad ones silently; and late updates carry on from the last velocity for about 250 ms, then
  hold.
- 2026-11-04: Claude's choices on multiplayer, for Aayush to overrule: people in a game start
  spread over an oval in the middle of Green Street, all facing the middle, so they see each
  other straight away; someone who hosts or joins from the pause menu stays where they are; a
  player's first name is made up ("Illini 42") so nobody has to type one; a target in a car or
  indoors cannot be punched, and a punch does at most 12 damage whatever the client says.

- 2026-11-05: Hosting on Cloudflare (Workers, static assets and Durable Objects, free plan).
  Aayush wanted a link to send friends, nothing running on the laptop, and then "find something
  free". Compared: Fly.io (best, but a card after a 7-day trial), Render (free, but about a
  minute's wait after 15 idle minutes, and it needs a GitHub copy outside the course
  organisation), Railway ($1 a month of credit after the trial, barely the server's memory),
  Northflank (free and always on, but it disclosed a breach on 2026-10-30), Koyeb (no free
  computing now) and Hugging Face Spaces (now paid for this). Cloudflare is free with no card
  and no wake-up wait, at the cost of not being the single Node service Aayush first preferred;
  the Node server stays for playing on the laptop. Aayush's requirements: hibernation,
  heartbeats answered without waking a game, one object per game, cutting messages where play
  does not suffer, and a clear message when the daily limit is reached.

- 2026-11-19: The Grainger Dash reuses the delivery system instead of a new one: Aayush asked
  for no new systems, only the existing car physics, minimap and HUD, and for a failed run to
  simply reset, with multiplayer left alone. Claude chose the 75 s limit (estimated, not timed
  on the route), the west-facing start, the J key, and that leaving the car or being busted
  calls it off as for deliveries; Aayush kept all of them.

- 2026-11-20: One world, not rooms (Aayush's call). Scaling: interest management in one Durable
  Object rather than splitting the world by region into several. Region objects would need
  players handed between them at borders, and fights and duels across a border, which is a lot
  of machinery; one object can carry 100. Measured with 100 simulated players on this Mac, the
  world's code takes 11 ms of each second spread over campus and 59 ms all crowded together.
  Without the nearest-16 rule a crowd of 100 would send each player 1,200 updates a second
  (270 KB/s); with it, about 470 (about 110 KB/s). The cap is 100. The real limit on the free
  plan is the daily allowance: about half an hour of 100 players all moving non-stop. Claude's
  choices, for Aayush to overrule: with no host, weather and time stay each player's own; the
  300 m view distance; 16 letters for names; 8 players per address (a campus network can share
  one address); new players start in a 40 m oval on Green Street, nearest first.

- 2026-11-20: Where the Alma Mater stands. Aayush's brief put her "between Altgeld Hall and
  the Henry Administration Building". OpenStreetMap, the game's own map data, puts her at Green
  and Wright in Alma Mater Plaza, 37 m north of Altgeld, with Henry Administration 140 m south
  on the far side of Altgeld; the game's map has the plaza's ring of paths round that exact
  point. Claude followed the map data, and asked Aayush to check. Which way she faces is not
  in the map or the sources found; north (Altgeld behind her, as in the well-known photos)
  is Claude's reading, to be checked.

- 2026-12-02: Sharper textures tried and dropped. Aayush agreed to download 2K images for the
  walls, road and pavement (Poly Haven, as the 1K ones were, since the project already fetches
  from there). Compared close up in the game (`docs/visuals/stage2c-*-1k-vs-2k.png`), the road
  looked the same and the brick only a little crisper: at these distances 1K already has about
  as much detail as the screen shows. Keeping them would have added 18 MB to every first load
  and about 170 MB of graphics memory, so Claude put the 1K images back, for Aayush to overrule.

## Problems

- 2026-10-13: The Mac had no Node.js and no package manager. Installed the official Node 22
  LTS into `~/.local/node` (with Aayush's permission) and added it to PATH in `~/.zshrc`.
- 2026-10-13: The map showed "Worker failed to load". MapLibre 6 looks for its worker file
  next to itself, and Vite moves the library when bundling. Fixed by importing the worker
  file's URL and passing it to `setWorkerUrl`.
- 2026-10-13: Dozens of buildings turned orange instead of ten. The map tiles merge nearby
  buildings into one multi-part shape, so matching the whole shape picked up the neighbours.
  Fixed by taking only the part under the apartment's location; covered by a test.
- 2026-10-13: Orange walls flickered against the grey building underneath. Fixed by drawing
  the highlighted shape 3% larger.
- 2026-10-13: In Walk mode, going to a building that was out of view put the walker inside
  it, because the map only hands over building shapes for the part it has loaded. Fixed by
  hovering the camera above the building until its surroundings load, then setting the
  walker down. Arrival also landed in courtyards or against a wall; fixed by looking for a
  stretch of open ground long enough to stand back from the building. Both covered by tests.
- 2026-10-13: In the Realistic view, the block map's labels, zoom buttons and credits showed
  through on top of Google's buildings. The block map's own layers were escaping above the
  new view. Fixed by giving each layer of the map area an explicit stacking order.
- 2026-10-13 (open): At real eye height in the Realistic view, nearby surfaces are a soft
  blur and trees and vehicles are blobs. This is how Google's aerial 3D model looks up
  close and cannot be fixed in the app; starting walks 7 m up is the workaround.
- 2026-10-13 (open): A few aerial photo tiles occasionally fail to load and leave a gap until
  the map moves. The photo server sometimes answers slowly or with an error.
- 2026-10-13: The car model file went missing and the game showed the box car. A command of
  Claude's that Aayush stopped partway had already moved the file out of the project, and
  the next commit recorded it as deleted. Restored from the previous commit.
- 2026-10-13: The first version of the game's own map looked washed out, with a blurry
  ground and garish walls. Causes and fixes: the lights were several times too bright
  (lowered so open ground shows at its true colour); the aerial photo is stretched a
  hundredfold at street level (streets, paths and lawns are now drawn crisply over it); and
  flat surfaces were lit as if seen from below, which hid the sun and all shadows, because
  their triangles were listed the wrong way round (fixed, with a test).
- 2026-10-19: The first realistic version looked washed out and the lawns khaki. The tone
  mapping used (ACES, as in films) brightens and bleaches colours; the "neutral" one keeps
  photo colours true. The grass photo is a dry lawn, so lawns now use only its grain.
- 2026-10-19: Pavements in the shade looked purple. The aerial photos are hazy and bluish,
  and shade is lit only by the blue sky, which together made purple. Fixed by taking most of
  the haze out of the photos' colours.
- 2026-10-19: The stadium's seats twisted at one corner, because the inner and outer edges
  were matched by distance round each ring, which drifts apart where the shapes differ.
  Fixed by matching them along lines out from the middle of the field; covered by a test.
- 2026-10-20: Police got stuck behind buildings on Green Street: heading straight for the
  player and sliding along walls, or following a wall, fails in the gaps between shops.
  Fixed with real pathfinding: the ground within 200 m of the player is a grid of 2.5 m
  cells, open or building, and every officer and police car heads for the neighbouring
  cell nearest the player along open ground; covered by tests, including a courtyard with
  one way in.
- 2026-10-20: One knockout on busy Green Street gave four stars, because each of a dozen
  witnesses phoning the police added to the wanted level. Now a call only makes sure of one
  star; the player's own trouble is what raises it further.
- 2026-10-20: Nobody could be hit by the car: walkers dodged a car 11 m away and dived aside
  at about 18 m/s. Now they take a third of a second to notice a car and dive at up to
  3.5 m/s, so a slow car is still dodged but a fast one aimed at someone hits them.
- 2026-10-20: People sitting on a bench the car knocked over stayed sitting in the air. Now
  the car hits people sitting and waiting too, and nobody sits on a knocked-over bench.
- 2026-10-21: Inside a building the view faced the wrong way at first: the camera belonged
  to the town's scene, so while the inside was drawn its position was never brought up to
  date. Now the camera, with the item in the player's hands, moves into the inside's scene
  on going in and back on coming out.
- 2026-10-21: The browser pane hung while adding reflections. Stale errors thrown every
  frame (from a half-reloaded page) flooded it; separately, wet surfaces could read the
  mirror picture while it was being drawn, a loop graphics cards refuse. Fixed by taking
  the picture away from them during that drawing, and checked in a fresh tab.
- 2026-10-20: In-game checks were hard because the browser pane runs the page in the
  background when the session is not on screen, at about 3 frames a second, so screenshots
  lagged. Worked round by waiting longer and pausing the game's rules while looking.

- 2026-11-04: A browser test with three tabs ran out of time, though it was fine alone. Earlier
  tests had left their game windows open, each still drawing the campus without a graphics
  card, until the computer could hardly load another. Each test now closes its windows.
- 2026-11-09: Picking up the Energy Blade froze the game: 10.6 s the first time in a fresh
  browser, 0.6 to 3.3 s after. The blade carried a real light, which was switched on with the
  blade; three.js builds a different shader for every count of lights, so all 40-odd lit
  shaders in the scene were built again on the spot (and, on wet nights, re-chosen twice a
  frame, because the street's reflection is drawn without the player's hands). Fixed by taking
  the light out: the blade now glows with a bright core, a see-through halo and the night's
  bloom, and leaves a streak as it swings. Shaders for things not yet on show are built while
  the menu is up. Rule for later: never add, remove, show or hide a light while playing.
- 2026-11-09: The frame rate in Aayush's screenshots (27 to 31) is the High graphics setting,
  where a frame is 35 million triangles: 16.6 million for shadows (every building drawn again
  for each of three shadow maps), 12.7 million for the picture and 6 million for the street's
  reflection. The game's own code takes about 8 ms of a 33 ms frame; the graphics card does the
  rest. Medium runs at 46 to 57. To be cut in phases 3 and 4.
- 2026-11-09: With car collisions, a third of traffic stood still. Two causes: on bends, a
  car coming the other way swings into the straight strip a driver watches, so both waited
  for each other for ever; and new cars on one-way roads (which traffic drives down the
  middle of) were given a random direction, so they met head-on. Now an oncoming car is only
  waited for when it is truly head-on, one of any two cars waiting on each other goes first,
  and one-way roads are driven the right way.
- 2026-11-10: Getting High to 60 frames a second took more than fewer triangles. Halving
  the triangles (35 to 14 million a frame) only reached 48, because by then the cost was per
  pixel: ambient occlusion draws the scene a second time, and at night its shading cannot be
  seen. Leaving it out at night reached 60, and ended an occasional 70 ms stall on Green
  Street as well. Splitting buildings into squares smaller than 600 m made things worse:
  the extra draw calls cost the processor 8 ms a frame.
- 2026-11-05: On Cloudflare's local server, a player whose connection was closed from their side
  stayed "connected" in the game: Cloudflare did not finish the closing handshake, so the
  browser never reported the connection closed. The game object now finishes it itself.
- 2026-11-10: Re-checking the High frame-rate claim, a before-and-after first showed the old
  version as fast as the new: `npm run measure` reused any server already on port 5173, and one
  left running since 2026-11-09 was serving the current code, so the "old" run measured the new
  code. Its own stop had killed only npx, not Vite. Caught because the triangle count matched
  the new code. The script now starts Vite itself on its own port 5199, refuses to run if that
  port is taken, and logs the commit measured. Measured properly: 24-31 fps before, 45-48 after.
- 2026-11-10: The first version of the solo-play browser test failed now and then in the full
  `npm run test:e2e` run: after holding W for 2 s the car had only reached 1.8 m/s. With four
  Chrome windows drawing the campus at once the frame rate drops and the game's clock runs
  slower than real time, so the test was really measuring the computer's speed. Reproduced by
  repeating it 12 times on 4 workers; fixed by holding W until the player has moved a set
  distance (up to 20 s). 24 of 24 repeated runs then passed.
- 2026-11-20: With 100 players allowed, the old start spots (a 10 m by 3 m oval) put players
  inside each other, which the start-spot tests caught. The oval is now 40 m by 8 m, nearest
  first. In the browser tests, players from the test before stay listed for 20 s, so newcomers
  start further out and can face away from each other; the tests now turn players to face each
  other and look for their own names in the list rather than an exact count.
- 2026-12-02: The visuals report blamed hitches on shaders rebuilt during play, from 4.3% of
  a CPU profile in `getProgramInfoLog`. Logging every shader built while walking found none
  in any weather: the profile had caught shaders finishing after a weather change. The report
  now says so. The real cost was the town drawn twice a frame, once for ambient occlusion.
- 2026-12-02: The contact shadows under people did not show at all at first. Two causes,
  found by making them huge and solid red in the running game: the streets are layers of
  see-through surfaces drawn in order after everything else (so they painted over the
  shadows), and the shadows' soft-edge picture came out fully see-through. Fixed by drawing
  the shadows after the street layers and working out the soft edge in the shader instead of
  from a picture. Their darkest part was also hidden under the person's own body, so they
  are now wider than the person.
