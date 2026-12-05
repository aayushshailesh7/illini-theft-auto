# Performance log

Written by `npm run measure` (scripts/measure-performance.mjs): the same three spots, measured the same way each time, newest last.

## 2026-11-09 21:50 · Before any change (Medium)

neon weather, medium quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Slow frame (1 in 20) | Worst frame | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 54 | 16.7 ms | 33.4 ms | 83.3 ms | 1169 | 17.39M | 14 | 92 |
| Main Quad | 57 | 16.7 ms | 33.3 ms | 33.4 ms | 1335 | 16.15M | 14 | 105 |
| Open lawn | 54 | 16.7 ms | 33.4 ms | 33.5 ms | 1350 | 17.33M | 14 | 106 |
| Hands | 44 | 16.7 ms | 33.4 ms | 583.3 ms | 1151 | 17.39M | 14 | 106 |
| Energy blade, swinging | 40 | 16.7 ms | 33.4 ms | 616.6 ms | 1152 | 17.39M | 15 | 146 |

## 2026-11-09 21:51 · Before any change (High)

neon weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Slow frame (1 in 20) | Worst frame | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 29 | 33.3 ms | 50.0 ms | 133.3 ms | 2419 | 35.24M | 14 | 79 |
| Main Quad | 32 | 33.3 ms | 33.4 ms | 33.5 ms | 2715 | 32.02M | 14 | 85 |
| Open lawn | 29 | 33.3 ms | 50.0 ms | 50.1 ms | 2710 | 35.15M | 14 | 85 |
| Hands | 24 | 33.3 ms | 50.0 ms | 533.3 ms | 2389 | 35.24M | 14 | 85 |
| Energy blade, swinging | 4 | 33.3 ms | 3316.5 ms | 3316.5 ms | 2395 | 35.24M | 15 | 134 |

## 2026-11-09 21:57 · Phase 1: blade without its light (High)

neon weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Slow frame (1 in 20) | Worst frame | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 28 | 33.3 ms | 50.0 ms | 116.6 ms | 2433 | 35.24M | 14 | 148 |
| Main Quad | 32 | 33.3 ms | 33.4 ms | 50.0 ms | 2715 | 32.02M | 14 | 154 |
| Open lawn | 29 | 33.3 ms | 50.0 ms | 50.1 ms | 2714 | 35.15M | 14 | 154 |
| Hands | 28 | 33.3 ms | 50.0 ms | 250.0 ms | 2391 | 35.24M | 14 | 154 |
| Energy blade: picking it up | 29 | 33.3 ms | 50.0 ms | 116.6 ms | 2405 | 35.24M | 14 | 155 |
| Energy blade: swinging | 29 | 33.3 ms | 50.0 ms | 116.6 ms | 2436 | 35.24M | 14 | 157 |

## 2026-11-09 21:58 · Phase 1: blade without its light (Medium)

neon weather, medium quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Slow frame (1 in 20) | Worst frame | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 55 | 16.7 ms | 33.3 ms | 66.6 ms | 1165 | 17.39M | 14 | 161 |
| Main Quad | 57 | 16.7 ms | 16.8 ms | 33.5 ms | 1335 | 16.15M | 14 | 174 |
| Open lawn | 52 | 16.7 ms | 33.4 ms | 33.4 ms | 1350 | 17.33M | 14 | 175 |
| Hands | 49 | 16.7 ms | 33.4 ms | 233.4 ms | 1148 | 17.39M | 14 | 175 |
| Energy blade: picking it up | 34 | 16.7 ms | 166.7 ms | 200.0 ms | 1153 | 17.39M | 14 | 177 |
| Energy blade: swinging | 54 | 16.7 ms | 33.3 ms | 66.7 ms | 1195 | 17.39M | 14 | 179 |

## 2026-11-09 22:00 · Phase 1: blade fixed, shaders warmed up (High)

The Mac was busy with something else during this run, which halved the frame rate; the next High run is the same code.

neon weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 15 | 66.7 ms | 216.6 ms | 8.2 ms | 215.7 ms | 2420 | 35.24M | 14 | 98 |
| Main Quad | 17 | 66.6 ms | 83.3 ms | 9.1 ms | 57.2 ms | 2715 | 32.02M | 14 | 98 |
| Open lawn | 14 | 66.7 ms | 100.0 ms | 9.0 ms | 12.6 ms | 2723 | 35.15M | 14 | 98 |
| Hands | 15 | 66.6 ms | 300.0 ms | 8.1 ms | 15.1 ms | 2399 | 35.24M | 14 | 98 |
| Energy blade: picking it up | 14 | 66.7 ms | 233.3 ms | 8.2 ms | 9.8 ms | 2395 | 35.24M | 14 | 98 |
| Energy blade: swinging | 15 | 66.7 ms | 233.3 ms | 8.4 ms | 222.3 ms | 2455 | 35.24M | 14 | 98 |

