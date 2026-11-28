// The game's rules and state, with no drawing and no browser in it: the turkey, the
// farmer, the scrolling farmyard, the obstacles, the corn, the falling knives and the
// kitchen ovens. step() advances one fixed step and returns what happened as bit flags,
// so the caller can react (sounds, announcements) without the world knowing about
// screens or sound. The pools are allocated once, at boot; nothing allocates in step().

import { CORN, DIFFICULTY, ESCAPE_METERS, FARMER, FEATHER, FIELD, NEAR_MISS, OBSTACLE, SCORE, STAGES, TURKEY } from './config.js';
import { createTurkey, resetTurkey, tryJump, startSlide, updateTurkey, turkeyBox, onGround } from './turkey.js';
import { createFarmer, resetFarmer, updateFarmer } from './farmer.js';
import { roll } from './random.js';

export const KIND_FENCE = 0;
export const KIND_BALE = 1;
export const KIND_BRANCH = 2;
export const KIND_PUDDLE = 3;
export const KIND_HAYSTACK = 4;
export const KIND_OVEN = 5;
export const KIND_KNIFE = 6;
export const KIND_CORN = 7;
export const KIND_GOLD = 8;
export const KIND_FEATHER = 9;

export const EVENT_CORN = 1;
export const EVENT_GOLD = 2;
export const EVENT_FEATHER = 4;
export const EVENT_STUMBLE = 8;
export const EVENT_HIT = 16;
export const EVENT_CAUGHT = 32;
export const EVENT_STAGE = 64;
export const EVENT_ESCAPED = 128;
export const EVENT_OVER = 256;
/** A close call: the turkey cleared an obstacle with the farmer nearly on top of it. */
export const EVENT_NEAR_MISS = 512;

/** Pixels of scrolling per metre of running. */
const PX_PER_METER = 25;

const OBSTACLE_POOL = 48;
const PICKUP_POOL = 40;

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function stageIndexFor(distance) {
  let total = 0;
  for (let index = 0; index < STAGES.length; index += 1) {
    total += STAGES[index].meters;
    if (distance < total) return index;
  }
  return STAGES.length - 1;
}

