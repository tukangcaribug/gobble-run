// The turkey itself: run, jump, double jump (with a feather), slide under low branches,
// and hide inside a haystack. Pure physics over a plain state object — no drawing, no
// browser — so the autopilot tests can run it headless in Node.

import { FIELD, TURKEY } from './config.js';

/** A fresh turkey, standing on the ground at the left of the screen, ready to run. */
export function createTurkey() {
  return {
    /** Height of the feet above the ground, in pixels: 0 is on the ground. */
    air: 0,
    /** Vertical speed, pixels per second: positive is up. */
    vy: 0,
    /** Jumps spent since leaving the ground (1 after a jump, 2 after a double jump). */
    jumps: 0,
    /** Seconds of slide left (0 when standing tall). */
    sliding: 0,
    /** Seconds of hiding left (0 when out in the open). */
    hiding: 0,
    /** Seconds of mercy left after a hit (0 when the farmer can grab again). */
    invulnerable: 0,
    /** Seconds of stumble left (0 when running cleanly). */
    stumble: 0,
    /** A feather is held: one double jump is available in the air. */
    feather: false,
    /** Run-cycle phase, for the legs: advances while the turkey runs on the ground. */
    runPhase: 0,
  };
}

export function resetTurkey(turkey) {
  turkey.air = 0;
  turkey.vy = 0;
  turkey.jumps = 0;
  turkey.sliding = 0;
  turkey.hiding = 0;
  turkey.invulnerable = 0;
  turkey.stumble = 0;
  turkey.feather = false;
  turkey.runPhase = 0;
}

export function onGround(turkey) {
  return turkey.air <= 0;
}

/**
 * Try to jump. On the ground it always works; in the air it spends a held feather for a
 * weaker double jump. Returns true when the turkey left (or stayed off) the ground.
 */
export function tryJump(turkey) {
  if (turkey.hiding > 0) return false;
  if (onGround(turkey)) {
    turkey.vy = TURKEY.jumpSpeed;
    turkey.jumps = 1;
    turkey.sliding = 0;
    return true;
  }
  if (turkey.feather && turkey.jumps === 1) {
    turkey.vy = TURKEY.doubleJumpSpeed;
    turkey.jumps = 2;
    turkey.feather = false;
    return true;
  }
  return false;
}

/** Drop into a slide: low enough to pass under a low branch, but no jumping while sliding. */
export function startSlide(turkey) {
  if (onGround(turkey) && turkey.hiding === 0) turkey.sliding = TURKEY.slideTime;
}

/** The turkey's hit box in field coordinates, shorter while sliding. */
export function turkeyBox(turkey) {
  const height = turkey.sliding > 0 ? 30 : TURKEY.height;
  return {
    x: TURKEY.x,
    y: FIELD.groundY - height - turkey.air,
    width: TURKEY.width,
    height,
  };
}

/** One fixed step of physics. `duckHeld` keeps the slide going while the key is down. */
export function updateTurkey(turkey, dt, duckHeld) {
  if (turkey.invulnerable > 0) turkey.invulnerable = Math.max(0, turkey.invulnerable - dt);
  if (turkey.stumble > 0) turkey.stumble = Math.max(0, turkey.stumble - dt);
  if (turkey.hiding > 0) {
    turkey.hiding = Math.max(0, turkey.hiding - dt);
    return;
  }
  if (duckHeld && onGround(turkey)) turkey.sliding = Math.max(turkey.sliding, 0.12);
  else if (turkey.sliding > 0) turkey.sliding = Math.max(0, turkey.sliding - dt);
  if (!onGround(turkey) || turkey.vy !== 0) {
    turkey.vy -= TURKEY.gravity * dt;
    turkey.air += turkey.vy * dt;
    if (turkey.air <= 0) {
      turkey.air = 0;
      turkey.vy = 0;
      turkey.jumps = 0;
    }
  }
  if (onGround(turkey) && turkey.stumble === 0) turkey.runPhase += dt * 11;
}