## 2026-11-09 22:05 · Phase 1 done: blade fixed, shaders warmed up (High)

neon weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 25 | 33.4 ms | 116.7 ms | 7.6 ms | 128.2 ms | 2428 | 35.24M | 14 | 98 |
| Main Quad | 28 | 33.3 ms | 50.1 ms | 8.3 ms | 37.5 ms | 2715 | 32.02M | 14 | 98 |
| Open lawn | 25 | 33.4 ms | 50.1 ms | 8.7 ms | 40.7 ms | 2738 | 35.15M | 14 | 98 |
| Hands | 24 | 33.4 ms | 266.7 ms | 7.6 ms | 9.7 ms | 2385 | 35.24M | 14 | 98 |
| Energy blade: picking it up | 25 | 33.4 ms | 133.4 ms | 7.6 ms | 8.8 ms | 2393 | 35.24M | 14 | 98 |
| Energy blade: swinging | 26 | 33.4 ms | 133.4 ms | 7.7 ms | 130.3 ms | 2462 | 35.24M | 14 | 98 |

## 2026-11-09 22:06 · Phase 1 done: blade fixed, shaders warmed up (Medium)

neon weather, medium quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 48 | 16.7 ms | 66.6 ms | 6.0 ms | 78.9 ms | 1167 | 17.39M | 14 | 116 |
| Main Quad | 50 | 16.7 ms | 33.4 ms | 6.8 ms | 8.3 ms | 1335 | 16.15M | 14 | 123 |
| Open lawn | 46 | 16.7 ms | 33.4 ms | 7.2 ms | 8.9 ms | 1350 | 17.33M | 14 | 124 |
| Hands | 45 | 16.7 ms | 233.3 ms | 6.0 ms | 7.7 ms | 1147 | 17.39M | 14 | 124 |
| Energy blade: picking it up | 39 | 16.7 ms | 266.7 ms | 6.1 ms | 8.4 ms | 1155 | 17.39M | 14 | 124 |
| Energy blade: swinging | 48 | 16.7 ms | 66.6 ms | 6.1 ms | 67.6 ms | 1204 | 17.39M | 14 | 124 |

## 2026-11-09 20:11 · Phase 2: cars collide with cars (High)

neon weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 28 | 33.3 ms | 116.7 ms | 8.7 ms | 118.6 ms | 2401 | 35.24M | 14 | 99 |
| Main Quad | 31 | 33.3 ms | 50.0 ms | 9.5 ms | 11.7 ms | 2715 | 32.02M | 14 | 99 |
| Open lawn | 27 | 33.3 ms | 50.1 ms | 9.8 ms | 11.7 ms | 2738 | 35.15M | 14 | 99 |
| Hands | 27 | 33.3 ms | 233.2 ms | 9.0 ms | 17.2 ms | 2389 | 35.24M | 14 | 99 |
| Energy blade: picking it up | 28 | 33.3 ms | 133.3 ms | 9.1 ms | 11.8 ms | 2397 | 35.24M | 14 | 99 |
| Energy blade: swinging | 28 | 33.3 ms | 116.6 ms | 8.8 ms | 117.8 ms | 2471 | 35.24M | 14 | 99 |

## 2026-11-09 20:17 · Phase 3: brighter night, less water, reflections and far shadows less often (High)

neon weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 41 | 16.7 ms | 83.4 ms | 6.0 ms | 83.0 ms | 1042 | 18.13M | 14 | 100 |
| Main Quad | 46 | 16.7 ms | 33.4 ms | 6.7 ms | 8.8 ms | 1244 | 18.55M | 14 | 100 |
| Open lawn | 39 | 33.2 ms | 33.4 ms | 7.2 ms | 10.1 ms | 1253 | 18.32M | 14 | 100 |
| Hands | 39 | 16.7 ms | 250.0 ms | 6.0 ms | 8.6 ms | 1046 | 18.13M | 14 | 100 |
| Energy blade: picking it up | 41 | 16.7 ms | 83.3 ms | 6.4 ms | 7.6 ms | 1039 | 21.15M | 14 | 100 |
| Energy blade: swinging | 41 | 16.7 ms | 100.0 ms | 6.4 ms | 89.3 ms | 1097 | 18.14M | 14 | 100 |

## 2026-11-09 20:21 · Phase 3: buildings and streets split into squares, far limit follows the haze (High)

neon weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 44 | 16.7 ms | 83.4 ms | 13.6 ms | 92.7 ms | 2815 | 15.74M | 14 | 100 |
| Main Quad | 48 | 16.7 ms | 33.4 ms | 14.1 ms | 20.7 ms | 3707 | 16.66M | 14 | 100 |
| Open lawn | 42 | 16.7 ms | 33.5 ms | 14.6 ms | 18.4 ms | 3032 | 16.02M | 14 | 100 |
| Hands | 41 | 16.7 ms | 300.0 ms | 13.9 ms | 21.9 ms | 2816 | 15.74M | 14 | 100 |
| Energy blade: picking it up | 44 | 16.7 ms | 66.6 ms | 14.3 ms | 20.4 ms | 2569 | 13.89M | 14 | 100 |
| Energy blade: swinging | 44 | 16.7 ms | 100.0 ms | 14.2 ms | 95.1 ms | 2608 | 13.89M | 14 | 100 |