export function createWorld(random, difficultyKey) {
  const difficulty = DIFFICULTY[difficultyKey] ?? DIFFICULTY.normal;
  const turkey = createTurkey();
  const farmer = createFarmer();
  const obstacles = [];
  for (let i = 0; i < OBSTACLE_POOL; i += 1) {
    obstacles.push({ active: false, kind: KIND_FENCE, x: 0, y: 0, width: 0, height: 0, passed: false, flame: 0, flameOn: false, fall: 0 });
  }
  const pickups = [];
  for (let i = 0; i < PICKUP_POOL; i += 1) {
    pickups.push({ active: false, kind: KIND_CORN, x: 0, y: 0, width: 0, height: 0 });
  }
  // Floating score popups (close calls): a fixed pool, nothing allocates in step().
  const floaters = [];
  for (let i = 0; i < 6; i += 1) {
    floaters.push({ active: false, x: 0, y: 0, text: '', ttl: 0, maxTtl: 1.1 });
  }
  const state = {
    turkey,
    farmer,
    obstacles,
    pickups,
    floaters,
    distance: 0,
    score: 0,
    lives: difficulty.lives,
    maxLives: difficulty.lives,
    stageIndex: 0,
    stageTime: 0,
    elapsed: 0,
    cleanTime: 0,
    speed: 0,
    escaped: false,
    over: false,
    stageBanner: 0,
    shake: 0,
    slow: 1,
    spawnTimer: 1.2,
    knifeTimer: 3.5,
    cornTimer: 1.0,
    goldTimer: 9,
    featherTimer: 18,
    difficultyKey,
  };

  function reset() {
    resetTurkey(turkey);
    resetFarmer(farmer);
    for (const item of obstacles) item.active = false;
    for (const item of pickups) item.active = false;
    for (const floater of floaters) floater.active = false;
    state.distance = 0;
    state.score = 0;
    state.lives = difficulty.lives;
    state.maxLives = difficulty.lives;
    state.stageIndex = 0;
    state.stageTime = 0;
    state.elapsed = 0;
    state.cleanTime = 0;
    state.speed = 0;
    state.escaped = false;
    state.over = false;
    state.stageBanner = 0;
    state.shake = 0;
    state.slow = 1;
    state.spawnTimer = 1.2;
    state.knifeTimer = 3.5;
    state.cornTimer = 1.0;
    state.goldTimer = 9;
    state.featherTimer = 18;
  }

  function freeObstacle() {
    for (let i = 0; i < obstacles.length; i += 1) if (!obstacles[i].active) return obstacles[i];
    return null;
  }

  function freePickup() {
    for (let i = 0; i < pickups.length; i += 1) if (!pickups[i].active) return pickups[i];
    return null;
  }

  function spawnFloater(x, y, text) {
    for (let i = 0; i < floaters.length; i += 1) {
      if (floaters[i].active) continue;
      floaters[i].active = true;
      floaters[i].x = x;
      floaters[i].y = y;
      floaters[i].text = text;
      floaters[i].ttl = floaters[i].maxTtl;
      return;
    }
  }

  /**
   * An obstacle just went past the turkey: +2 as always, and a close-call bonus when
   * the farmer was nearly on top of the turkey — points, gap back, and a popup.
   * Returns true when it was a close call.
   */
  function markPassed(item) {
    if (item.passed || item.x + item.width >= TURKEY.x) return false;
    item.passed = true;
    state.score += 2;
    if (farmer.gap < NEAR_MISS.gapUnder) {
      state.score += NEAR_MISS.points;
      farmer.gap = Math.min(FARMER.maxGap, farmer.gap + NEAR_MISS.gapGain);
      spawnFloater(TURKEY.x + 40, FIELD.groundY - 150, `CLOSE! +${NEAR_MISS.points}`);
      return true;
    }
    return false;
  }

  function spawnObstacle(x) {
    const item = freeObstacle();
    if (item === null) return;
    const stage = STAGES[state.stageIndex];
    const rollValue = random();
    let kind = KIND_FENCE;
    let sizeKey = 'fence';
    if (stage.ovenChance > 0 && rollValue < stage.ovenChance) {
      kind = KIND_OVEN;
      sizeKey = 'oven';
    } else if (rollValue < stage.ovenChance + 0.16) {
      kind = KIND_HAYSTACK;
      sizeKey = 'haystack';
    } else if (rollValue < stage.ovenChance + 0.34) {
      kind = KIND_BRANCH;
      sizeKey = 'branch';
    } else if (rollValue < stage.ovenChance + 0.48) {
      kind = KIND_PUDDLE;
      sizeKey = 'puddle';
    } else if (rollValue < stage.ovenChance + 0.72) {
      kind = KIND_BALE;
      sizeKey = 'bale';
    }
    const size = OBSTACLE[sizeKey];
    item.active = true;
    item.kind = kind;
    item.width = size.width;
    item.height = size.height;
    item.x = x;
    item.y = kind === KIND_BRANCH ? FIELD.groundY - OBSTACLE.branch.hangY - size.height : FIELD.groundY - size.height;
    item.passed = false;
    item.flame = random() * 1.6;
    item.flameOn = false;
    item.fall = 0;
  }

  function spawnKnife() {
    const item = freeObstacle();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_KNIFE;
    item.width = 26;
    item.height = 64;
    // Spawned far enough right that a knife either passes overhead while still high or
    // has already stuck in the ground (and become a jumpable spike) by the time it reaches
    // the turkey: a falling knife the turkey cannot dodge would be unfair.
    item.x = roll(random, 760, FIELD.width - 60);
    item.y = -item.height;
    item.passed = false;
    item.flame = 0;
    item.flameOn = false;
    // Fast enough that a knife either passes overhead while still high or has already
    // stuck in the ground (and become a jumpable spike) by the time it reaches the turkey:
    // a falling knife the turkey cannot dodge would be unfair.
    item.fall = 900 + random() * 200;
  }

  function spawnCornArc(x, golden) {
    for (let i = 0; i < 3; i += 1) {
      const item = freePickup();
      if (item === null) return;
      item.active = true;
      item.kind = golden ? KIND_GOLD : KIND_CORN;
      item.width = CORN.size;
      item.height = CORN.size;
      item.x = x + i * 44;
      item.y = FIELD.groundY - CORN.size - 26 - (i === 1 ? 74 : 0);
    }
  }

  function spawnFeather(x) {
    const item = freePickup();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_FEATHER;
    item.width = 30;
    item.height = 30;
    item.x = x;
    item.y = FIELD.groundY - 150;
  }

  function stageProgress() {
    let start = 0;
    for (let i = 0; i < state.stageIndex; i += 1) start += STAGES[i].meters;
    return Math.min(1, Math.max(0, (state.distance - start) / STAGES[state.stageIndex].meters));
  }

  function currentSpeed() {
    const stage = STAGES[state.stageIndex];
    return stage.speed * difficulty.speed * (1 + 0.08 * stageProgress());
  }

  function loseLife(events) {
    state.lives -= 1;
    turkey.invulnerable = TURKEY.invulnerable;
    state.shake = 0.35;
    state.cleanTime = 0;
    if (state.lives <= 0) {
      state.over = true;
      return events | EVENT_OVER;
    }
    return events;
  }

  /**
   * One fixed step. `jump` is a fresh press, `duckHeld` the held duck key. With `harmless`
   * set (the title screen's backdrop) the farm scrolls but nothing can hurt the turkey and
   * nothing scores. Returns what happened as EVENT_* flags.
   */
  function step(dt, jump, duckHeld, harmless) {
    let events = 0;
    if (state.over || state.escaped) return events;
    state.elapsed += dt;

    if (jump) tryJump(turkey);
    if (duckHeld) startSlide(turkey);

    const hiding = turkey.hiding > 0;
    const speed = hiding ? 0 : currentSpeed() * state.slow;
    state.speed = speed;
    state.distance += (speed * dt) / PX_PER_METER;
    state.score += ((speed * dt) / PX_PER_METER) * SCORE.perMeter;

    const nextStage = stageIndexFor(state.distance);
    if (nextStage !== state.stageIndex) {
      state.stageIndex = nextStage;
      state.stageTime = 0;
      state.stageBanner = 2.4;
      state.score += SCORE.stageBonus;
      events |= EVENT_STAGE;
    }
    state.stageTime += dt;

    if (state.distance >= ESCAPE_METERS) {
      state.escaped = true;
      state.score += SCORE.escapeBonus;
      state.over = true;
      return events | EVENT_ESCAPED | EVENT_OVER;
    }

    updateTurkey(turkey, dt, duckHeld && !hiding);
    if (turkey.stumble === 0 && !hiding) state.cleanTime += dt;
    else state.cleanTime = 0;

    if (!harmless) {
      const caught = updateFarmer(farmer, dt, state.stageIndex, difficulty.farmer, state.cleanTime > 2, hiding);
      if (caught && turkey.invulnerable === 0) {
        events |= EVENT_CAUGHT;
        events = loseLife(events);
        if (state.over) return events;
      }
    }

    // Spawn the next obstacle, knife, corn and feather on their own timers.
    const stage = STAGES[state.stageIndex];
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnObstacle(FIELD.width + 40 + random() * 120);
      // At least a second between obstacles: a jump lasts 0.88 s, so anything tighter
      // leaves no landing between two obstacles and the second one is unavoidable.
      state.spawnTimer = Math.max(1.0, stage.obstacleGap * difficulty.gap * roll(random, 0.75, 1.25));
    }
    if (stage.knifeChance > 0) {
      state.knifeTimer -= dt;
      if (state.knifeTimer <= 0) {
        if (random() < stage.knifeChance + 0.25) spawnKnife();
        state.knifeTimer = roll(random, 1.6, 2.6);
      }
    }
    state.cornTimer -= dt;
    if (state.cornTimer <= 0) {
      spawnCornArc(FIELD.width + 60 + random() * 160, false);
      state.cornTimer = roll(random, 1.4, 2.4);
    }
    state.goldTimer -= dt;
    if (state.goldTimer <= 0) {
      spawnCornArc(FIELD.width + 80, true);
      state.goldTimer = roll(random, 8, 12);
    }
    state.featherTimer -= dt;
    if (state.featherTimer <= 0) {
      spawnFeather(FIELD.width + 100);
      state.featherTimer = roll(random, 16, 24);
    }

    const box = turkeyBox(turkey);
    let inPuddle = false;
    let inHay = false;

    for (let i = 0; i < obstacles.length; i += 1) {
      const item = obstacles[i];
      if (!item.active) continue;
      if (item.kind === KIND_KNIFE) {
        if (item.fall > 0) {
          item.y += item.fall * dt;
          item.x -= speed * dt;
          if (item.y + item.height >= FIELD.groundY) {
            // The knife sticks in the ground and stays a jumpable spike for a while.
            item.y = FIELD.groundY - item.height;
            item.fall = 0;
            item.flame = 2.5;
          }
        } else {
          item.x -= speed * dt;
          item.flame -= dt;
          if (item.flame <= 0 || item.x + item.width < -60) {
            item.active = false;
            continue;
          }
        }
      } else {
        item.x -= speed * dt;
        if (item.kind === KIND_OVEN) {
          item.flame += dt;
          item.flameOn = (item.flame % 1.6) < 0.7;
        }
        if (item.x + item.width < -60) {
          item.active = false;
          continue;
        }
      }
      if (harmless || hiding) continue;
      if (item.kind === KIND_PUDDLE) {
        if (overlaps(box, item)) inPuddle = true;
        continue;
      }
      if (item.kind === KIND_HAYSTACK) {
        if (overlaps(box, item)) inHay = true;
        continue;
      }
      if (item.kind === KIND_OVEN) {
        // The flame box reaches 80 px above the oven, 200 px above the ground. A jump's
        // 245 px apex clears it at the peak of a well-timed jump, so a lit oven has two
        // ways through: pass while the flames are out, or jump the apex. Running into the
        // oven body is a stumble, like a fence.
        const flameBox = { x: item.x + 8, y: item.y - 80, width: item.width - 16, height: 80 };
        if (item.flameOn && overlaps(box, flameBox) && turkey.invulnerable === 0) {
          farmer.gap = Math.max(0, farmer.gap - FARMER.hitCost);
          events |= EVENT_HIT;
          events = loseLife(events);
          if (state.over) return events;
          continue;
        }
        if (markPassed(item)) events |= EVENT_NEAR_MISS;
        if (!overlaps(box, item)) continue;
        if (box.y + box.height <= item.y + 14) continue;
        item.active = false;
        item.passed = true;
        turkey.stumble = 0.5;
        farmer.gap = Math.max(0, farmer.gap - FARMER.stumbleCost);
        state.cleanTime = 0;
        events |= EVENT_STUMBLE;
        continue;
      }
      if (item.kind === KIND_KNIFE) {
        if (item.fall === 0) {
          // Stuck in the ground: a spike to jump, like a fence.
          if (markPassed(item)) events |= EVENT_NEAR_MISS;
          if (!overlaps(box, item)) continue;
          if (box.y + box.height <= item.y + 14) continue;
          item.active = false;
          item.passed = true;
          turkey.stumble = 0.5;
          farmer.gap = Math.max(0, farmer.gap - FARMER.stumbleCost);
          state.cleanTime = 0;
          events |= EVENT_STUMBLE;
          continue;
        }
        if (overlaps(box, item) && turkey.invulnerable === 0) {
          item.active = false;
          farmer.gap = Math.max(0, farmer.gap - FARMER.hitCost);
          events |= EVENT_HIT;
          events = loseLife(events);
          if (state.over) return events;
        }
        continue;
      }
      // Fence, bale, branch: jump over, slide under, or stumble.
      if (markPassed(item)) events |= EVENT_NEAR_MISS;
      if (!overlaps(box, item)) continue;
      if (item.kind === KIND_BRANCH) {
        if (turkey.sliding > 0) continue;
      } else if (box.y + box.height <= item.y + 14) {
        continue;
      }
      item.active = false;
      item.passed = true;
      turkey.stumble = 0.5;
      farmer.gap = Math.max(0, farmer.gap - FARMER.stumbleCost);
      state.cleanTime = 0;
      events |= EVENT_STUMBLE;
    }

    // A puddle slows the run from the next step; a haystack hides the turkey when it ducks inside it.
    state.slow = inPuddle ? 0.6 : 1;
    if (inHay && duckHeld && turkey.hiding === 0 && onGround(turkey)) {
      turkey.hiding = TURKEY.hideTime;
      turkey.sliding = 0;
    }

    for (let i = 0; i < pickups.length; i += 1) {
      const item = pickups[i];
      if (!item.active) continue;
      item.x -= speed * dt;
      if (item.x + item.width < -40) {
        item.active = false;
        continue;
      }
      if (harmless || hiding) continue;
      if (!overlaps(box, item)) continue;
      item.active = false;
      if (item.kind === KIND_CORN) {
        state.score += CORN.points;
        farmer.gap += FARMER.cornGain;
        events |= EVENT_CORN;
      } else if (item.kind === KIND_GOLD) {
        state.score += CORN.goldPoints;
        farmer.gap += FARMER.goldGain;
        events |= EVENT_GOLD;
      } else {
        state.score += FEATHER.points;
        turkey.feather = true;
        events |= EVENT_FEATHER;
      }
    }

    if (state.stageBanner > 0) state.stageBanner = Math.max(0, state.stageBanner - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    for (let i = 0; i < floaters.length; i += 1) {
      if (!floaters[i].active) continue;
      floaters[i].ttl -= dt;
      if (floaters[i].ttl <= 0) floaters[i].active = false;
    }
    return events;
  }

  reset();
  return { state, reset, step, stageProgress };
}
