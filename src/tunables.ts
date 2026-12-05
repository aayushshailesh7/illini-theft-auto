/**
 * The game's tunable numbers, in one place, so how the game looks and plays can be adjusted
 * without hunting through the code. Each one says what it changes and which way.
 */
export const TUNABLES = {
  /** Neon night's light: raise these if the ground or the bottoms of buildings look black. */
  night: {
    /** Soft fill from the sky, as moonlight scattered all round. Was 0.08 before 2026-11-09. */
    skyFill: 0.3,
    /** The moon's direct light (it also casts the night's faint shadows). Was 0.35. */
    moonlight: 0.6,
    /** The camera's exposure at night: higher is brighter overall. Was 0.68. */
    exposure: 0.8,
    /** The share of windows lit in campus halls at night: at least this, up to this plus 0.35. */
    campusWindowsLit: 0.3,
    /** How bright the pools of light under street and path lamps are on the ground. */
    lampPools: 0.55,
    /** Lamps line footpaths on the quads this far apart, in metres. */
    pathLampSpacingMeters: 24,
  },

  /** The night sky. Halve `brightness` again if the stars still draw the eye from the street. */
  stars: {
    /** Stars across the sky, and extra ones crowding along the Milky Way. Were 6500 and 2500. */
    count: 3200,
    milkyWayCount: 1200,
    /** How bright each star is, as a share of the old brightness. */
    brightness: 0.5,
    /** How bright the Milky Way's glowing band is, as a share of the old brightness. */
    milkyWayBand: 0.45,
  },

  /**
   * How wet the ground looks in each weather. `wetness` darkens and glosses hard ground and
   * reflects the scene in it; `puddles` is how much of it is standing water, from 0 (none) to
   * 1 (as much as there can be). Before 2026-11-09 Neon night and Rainy were both 1 and 1.
   */
  wetness: {
    sunny: { wetness: 0, puddles: 0.12 },
    rainy: { wetness: 0.85, puddles: 0.8 },
    winter: { wetness: 0.2, puddles: 0.2 },
    neon: { wetness: 0.4, puddles: 0.35 },
  },

  /** The crowd on foot, on wheels, and sitting or waiting. */
  crowd: {
    /**
     * How busy campus is: the share of the most people there can be (650 walking, 60 riding,
     * 160 sitting or waiting, within 200 m). 1 is the packed crowd of before 2026-11-10.
     */
    density: 0.5,
    /** Fewer people are out in bad weather and late at night: the share of them out in each. */
    byWeather: { sunny: 1, rainy: 0.6, winter: 0.65, neon: 0.75 },
    /** Nobody appears nearer than this to someone else (friends walking together aside). */
    spacingMeters: 2.4,
    /** Nor where this many people are already within 10 m. */
    mostWithinTenMeters: 7,
    /** Further than this from the player, a person is drawn as one plain block. */
    simpleBeyondMeters: 70,
  },

  /** Fights: fists, the blaster's stun bolts and the energy blade, against people. */
  combat: {
    /** How much health a person has, and what one hit from each weapon takes off it. */
    npcHealth: 100,
    punchDamage: 34,
    blasterDamage: 50,
    bladeDamage: 70,
    /** Someone knocked out lies there this long, then is gone and their place is free again. */
    downedSeconds: 7,
    /** A health bar shows for this long after a hit, and over whoever is aimed at this near. */
    healthBarSeconds: 4,
    healthBarRangeMeters: 30,
    /** People this near a hit, or this near the blaster being fired, see or hear it. */
    witnessMeters: 25,
    gunfireHeardMeters: 40,
    /** Of those, this share cower on the spot and this share phone the police; the rest run. */
    cowerShare: 0.25,
    callerShare: 0.2,
  },

  /** Fights between players online, and one-against-one duels. The server uses these too. */
  pvp: {
    /** What one hit from each weapon takes off another player's 100 health. */
    punchDamage: 12,
    blasterDamage: 25,
    bladeDamage: 40,
    /** A duel is won by the first to knock the other out this many times. */
    duelKnockoutsToWin: 3,
    /** The countdown before each round of a duel, in seconds. */
    duelCountdownSeconds: 3,
    /** A challenge nobody answers is withdrawn after this long, in seconds. */
    duelOfferSeconds: 20,
    /** A player can be challenged from this far away, looking at them. */
    challengeRangeMeters: 40,
  },

  /** Reflections in wet ground are drawn again every this many frames: 1 is every frame. */
  mirrorEveryFrames: 2,
} as const;