## 2026-11-09 20:22 · Phase 3: squares of 600 m (High)

neon weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 48 | 16.7 ms | 66.6 ms | 8.2 ms | 74.3 ms | 1676 | 15.02M | 14 | 100 |
| Main Quad | 49 | 16.7 ms | 33.4 ms | 9.6 ms | 15.1 ms | 1695 | 12.63M | 14 | 100 |
| Open lawn | 46 | 16.7 ms | 33.4 ms | 9.4 ms | 14.8 ms | 1818 | 16.77M | 14 | 100 |
| Hands | 45 | 16.7 ms | 250.0 ms | 8.2 ms | 13.4 ms | 1668 | 15.02M | 14 | 100 |
| Energy blade: picking it up | 48 | 16.7 ms | 66.6 ms | 8.0 ms | 11.0 ms | 1676 | 15.02M | 14 | 100 |
| Energy blade: swinging | 48 | 16.7 ms | 83.3 ms | 8.3 ms | 74.5 ms | 2393 | 20.76M | 14 | 100 |

## 2026-11-09 20:24 · Phase 3: window frames and trim only drawn near (High)

neon weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 50 | 16.7 ms | 66.7 ms | 8.7 ms | 71.7 ms | 1667 | 13.95M | 14 | 100 |
| Main Quad | 53 | 16.7 ms | 33.4 ms | 9.7 ms | 13.0 ms | 1688 | 11.73M | 14 | 100 |
| Open lawn | 46 | 16.7 ms | 33.4 ms | 10.2 ms | 13.8 ms | 2368 | 18.90M | 14 | 100 |
| Hands | 44 | 16.7 ms | 250.0 ms | 8.9 ms | 14.8 ms | 1667 | 13.95M | 14 | 100 |
| Energy blade: picking it up | 47 | 16.7 ms | 83.3 ms | 9.1 ms | 12.0 ms | 1675 | 13.95M | 14 | 100 |
| Energy blade: swinging | 46 | 16.7 ms | 83.4 ms | 9.3 ms | 86.2 ms | 1720 | 13.96M | 14 | 100 |

## 2026-11-10 13:24 · Phase 4: fewer people, spaced out, simple when far (High)

0ff2403 + changes: neon weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 47 | 16.7 ms | 66.6 ms | 8.6 ms | 74.7 ms | 1671 | 13.97M | 14 | 100 |
| Main Quad | 49 | 16.7 ms | 33.4 ms | 9.7 ms | 13.3 ms | 1690 | 11.75M | 14 | 100 |
| Open lawn | 45 | 16.7 ms | 33.4 ms | 9.6 ms | 12.8 ms | 1746 | 13.60M | 14 | 100 |
| Hands | 44 | 16.7 ms | 249.9 ms | 8.9 ms | 14.8 ms | 1669 | 13.97M | 14 | 100 |
| Energy blade: picking it up | 47 | 16.7 ms | 66.6 ms | 8.7 ms | 11.3 ms | 1677 | 13.98M | 14 | 100 |
| Energy blade: swinging | 46 | 16.7 ms | 66.6 ms | 9.1 ms | 63.7 ms | 2370 | 19.18M | 14 | 100 |

## 2026-11-10 13:26 · Phase 4: crowd pool sized by density (High)

0ff2403 + changes: neon weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 48 | 16.7 ms | 83.3 ms | 8.4 ms | 77.6 ms | 1669 | 13.40M | 14 | 100 |
| Main Quad | 51 | 16.7 ms | 33.4 ms | 9.4 ms | 12.4 ms | 2294 | 15.46M | 14 | 100 |
| Open lawn | 47 | 16.7 ms | 33.5 ms | 9.3 ms | 12.4 ms | 1746 | 13.03M | 14 | 100 |
| Hands | 46 | 16.7 ms | 216.6 ms | 8.5 ms | 11.9 ms | 1753 | 15.13M | 14 | 100 |
| Energy blade: picking it up | 48 | 16.7 ms | 66.6 ms | 8.5 ms | 11.3 ms | 2307 | 18.45M | 14 | 100 |
| Energy blade: swinging | 47 | 16.7 ms | 83.4 ms | 8.9 ms | 79.1 ms | 1716 | 13.41M | 14 | 100 |

## 2026-11-10 13:27 · Phase 4: night shadows drawn half as often (High)

