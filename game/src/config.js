// GOBBLE RUN — The Great Turkey Escape. Every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window,
// so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 640 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The turkey: a side view runner. x is fixed on screen; the world scrolls past it.
 * The physics box (64x56) never changes; the drawing is scaled up 1.45x around the
 * feet so the turkey reads as the hero of the frame instead of a speck. */
export const TURKEY = {
  x: 300,
  width: 64,
  height: 56,
  /** Visual scale of the drawn turkey over its physics box (drawing only). */
  drawScale: 1.45,
  /** Pixels per second squared pulling the turkey back to the ground. */
  gravity: 2600,
  /** Upward speed of a jump, pixels per second. 1150 clears a 120 px oven top at its 245 px
   *  apex, with the air above 70 px lasting 0.76 s — long enough for a fence and the turkey
   *  to pass each other, short enough that the jump still needs timing. The apex also clears
   *  the 200 px flame top at the peak of a well-timed jump, so a lit oven is jumpable. */
  jumpSpeed: 1150,
  /** A second jump in the air, granted by a feather, weaker than the first. */
  doubleJumpSpeed: 820,
  /** How long a slide (duck) lasts at most, in seconds. */
  slideTime: 0.7,
  /** Seconds of mercy after being caught or hit. */
  invulnerable: 2.0,
  /** Seconds a hide inside a haystack lasts. */
  hideTime: 2.2,
};

export const LIVES = 3;

/** The farmer who chases the turkey from the left edge. `gap` is his distance behind the turkey. */
export const FARMER = {
  /** Visual scale of the drawn farmer over his physics box (drawing only): he looms. */
  drawScale: 1.35,
  /** Gap in pixels when a run starts (he is just off screen, breathing down your neck). */
  startGap: 300,
  /** Gap after the turkey is caught and escapes his grip: back to the cap, a real second chance. */
  caughtGap: 240,
  /** The gap never grows past this: the farmer is always at least this close, looming at
   *  the left edge of the screen, so the chase is visible even on a clean run. */
  maxGap: 240,
  /** How fast the gap closes on its own each second (he never gives up). Clean running
   *  pushes him back faster than he closes on the first two stages; the kitchen is meant
   *  to feel relentless, and corn and haystacks buy the gap back. */
  closeRate: 4,
  /** Extra close rate per stage (he gets angrier as dinner time nears). */
  closePerStage: 2,
  /** Gap lost when the turkey stumbles on an obstacle. */
  stumbleCost: 55,
  /** Gap lost when a knife or flame hits the turkey. */
  hitCost: 70,
  /** Gap gained per corn cob eaten (a fed turkey runs faster). */
  cornGain: 6,
  /** Gap gained per golden corn. */
  goldGain: 30,
  /** Gap gained per clean second of running without a stumble. */
  cleanGain: 8,
  /** While the turkey hides in a haystack, the farmer loses this much gap per second. */
  hideLoss: 45,
  /** When the gap is under this, the farmer is on screen and the warning shows. */
  warnGap: 150,
};

export const STAGES = [
  {
    name: 'Farmyard Dawn',
    meters: 500,
    speed: 330,
    speedGain: 0.02,
    obstacleGap: 1.15,
    obstacleJitter: 0.55,
    knifeChance: 0,
    ovenChance: 0,
    sky: ['#f7b267', '#f4845f'],
    ground: '#8a5a2b',
    grass: '#7fb069',
  },
  {
    name: 'Cornfield Dusk',
    meters: 550,
    speed: 380,
    speedGain: 0.03,
    obstacleGap: 0.95,
    obstacleJitter: 0.5,
    knifeChance: 0.12,
    ovenChance: 0,
    sky: ['#e07a5f', '#6d597a'],
    ground: '#6b4423',
    grass: '#b0893c',
  },
  {
    name: 'Kitchen Night',
    meters: 500,
    speed: 430,
    speedGain: 0.04,
    obstacleGap: 0.8,
    obstacleJitter: 0.45,
    knifeChance: 0.3,
    ovenChance: 0.22,
    sky: ['#5656a8', '#2a2a44'],
    ground: '#4a3b31',
    grass: '#5c6650',
  },
];

/** Total run to freedom, in metres (the three stage lengths added up). */
export const ESCAPE_METERS = STAGES.reduce((total, stage) => total + stage.meters, 0);

export const OBSTACLE = {
  fence: { width: 34, height: 78 },
  bale: { width: 74, height: 62 },
  branch: { width: 90, height: 46, hangY: 40 },
  puddle: { width: 110, height: 16 },
  haystack: { width: 120, height: 110 },
  oven: { width: 96, height: 120 },
};

export const CORN = { size: 26, points: 10, goldPoints: 50 };
export const FEATHER = { points: 25 };

/** Points per metre run, and the bonus for clearing a stage. */
export const SCORE = { perMeter: 1, stageBonus: 250, escapeBonus: 1000 };

/** A close call: clearing an obstacle while the farmer is nearly on top of the turkey. */
export const NEAR_MISS = {
  /** The farmer must be closer than this many pixels for the bonus to count. */
  gapUnder: 110,
  /** Points for a close call. */
  points: 25,
  /** Extra gap the scare buys back. */
  gapGain: 15,
};

export const DIFFICULTY = {
  easy: { label: 'Easy', speed: 0.85, gap: 1.25, farmer: 0.7, lives: 4 },
  normal: { label: 'Normal', speed: 1, gap: 1, farmer: 1, lives: 3 },
  hard: { label: 'Hard', speed: 1.12, gap: 0.8, farmer: 1.35, lives: 2 },
};

export const PALETTE = {
  text: '#fff7e6',
  muted: '#d8c9a8',
  panel: 'rgba(43, 24, 8, 0.82)',
  panelEdge: '#f2c94c',
  danger: '#e5534b',
  gold: '#f2c94c',
  turkeyBody: '#8a5230',
  turkeyTail: ['#a0522d', '#d2691e', '#e8a33c', '#7a3b12'],
  turkeyHead: '#e8e0d0',
  turkeyWattle: '#e5534b',
  farmerShirt: '#4a6fa5',
  farmerHat: '#c9a227',
  farmerSkin: '#e8b88a',
  knife: '#dfe3e8',
  knifeHandle: '#7a4a26',
  flame: ['#ffb703', '#fb8500', '#ff4800'],
  corn: '#f2c94c',
  cornHusk: '#7fb069',
  hay: '#d9a441',
  hayDark: '#a67c2e',
  fence: '#6b4423',
  oven: '#3a3f4a',
  ovenDoor: '#22242c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'gobble-run.best';
