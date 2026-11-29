// The screenshot scenes behind ?shot=title|chase|kitchen|escaped. Each one plays the real
// rules forward from a fresh world for a fixed stretch, steered by a simple autopilot that
// jumps fences and bales, slides under branches, times the ovens and hides from the farmer
// in haystacks, so the frame is what a real game looks like and the same seed always
// gives the same frame.

import { DIFFICULTY, FIELD, STAGES, STEP, TURKEY } from './config.js';
import { EVENT_OVER, KIND_BALE, KIND_BRANCH, KIND_FENCE, KIND_HAYSTACK, KIND_KNIFE, KIND_OVEN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 5;
const CHASE_LIMIT_SECONDS = 65;
const KITCHEN_SECONDS = 6;
const ESCAPE_LIMIT_SECONDS = 400;

/** How far ahead, in pixels, the autopilot reacts to an obstacle. A jump's air above 70 px
 *  lasts 0.104–0.780 s after take-off, so the jump front is centred in that window for the
 *  current speed; a slide lasts 0.7 s, so the duck front is the last front whose pass still
 *  fits inside one slide. Both shrink as the run slows down. */
function jumpAt(speed) {
  return Math.max(30, 0.442 * speed - 70);
}
function duckAt(speed) {
  return Math.max(30, 0.7 * speed - 148);
}

/**
 * What the autopilot does this step: jump for fences, bales and stuck knives, slide under
 * low branches, duck into a haystack when the farmer is close. An oven has two ways through:
 * pass while the flames are out, or jump at the apex so the turkey's feet stay above the
 * 200 px flame top for the whole flame box — the jump's air above 200 px lasts from 0.238 s
 * to 0.647 s after take-off, and its air above the 106 px oven top from 0.10 s to 0.79 s.
 * Returns { jump, duck } for this step.
 */
export function autopilot(state) {
  const turkey = state.turkey;
  const box = { x: TURKEY.x, y: FIELD.groundY - 56 - turkey.air, width: TURKEY.width, height: 56 };
  let jump = false;
  let duck = false;
  const onGround = turkey.air <= 0;
  // A feather buys one double jump: usable while airborne, once, on the way down.
  const canDouble = turkey.feather && turkey.jumps === 1 && turkey.vy < 0;
  // The world's own speed, so the oven timing below is exact, not an estimate — including
  // the puddle slow, which stretches a pass and can let a flame catch the turkey mid-jump.
  let stageStart = 0;
  for (let index = 0; index < state.stageIndex; index += 1) stageStart += STAGES[index].meters;
  const stage = STAGES[state.stageIndex];
  const progress = Math.min(1, Math.max(0, (state.distance - stageStart) / stage.meters));
  const speed = stage.speed * DIFFICULTY[state.difficultyKey].speed * (1 + 0.08 * progress) * state.slow;

  for (let index = 0; index < state.obstacles.length; index += 1) {
    const item = state.obstacles[index];
    if (!item.active) continue;
    const front = item.x - (TURKEY.x + TURKEY.width);
    if (front < -40 || front > 420) continue;
    if (item.kind === KIND_FENCE || item.kind === KIND_BALE) {
      if ((onGround && front < jumpAt(speed)) || (!onGround && canDouble && front < 150)) jump = true;
    } else if (item.kind === KIND_OVEN) {
      // The flame box spans the oven from 8 px in to 102 px in; the turkey's box crosses it
      // from (front + 8) / speed to (front + 166) / speed after the jump starts.
      const enter = (front + 8) / speed;
      const exit = (front + 166) / speed;
      const phase = (item.flame + enter) % 1.6;
      const offRoute = phase >= 0.7 && phase + (exit - enter) < 1.6;
      // The air above 200 px runs 0.238–0.647 s after take-off; the bounds below keep a
      // small margin for a puddle entered mid-pass.
      const apexRoute = enter >= 0.25 && exit <= 0.63;
      const bodyOk = front / speed >= 0.1 && (front + 174) / speed <= 0.79;
      if (onGround && bodyOk && (offRoute || apexRoute)) jump = true;
      // Mid-jump over a fence, an oven can appear underneath: spend the feather to stay
      // above the flame top instead of descending into it.
      if (!onGround && canDouble && front < 200) jump = true;
    } else if (item.kind === KIND_KNIFE && item.fall === 0) {
      if ((onGround && front < jumpAt(speed)) || (!onGround && canDouble && front < 150)) jump = true;
    } else if (item.kind === KIND_BRANCH) {
      if (onGround && front < duckAt(speed)) duck = true;
    } else if (item.kind === KIND_HAYSTACK) {
      const overlapping = item.x < box.x + box.width && item.x + item.width > box.x;
      if (overlapping && state.farmer.gap < 200) duck = true;
    }
  }
  return { jump, duck };
}

/**
 * Advance the run until the turkey is drawn solidly (a hit's mercy blink hides it every
 * other tenth of a second) or the run ends — a screenshot must never catch the blink.
 */
function settle(world) {
  for (let index = 0; index < 2 / STEP; index += 1) {
    if (world.state.turkey.invulnerable === 0) return;
    const move = autopilot(world.state);
    if (world.step(STEP, move.jump, move.duck, false) & EVENT_OVER) return;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best score
 * to show. Names: title, chase, kitchen, escaped; any other name is the title.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'chase') {
    // Run until the farmer is close enough to be on screen — that is the chase — or the
    // cap, then settle the blink.
    for (let index = 0; index < (CHASE_LIMIT_SECONDS / STEP); index += 1) {
      const move = autopilot(world.state);
      if (world.step(STEP, move.jump, move.duck, false) & EVENT_OVER) break;
      if (world.state.farmer.gap < 200) break;
    }
    settle(world);
    // Frame the farmer fully on screen: the settle steps can push the gap past 200
    // again, leaving him half off the left edge — clamp into the window where he
    // looms visibly, leaning in, without being cut.
    if (world.state.farmer.gap < 120) world.state.farmer.gap = 120;
    if (world.state.farmer.gap > 190) world.state.farmer.gap = 190;
    return { screen: world.state.lives === 0 ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'kitchen') {
    for (let index = 0; index < 9000; index += 1) {
      const move = autopilot(world.state);
      const events = world.step(STEP, move.jump, move.duck, false);
      if (events & EVENT_OVER) break;
      if (world.state.stageIndex === 2 && world.state.stageTime > KITCHEN_SECONDS) break;
    }
    // Do not frame the turkey while it hides inside a haystack: keep running until it
    // is out in the open (or a short cap), so the kitchen shot shows the turkey itself.
    for (let index = 0; index < 4 / STEP; index += 1) {
      if (world.state.turkey.hiding === 0) break;
      const move = autopilot(world.state);
      if (world.step(STEP, move.jump, move.duck, false) & EVENT_OVER) break;
    }
    // Frame a whole oven: keep running (capped) until one sits fully on screen with
    // the turkey out in the open, instead of cramped at the right edge — the kitchen's
    // landmark must read. If none shows in time, the frame stands as it is.
    for (let index = 0; index < 8 / STEP; index += 1) {
      const framed = world.state.turkey.hiding === 0
        && world.state.obstacles.some(
          (item) => item.active && item.kind === KIND_OVEN && item.x > 480 && item.x < 980,
        );
      if (framed || world.state.stageTime > 20) break;
      const move = autopilot(world.state);
      if (world.step(STEP, move.jump, move.duck, false) & EVENT_OVER) break;
    }
    settle(world);
    // Same farmer framing as the chase shot: fully on screen, leaning in.
    if (world.state.farmer.gap < 120) world.state.farmer.gap = 120;
    if (world.state.farmer.gap > 190) world.state.farmer.gap = 190;
    return { screen: world.state.lives === 0 ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'escaped') {
    for (let index = 0; index < (ESCAPE_LIMIT_SECONDS / STEP); index += 1) {
      const move = autopilot(world.state);
      if (world.step(STEP, move.jump, move.duck, false) & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  for (let index = 0; index < (TITLE_SECONDS / STEP); index += 1) world.step(STEP, false, false, true);
  // The farmer looms just behind the turkey on the title screen, so the cover shows
  // the chase itself — not only a text panel — on the panel's open left side.
  world.state.farmer.gap = 140;
  // Nudge the backdrop so the windmill stands left of the panel, next to the turkey,
  // instead of hiding behind the text box.
  world.state.distance = 27;
  return { screen: SCREEN_TITLE, best: 0 };
}