0ff2403 + changes: neon weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 48 | 16.7 ms | 83.3 ms | 8.3 ms | 83.2 ms | 1751 | 15.13M | 14 | 100 |
| Main Quad | 51 | 16.7 ms | 33.5 ms | 9.1 ms | 11.4 ms | 1435 | 9.16M | 14 | 100 |
| Open lawn | 47 | 16.7 ms | 33.5 ms | 9.7 ms | 17.5 ms | 1105 | 8.50M | 14 | 100 |
| Hands | 47 | 16.7 ms | 233.3 ms | 8.4 ms | 12.9 ms | 1080 | 8.69M | 14 | 100 |
| Energy blade: picking it up | 49 | 16.7 ms | 66.7 ms | 9.0 ms | 11.9 ms | 1755 | 15.13M | 14 | 100 |
| Energy blade: swinging | 49 | 16.7 ms | 66.7 ms | 8.7 ms | 60.3 ms | 1476 | 11.40M | 14 | 100 |

## 2026-11-10 13:29 · Phase 4: no ambient occlusion at night (High)

0ff2403 + changes: neon weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 60 | 16.7 ms | 16.8 ms | 6.2 ms | 12.6 ms | 897 | 7.21M | 14 | 92 |
| Main Quad | 60 | 16.7 ms | 16.8 ms | 6.8 ms | 11.0 ms | 917 | 5.95M | 14 | 92 |
| Open lawn | 60 | 16.7 ms | 33.3 ms | 6.8 ms | 9.6 ms | 944 | 6.84M | 14 | 92 |
| Hands | 56 | 16.7 ms | 233.3 ms | 6.3 ms | 10.0 ms | 555 | 4.50M | 14 | 92 |
| Energy blade: picking it up | 42 | 16.7 ms | 483.3 ms | 6.1 ms | 8.6 ms | 559 | 4.50M | 14 | 92 |
| Energy blade: swinging | 60 | 16.7 ms | 33.2 ms | 6.5 ms | 43.5 ms | 1268 | 10.94M | 14 | 92 |

## 2026-11-10 13:30 · Phases 3 and 4 done (High, Sunny)

0ff2403 + changes: sunny weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 60 | 16.7 ms | 16.8 ms | 8.0 ms | 16.6 ms | 1721 | 11.67M | 14 | 100 |
| Main Quad | 60 | 16.7 ms | 16.8 ms | 9.1 ms | 20.1 ms | 1645 | 9.18M | 14 | 100 |
| Open lawn | 58 | 16.7 ms | 50.0 ms | 9.8 ms | 33.5 ms | 1995 | 12.17M | 14 | 100 |
| Hands | 50 | 16.7 ms | 500.0 ms | 8.8 ms | 12.5 ms | 2064 | 14.37M | 14 | 100 |
| Energy blade: picking it up | 49 | 16.7 ms | 233.4 ms | 8.7 ms | 10.6 ms | 1727 | 11.67M | 14 | 100 |
| Energy blade: swinging | 60 | 16.7 ms | 33.4 ms | 8.6 ms | 41.4 ms | 2113 | 14.38M | 14 | 100 |

## 2026-11-10 13:30 · Phases 3 and 4 done (High, Rainy)

0ff2403 + changes: rainy weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 45 | 16.7 ms | 83.3 ms | 8.5 ms | 84.6 ms | 1841 | 15.74M | 14 | 100 |
| Main Quad | 53 | 16.7 ms | 33.4 ms | 9.3 ms | 19.1 ms | 1505 | 9.49M | 14 | 100 |
| Open lawn | 48 | 16.7 ms | 33.4 ms | 9.3 ms | 13.3 ms | 2031 | 15.58M | 14 | 100 |
| Hands | 47 | 16.7 ms | 216.7 ms | 8.5 ms | 12.8 ms | 1837 | 15.74M | 14 | 100 |
| Energy blade: picking it up | 49 | 16.7 ms | 50.0 ms | 8.6 ms | 11.7 ms | 1845 | 15.74M | 14 | 100 |
| Energy blade: swinging | 49 | 16.7 ms | 66.7 ms | 8.7 ms | 77.8 ms | 1910 | 15.74M | 14 | 100 |

## 2026-11-10 13:31 · Phases 3 and 4 done (Medium, Neon night)

0ff2403 + changes: neon weather, medium quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 60 | 16.7 ms | 16.8 ms | 7.2 ms | 21.7 ms | 1008 | 7.35M | 14 | 123 |
| Main Quad | 60 | 16.7 ms | 16.8 ms | 7.8 ms | 9.8 ms | 1559 | 9.44M | 14 | 130 |
| Open lawn | 60 | 16.7 ms | 16.8 ms | 8.6 ms | 13.2 ms | 1073 | 7.25M | 14 | 131 |
| Hands | 56 | 16.7 ms | 216.6 ms | 7.0 ms | 9.8 ms | 897 | 7.21M | 14 | 131 |
| Energy blade: picking it up | 60 | 16.7 ms | 16.8 ms | 6.4 ms | 9.2 ms | 900 | 7.21M | 14 | 131 |
| Energy blade: swinging | 60 | 16.7 ms | 16.8 ms | 7.1 ms | 9.8 ms | 581 | 4.50M | 14 | 131 |

