# Pushing the visuals towards AAA: report (2026-11-20)

The aim: the closest look we can get to GTA VI, Cyberpunk 2077 and Spider-Man 2 in this map,
at 60 fps on a mid-range laptop. An honest frame first: those games are made by hundreds of
artists hand-building every asset. A small team can get much closer than today, but the gap
is mostly assets (shapes and textures), not rendering features.

## Where it stands, measured

`npm run measure`, High quality, 1536×784, on this M1 Pro (above a mid-range laptop), frame
rate uncapped (full tables in `docs/performance.md`, 2026-11-20 18:22):

| Green Street | FPS |   Frame | Worst frame | CPU work per frame | Draw calls | Triangles |
| ------------ | --: | ------: | ----------: | -----------------: | ---------: | --------: |
| Sunny        |  65 | 15.4 ms |      137 ms |            14.8 ms |      1,731 |     11.8M |
| Neon night   |  62 | 11.8 ms |      164 ms |             7.5 ms |      1,234 |     11.0M |

A 5-second CPU profile on Green Street (Sunny, High) says where the main thread goes:

- **87% is drawing**: three.js working out what to draw (37%) and the browser's WebGL calls
  (50%): uploading matrices (`uniformMatrix4fv` 18.5%), draw calls, switching buffers.
- **9% is the game's own code**: crowd, traffic, the collision grid.
- **4.3% is `getProgramInfoLog`**, which looked like shaders being built during play.
  _Corrected 2026-12-02:_ logging every shader built while walking Green Street for 18 s in
  sun, rain and night found none. That time was shaders finishing right after the weather
  was changed, before the profile. The 137–227 ms worst frames in the table come from the
  measuring script jumping the player between spots, not from walking, which ran with at most
  one frame over 70 ms.

So: by day the CPU (draw-call overhead) is the limit; at night the graphics card is.

**Does the language matter?** No, not for these bottlenecks. Moving the game's code to Rust or
C++ via WASM could save at most the 9% that is game logic; the 87% is the cost of talking to
the GPU, which is the same from any language in a browser. The fixes are fewer draw calls
(merging, instancing), no shader rebuilds, and WebGPU's cheaper submission. WASM is not worth
it unless a later profile shows game logic on top.

## Where it falls short

Screenshots: Green Street ([sunny](visuals/baseline-green-street-sunny.png),
[rain](visuals/baseline-green-street-rainy.png), [night](visuals/baseline-green-street-neon.png))
and [Altgeld Hall close up](visuals/baseline-altgeld-closeup-sunny.png).

1. **Geometry (the biggest gap).** Buildings are flat extruded outlines with windows as dark
   rectangles; Altgeld close up is a brown box with holes. No cornices, recessed windows,
   rooftop clutter, kerb detail. People are block torsos with sphere heads; trees are cones.
2. **Materials and textures.** One 1024² tiling texture per surface type (brick, stone,
   asphalt), so walls are uniform: no grime, stains, wear or decals. Windows by day show
   neither reflections nor rooms.
3. **Lighting.** Sun plus a sky map; no bounce light, so shaded walls go flat dark brown (the
   Altgeld shot). Night is mostly glow on materials, which reads well in Neon.
4. **Shadows.** Three soft shadow maps; soft and blurry up close, no contact shadows under
   people and props.
5. **Reflections.** Rain has a real mirrored street (the best-looking shot today); glass and
   cars do not reflect the city.
6. **Post-processing.** Already: ambient occlusion (GTAO, day only), bloom, tone mapping,
   colour grading, vignette, SMAA. Missing: temporal anti-aliasing, motion blur, depth of
   field, volumetric fog and light shafts.
7. **Animation.** Stiff walkers with no skeletal animation; no secondary motion.

## Option A: stay in the browser and push three.js

What it involves, in stages, each measured and shown on the same Green Street shot:

1. **Headroom first:** fewer draw calls, to make room for everything below. _Done
   2026-12-02:_ ambient occlusion now reads the picture's own depth instead of drawing the
   whole town a second time (about 730 draw calls a frame by day). High, Sunny, uncapped:
   Green Street 65 → 80 fps, Main Quad 81 → 92, open lawn 63 → 78. The buildings' many
   materials (one draw per wall style per block) are merged in stage 2, which rebuilds them.
2. **Facades and materials:** real depth (recessed windows with frames and sills, cornices,
   bays, roof clutter) as instanced pieces; 2K PBR texture sets (CC0 from ambientCG / Poly
   Haven) with variation, grime masks and decals; window glass with sky reflection and a room
   behind; better people (rigged, animated low-poly figures) and trees.
3. **Light:** an image-based-lighting probe per time of day, tighter cascaded shadows with
   contact shadows, ambient occlusion by day and night, volumetric fog and light shafts.
4. **WebGPU, on a branch, kept only if it measures at least as fast:** three's
   `WebGPURenderer` (falls back to WebGL2 by itself). It unlocks screen-space reflections on
   wet roads and glass, screen-space GI, temporal AA and motion blur as built-in nodes. Cost:
   the game's 25 hand-written shader patches across 12 files must be rewritten in three's node
   language (TSL).
5. **LODs and streaming:** simpler stand-ins for far buildings, textures streamed as KTX2.

Kept: play from a link, the multiplayer, everything built so far. Realistic result: a big
step towards a modern "realistic open-world" look (well-lit, detailed streets, wet
reflections), clearly better than now, not GTA VI. Effort: roughly 15–30 hours across the
stages, each stage useful on its own.

## Option B: port to Unreal Engine 5

**Gains:** Lumen (real-time bounce light and reflections), Nanite (film-quality geometry with
no LOD work), MetaHuman people, a mature material editor, and the Marketplace's photoreal
assets. Its ceiling really is near the reference games.

**Losses:**

- **Play from a link.** Players would download a multi-gigabyte build; a classmate can't try
  it from a link, which the course requires (or it is played on this laptop only).
  Streaming it in a browser (Pixel Streaming) needs a paid GPU server.
- **The multiplayer.** Everything in `server/` is replaced by Unreal's replication and a
  dedicated C++ server, which no free host runs; the Cloudflare setup goes.
- **Everything else is rebuilt:** campus, traffic, crowd, police, combat, missions, duels.
  About 34,000 lines of TypeScript, in C++ and Blueprints.
- **How we work.** Levels, materials and Blueprints live in the Unreal Editor as binary
  files I cannot edit from here, so most of the work becomes you clicking through the editor
  following my instructions. On this Mac, Lumen and Nanite work, with limits, and slowly.

**Effort:** 80–150+ hours to get back to today's game, before it looks better. More than the
whole course's 24 measured hours.

## Recommendation

**Option A**, starting with stage 1. The profile says the limit is draw-call overhead, not the
language, and stage 1 fixes that in the language we have. The largest visual gap is assets,
and Option A addresses it while keeping the link and the multiplayer. Option B's higher
ceiling would cost the whole remaining course just to rebuild what already works.

"60 fps on a mid-range laptop": the measurements above are on an M1 Pro, faster than
mid-range. I'll measure every stage here, but someone should also try it on a typical laptop
(a classmate's, or an Intel or AMD machine with built-in graphics).
