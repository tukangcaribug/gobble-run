// The farmer: he never stops coming. His `gap` is how far behind the turkey he is, in
// pixels — it closes on its own every second, faster in later stages, and the turkey
// opens it again by eating corn, running clean, or hiding in a haystack while the farmer
// searches the wrong place. When the gap hits zero he grabs the turkey.

import { FARMER, TURKEY } from './config.js';

export const FARMER_WIDTH = 72;

export function createFarmer() {
  return {
    /** Pixels behind the turkey: 0 means he has caught it. */
    gap: FARMER.startGap,
    /** 'chase' while he closes in, 'search' while the turkey hides and he looks around. */
    mode: 'chase',
    /** Seconds of searching left (during which the gap does not close). */
    searchTimer: 0,
  };
}

export function resetFarmer(farmer) {
  farmer.gap = FARMER.startGap;
  farmer.mode = 'chase';
  farmer.searchTimer = 0;
}

/** Where the farmer stands on screen: left of the turkey by the gap (off screen while far). */
export function farmerX(farmer) {
  return TURKEY.x - farmer.gap - FARMER_WIDTH;
}

/**
 * One fixed step. `clean` is true while the turkey runs without a stumble; `hiding` while
 * it sits in a haystack. Returns true when the farmer caught the turkey this step.
 */
export function updateFarmer(farmer, dt, stageIndex, farmerScale, clean, hiding) {
  if (farmer.searchTimer > 0) {
    farmer.searchTimer = Math.max(0, farmer.searchTimer - dt);
    if (farmer.searchTimer === 0) farmer.mode = 'chase';
  }
  if (hiding) {
    farmer.mode = 'search';
    farmer.searchTimer = Math.max(farmer.searchTimer, 0.6);
    farmer.gap += FARMER.hideLoss * dt;
    if (farmer.gap > FARMER.maxGap) farmer.gap = FARMER.maxGap;
    return false;
  }
  if (farmer.mode === 'search') {
    farmer.gap += FARMER.hideLoss * 0.5 * dt;
    if (farmer.gap > FARMER.maxGap) farmer.gap = FARMER.maxGap;
    return false;
  }
  const close = (FARMER.closeRate + FARMER.closePerStage * stageIndex) * farmerScale;
  farmer.gap -= close * dt;
  if (clean) farmer.gap += FARMER.cleanGain * dt;
  if (farmer.gap > FARMER.maxGap) farmer.gap = FARMER.maxGap;
  if (farmer.gap <= 0) {
    farmer.gap = FARMER.caughtGap;
    farmer.mode = 'search';
    farmer.searchTimer = 1.6;
    return true;
  }
  return false;
}