## 2026-11-10 13:40 · Phase 5: combat on people (High)

From here the Mac was on battery below 20%, where Chrome halves its frame rate to 30: these two runs measure that, not the game.

a756810 + changes: neon weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 56 | 16.7 ms | 33.4 ms | 6.2 ms | 11.2 ms | 897 | 7.26M | 14 | 92 |
| Main Quad | 30 | 33.3 ms | 33.5 ms | 7.0 ms | 10.5 ms | 917 | 6.00M | 14 | 92 |
| Open lawn | 30 | 33.3 ms | 33.4 ms | 7.4 ms | 10.2 ms | 944 | 6.90M | 14 | 92 |
| Hands | 28 | 33.3 ms | 233.2 ms | 6.7 ms | 9.0 ms | 555 | 4.53M | 14 | 92 |
| Energy blade: picking it up | 30 | 33.3 ms | 33.4 ms | 6.6 ms | 8.8 ms | 1228 | 11.02M | 14 | 92 |
| Energy blade: swinging | 30 | 33.3 ms | 33.4 ms | 6.9 ms | 11.0 ms | 1815 | 14.37M | 14 | 92 |

## 2026-11-10 13:41 · Phase 5: combat on people, measured again (High)

210cad7: neon weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 30 | 33.3 ms | 33.5 ms | 7.5 ms | 13.1 ms | 1230 | 11.02M | 14 | 92 |
| Main Quad | 30 | 33.3 ms | 33.4 ms | 8.0 ms | 14.2 ms | 917 | 6.00M | 14 | 92 |
| Open lawn | 30 | 33.3 ms | 33.5 ms | 8.4 ms | 11.3 ms | 944 | 6.90M | 14 | 92 |
| Hands | 28 | 33.3 ms | 233.3 ms | 7.7 ms | 10.9 ms | 555 | 4.53M | 14 | 92 |
| Energy blade: picking it up | 30 | 33.3 ms | 33.4 ms | 7.6 ms | 8.9 ms | 1228 | 11.02M | 14 | 92 |
| Energy blade: swinging | 30 | 33.3 ms | 33.4 ms | 7.8 ms | 11.5 ms | 1269 | 11.03M | 14 | 92 |

## 2026-11-10 16:51 · All seven phases done (High, Neon night)

1517126 + changes: neon weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 59 | 16.7 ms | 33.4 ms | 6.4 ms | 46.8 ms | 1231 | 11.02M | 14 | 92 |
| Main Quad | 60 | 16.7 ms | 16.8 ms | 7.2 ms | 14.1 ms | 1776 | 12.35M | 14 | 92 |
| Open lawn | 58 | 16.7 ms | 33.4 ms | 6.9 ms | 9.4 ms | 1290 | 10.94M | 14 | 92 |
| Hands | 55 | 16.7 ms | 216.7 ms | 6.7 ms | 30.9 ms | 555 | 4.53M | 14 | 92 |
| Energy blade: picking it up | 59 | 16.7 ms | 50.1 ms | 7.1 ms | 12.5 ms | 904 | 7.26M | 14 | 92 |
| Energy blade: swinging | 59 | 16.7 ms | 33.4 ms | 6.7 ms | 39.3 ms | 1269 | 11.03M | 14 | 92 |

## 2026-11-10 16:52 · All seven phases done (High, Sunny)

1517126 + changes: sunny weather, high quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 56 | 16.7 ms | 50.0 ms | 8.1 ms | 58.3 ms | 2072 | 14.48M | 14 | 99 |
| Main Quad | 60 | 16.7 ms | 16.8 ms | 9.4 ms | 19.6 ms | 2013 | 11.71M | 14 | 99 |
| Open lawn | 60 | 16.7 ms | 16.8 ms | 9.8 ms | 16.6 ms | 2371 | 14.72M | 14 | 99 |
| Hands | 56 | 16.7 ms | 200.0 ms | 8.2 ms | 12.4 ms | 2064 | 14.48M | 14 | 99 |
| Energy blade: picking it up | 60 | 16.7 ms | 16.8 ms | 8.1 ms | 10.2 ms | 1727 | 11.75M | 14 | 99 |
| Energy blade: swinging | 60 | 16.7 ms | 16.8 ms | 8.7 ms | 15.9 ms | 2316 | 15.10M | 14 | 99 |

## 2026-11-20 18:22 · Before AAA visuals: baseline (High, Sunny, uncapped)

4c38ab6: sunny weather, high quality, 1536×784 at 1 picture pixel per page pixel, frame rate uncapped. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 65 | 15.4 ms | 137.5 ms | 14.8 ms | 137.8 ms | 1731 | 11.76M | 14 | 101 |
| Main Quad | 81 | 12.4 ms | 30.8 ms | 11.9 ms | 23.4 ms | 2015 | 11.72M | 14 | 101 |
| Open lawn | 63 | 16.0 ms | 35.1 ms | 15.3 ms | 18.3 ms | 2373 | 14.72M | 14 | 101 |
| Hands | 63 | 15.3 ms | 227.1 ms | 14.6 ms | 27.4 ms | 2068 | 14.49M | 14 | 101 |
| Energy blade: picking it up | 65 | 14.5 ms | 154.6 ms | 14.3 ms | 17.6 ms | 1729 | 11.76M | 14 | 101 |
| Energy blade: swinging | 65 | 15.3 ms | 156.2 ms | 14.6 ms | 140.2 ms | 1772 | 11.76M | 14 | 101 |

## 2026-11-20 18:23 · Before AAA visuals: baseline (High, Neon, uncapped)

4c38ab6: neon weather, high quality, 1536×784 at 1 picture pixel per page pixel, frame rate uncapped. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 62 | 11.8 ms | 164.3 ms | 7.5 ms | 162.9 ms | 1234 | 11.03M | 14 | 94 |
| Main Quad | 67 | 16.3 ms | 32.2 ms | 15.6 ms | 22.0 ms | 1246 | 9.10M | 14 | 94 |
| Open lawn | 61 | 12.6 ms | 28.7 ms | 18.9 ms | 29.4 ms | 946 | 6.90M | 14 | 94 |
| Hands | 61 | 12.4 ms | 201.6 ms | 8.5 ms | 29.9 ms | 555 | 4.53M | 14 | 94 |
| Energy blade: picking it up | 61 | 10.3 ms | 150.3 ms | 6.5 ms | 32.6 ms | 904 | 7.27M | 14 | 94 |
| Energy blade: swinging | 61 | 11.6 ms | 165.7 ms | 7.0 ms | 160.1 ms | 579 | 4.53M | 14 | 94 |

## 2026-12-02 12:33 · Stage 1: occlusion reads the picture's depth (High, Sunny, uncapped)

9f39903 + changes: sunny weather, high quality, 1536×784 at 1 picture pixel per page pixel, frame rate uncapped. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 80 | 12.5 ms | 135.1 ms | 11.9 ms | 128.1 ms | 1339 | 9.78M | 14 | 98 |
| Main Quad | 92 | 11.0 ms | 13.6 ms | 10.3 ms | 13.1 ms | 958 | 5.80M | 14 | 98 |
| Open lawn | 78 | 12.8 ms | 31.6 ms | 12.3 ms | 15.2 ms | 1516 | 9.80M | 14 | 98 |
| Hands | 78 | 12.8 ms | 211.6 ms | 12.3 ms | 20.0 ms | 1337 | 9.78M | 14 | 98 |
| Energy blade: picking it up | 75 | 12.8 ms | 138.0 ms | 12.2 ms | 21.6 ms | 1543 | 10.40M | 14 | 98 |
| Energy blade: swinging | 79 | 12.6 ms | 155.5 ms | 12.1 ms | 143.0 ms | 1017 | 7.05M | 14 | 98 |

## 2026-12-02 12:34 · Stage 1: occlusion reads the picture's depth (Medium, Sunny)

9f39903 + changes: sunny weather, medium quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 60 | 16.7 ms | 16.8 ms | 6.2 ms | 8.2 ms | 1536 | 10.40M | 14 | 126 |
| Main Quad | 60 | 16.7 ms | 16.8 ms | 6.3 ms | 7.4 ms | 1324 | 8.25M | 14 | 126 |
| Open lawn | 60 | 16.7 ms | 16.8 ms | 6.8 ms | 7.4 ms | 1519 | 9.80M | 14 | 126 |
| Hands | 57 | 16.7 ms | 183.3 ms | 6.3 ms | 7.7 ms | 1333 | 9.78M | 14 | 126 |
| Energy blade: picking it up | 60 | 16.7 ms | 16.8 ms | 6.3 ms | 7.2 ms | 1336 | 9.78M | 14 | 126 |
| Energy blade: swinging | 60 | 16.7 ms | 16.8 ms | 6.4 ms | 13.1 ms | 1352 | 9.78M | 14 | 126 |

## 2026-12-02 12:44 · Stage 2a: sills, lintels, deep frames, weathered walls (High, Sunny, uncapped)

694b0a9 + changes: sunny weather, high quality, 1536×784 at 1 picture pixel per page pixel, frame rate uncapped. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 71 | 14.2 ms | 27.6 ms | 13.5 ms | 21.2 ms | 1325 | 11.51M | 14 | 98 |
| Main Quad | 86 | 12.0 ms | 29.2 ms | 11.3 ms | 17.5 ms | 1339 | 9.42M | 14 | 98 |
| Open lawn | 73 | 13.7 ms | 28.4 ms | 13.1 ms | 23.0 ms | 1110 | 7.97M | 14 | 98 |
| Hands | 69 | 8.7 ms | 272.9 ms | 9.8 ms | 29.4 ms | 967 | 8.06M | 14 | 98 |
| Energy blade: picking it up | 71 | 8.5 ms | 164.7 ms | 8.1 ms | 28.5 ms | 970 | 8.06M | 14 | 98 |
| Energy blade: swinging | 72 | 13.6 ms | 162.3 ms | 13.3 ms | 164.2 ms | 1320 | 11.51M | 14 | 98 |

## 2026-12-02 12:44 · Stage 2a (Medium, Sunny)

694b0a9 + changes: sunny weather, medium quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 60 | 16.7 ms | 16.8 ms | 6.1 ms | 10.4 ms | 1321 | 11.51M | 14 | 126 |
| Main Quad | 60 | 16.7 ms | 16.8 ms | 6.2 ms | 7.3 ms | 1491 | 10.28M | 14 | 126 |
| Open lawn | 60 | 16.7 ms | 16.8 ms | 6.7 ms | 7.5 ms | 1105 | 7.97M | 14 | 126 |
| Hands | 56 | 16.7 ms | 200.1 ms | 6.1 ms | 7.5 ms | 1321 | 11.51M | 14 | 126 |
| Energy blade: picking it up | 60 | 16.7 ms | 16.8 ms | 6.2 ms | 6.7 ms | 966 | 8.06M | 14 | 126 |
| Energy blade: swinging | 60 | 16.7 ms | 16.8 ms | 6.3 ms | 7.5 ms | 1508 | 12.16M | 14 | 126 |

## 2026-12-02 12:49 · Stage 2b: 2k walls, road and pavement (High, Sunny, uncapped)

bf75900 + changes: sunny weather, high quality, 1536×784 at 1 picture pixel per page pixel, frame rate uncapped. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 71 | 14.1 ms | 31.7 ms | 13.5 ms | 20.6 ms | 1517 | 12.16M | 14 | 98 |
| Main Quad | 82 | 12.2 ms | 32.2 ms | 11.8 ms | 21.3 ms | 951 | 6.39M | 14 | 98 |
| Open lawn | 74 | 13.7 ms | 24.9 ms | 13.1 ms | 22.1 ms | 1503 | 10.98M | 14 | 98 |
| Hands | 72 | 8.3 ms | 223.3 ms | 9.1 ms | 26.8 ms | 967 | 8.06M | 14 | 98 |
| Energy blade: picking it up | 73 | 8.1 ms | 165.1 ms | 8.0 ms | 27.2 ms | 970 | 8.06M | 14 | 98 |
| Energy blade: swinging | 74 | 13.4 ms | 161.9 ms | 12.8 ms | 160.8 ms | 1320 | 11.51M | 14 | 98 |

## 2026-12-02 12:56 · Stage 3a: ground light and daytime shop interiors (High, Sunny, uncapped)

8094f6a + changes: sunny weather, high quality, 1536×784 at 1 picture pixel per page pixel, frame rate uncapped. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 74 | 13.7 ms | 16.6 ms | 13.1 ms | 16.4 ms | 1325 | 11.51M | 15 | 98 |
| Main Quad | 87 | 11.4 ms | 23.7 ms | 10.7 ms | 20.6 ms | 1495 | 10.28M | 15 | 98 |
| Open lawn | 74 | 13.5 ms | 24.1 ms | 13.0 ms | 23.6 ms | 1110 | 7.97M | 15 | 98 |
| Hands | 73 | 8.6 ms | 200.4 ms | 9.5 ms | 27.6 ms | 1517 | 12.16M | 15 | 98 |
| Energy blade: picking it up | 73 | 8.0 ms | 171.4 ms | 8.5 ms | 27.4 ms | 1328 | 11.51M | 15 | 98 |
| Energy blade: swinging | 74 | 13.6 ms | 163.1 ms | 13.0 ms | 159.2 ms | 1320 | 11.51M | 15 | 98 |

## 2026-12-02 12:57 · Stage 3a (Medium, Sunny)

8094f6a + changes: sunny weather, medium quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 60 | 16.7 ms | 16.8 ms | 6.2 ms | 7.5 ms | 1321 | 11.51M | 15 | 126 |
| Main Quad | 60 | 16.7 ms | 16.8 ms | 6.2 ms | 7.6 ms | 1335 | 9.42M | 15 | 126 |
| Open lawn | 60 | 16.7 ms | 16.8 ms | 6.8 ms | 8.5 ms | 1505 | 10.98M | 15 | 126 |
| Hands | 57 | 16.7 ms | 183.4 ms | 6.3 ms | 7.1 ms | 1513 | 12.16M | 15 | 126 |
| Energy blade: picking it up | 60 | 16.7 ms | 16.7 ms | 6.4 ms | 7.0 ms | 1324 | 11.51M | 15 | 126 |
| Energy blade: swinging | 60 | 16.7 ms | 16.8 ms | 6.4 ms | 8.3 ms | 1346 | 11.51M | 15 | 126 |

## 2026-12-02 13:07 · Stage 3b: sun beams (High, Sunny, uncapped)

bd6a25d + changes: sunny weather, high quality, 1536×784 at 1 picture pixel per page pixel, frame rate uncapped. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 73 | 13.9 ms | 31.4 ms | 13.3 ms | 20.0 ms | 1325 | 11.51M | 15 | 98 |
| Main Quad | 85 | 11.5 ms | 23.8 ms | 11.0 ms | 21.1 ms | 1339 | 9.42M | 15 | 98 |
| Open lawn | 72 | 13.9 ms | 30.5 ms | 13.3 ms | 23.2 ms | 1504 | 10.98M | 15 | 98 |
| Hands | 71 | 9.0 ms | 216.4 ms | 9.8 ms | 27.2 ms | 967 | 8.06M | 15 | 98 |
| Energy blade: picking it up | 72 | 8.4 ms | 163.6 ms | 8.0 ms | 27.5 ms | 1520 | 12.16M | 15 | 98 |
| Energy blade: swinging | 72 | 13.7 ms | 165.0 ms | 13.2 ms | 161.3 ms | 972 | 8.06M | 15 | 98 |

## 2026-12-02 14:37 · Stage 3c/d: ground fog and contact shadows (High, Sunny, uncapped)

901820f + changes: sunny weather, high quality, 1536×784 at 1 picture pixel per page pixel, frame rate uncapped. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 72 | 14.0 ms | 32.1 ms | 13.4 ms | 19.8 ms | 1327 | 11.51M | 15 | 100 |
| Main Quad | 82 | 12.3 ms | 28.2 ms | 11.8 ms | 22.1 ms | 1497 | 10.28M | 15 | 100 |
| Open lawn | 73 | 13.8 ms | 34.9 ms | 13.3 ms | 22.2 ms | 1506 | 10.98M | 15 | 100 |
| Hands | 68 | 9.5 ms | 222.8 ms | 10.1 ms | 31.7 ms | 1519 | 12.16M | 15 | 100 |
| Energy blade: picking it up | 63 | 12.2 ms | 190.3 ms | 11.7 ms | 30.7 ms | 1522 | 12.16M | 15 | 100 |
| Energy blade: swinging | 64 | 15.5 ms | 181.6 ms | 14.9 ms | 179.5 ms | 1322 | 11.51M | 15 | 100 |

## 2026-12-02 14:38 · Stage 3c/d (High, Rainy, uncapped)

901820f + changes: rainy weather, high quality, 1536×784 at 1 picture pixel per page pixel, frame rate uncapped. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 57 | 11.5 ms | 165.6 ms | 9.1 ms | 163.8 ms | 932 | 8.70M | 15 | 100 |
| Main Quad | 65 | 22.4 ms | 27.5 ms | 19.1 ms | 31.9 ms | 959 | 6.90M | 15 | 100 |
| Open lawn | 54 | 17.5 ms | 49.6 ms | 13.3 ms | 42.9 ms | 1347 | 12.10M | 15 | 100 |
| Hands | 57 | 15.7 ms | 232.2 ms | 11.8 ms | 34.7 ms | 1780 | 16.87M | 15 | 100 |
| Energy blade: picking it up | 58 | 13.5 ms | 154.7 ms | 9.7 ms | 32.2 ms | 1783 | 16.87M | 15 | 100 |
| Energy blade: swinging | 58 | 14.0 ms | 179.7 ms | 8.1 ms | 173.6 ms | 1812 | 16.87M | 15 | 100 |

## 2026-12-02 14:39 · Stage 3c/d (Medium, Rainy)

901820f + changes: rainy weather, medium quality, 1536×784 at 1 picture pixel per page pixel. ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)

| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Green Street | 60 | 16.7 ms | 16.8 ms | 6.7 ms | 20.7 ms | 573 | 5.25M | 15 | 130 |
| Main Quad | 60 | 16.7 ms | 16.8 ms | 7.1 ms | 9.5 ms | 1021 | 6.93M | 15 | 137 |
| Open lawn | 60 | 16.7 ms | 16.8 ms | 7.7 ms | 10.0 ms | 1652 | 12.02M | 15 | 137 |
| Hands | 57 | 16.7 ms | 183.3 ms | 7.0 ms | 9.6 ms | 978 | 8.63M | 15 | 137 |
| Energy blade: picking it up | 60 | 16.7 ms | 16.8 ms | 7.0 ms | 8.8 ms | 571 | 5.25M | 15 | 137 |
| Energy blade: swinging | 60 | 16.7 ms | 16.8 ms | 7.1 ms | 9.3 ms | 957 | 8.70M | 15 | 137 |
