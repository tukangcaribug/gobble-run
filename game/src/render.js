// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Flat autumn shapes for the turkey, the farmer, the farm and the kitchen, canvas
// text for the HUD and the panels. Numbers are rebuilt only when they change, so a frame
// allocates nothing.

import { DIFFICULTY, ESCAPE_METERS, FARMER, FIELD, FONT, PALETTE, STAGES, TURKEY } from './config.js';
import { FARMER_WIDTH } from './farmer.js';
import { farmerX } from './farmer.js';
import { KIND_BALE, KIND_BRANCH, KIND_CORN, KIND_FEATHER, KIND_FENCE, KIND_GOLD, KIND_HAYSTACK, KIND_KNIFE, KIND_OVEN, KIND_PUDDLE, stageIndexFor } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 130, line: 34, bottom: 64 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

/** A deterministic wobble for a decoration at world position `seed`: same every frame. */
function hash(seed) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score ');
  const distanceLabel = cachedLabel('');
  const bestLabel = cachedLabel('Best ');
  const finalLabel = cachedLabel('Score ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline ?? 'alphabetic';
    context.fillText(value, x, y);
  }

  function panel(title, lines, prompt, accent, panelX) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = panelX ?? (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = accent ?? PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL.width, height);
    text(title, x + PANEL.width / 2, y + 76, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], x + PANEL.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, x + PANEL.width / 2, y + height - 34, 23, PALETTE.gold, 'center');
  }

  function drawHeart(x, y, size, filled) {
    context.fillStyle = filled ? PALETTE.danger : 'rgba(255,255,255,0.18)';
    context.beginPath();
    context.moveTo(x, y + size * 0.35);
    context.bezierCurveTo(x - size * 0.55, y - size * 0.25, x - size * 0.2, y - size * 0.7, x, y - size * 0.2);
    context.bezierCurveTo(x + size * 0.2, y - size * 0.7, x + size * 0.55, y - size * 0.25, x, y + size * 0.35);
    context.fill();
  }

  /** The turkey: a brown body under a fan of tail feathers, a pale head, a red wattle,
   *  legs that run. Drawn 1.45x over its physics box around its feet, so it reads as the
   *  hero of the frame; squash & stretch follows the jump, and dust kicks up as it runs.
   *  `drawX`/`drawFeet`/`drawScale` override where and how big, for the escape celebration. */
  function drawTurkey(turkey, sliding, drawX, drawFeet, drawScale) {
    const cx = drawX ?? TURKEY.x + 32;
    const feet = drawFeet ?? FIELD.groundY - turkey.air;
    const scale = drawScale ?? TURKEY.drawScale;
    // Ground shadow: shrinks and fades as the turkey climbs.
    const airFactor = Math.max(0, 1 - turkey.air / 420);
    context.fillStyle = `rgba(0,0,0,${(0.32 * airFactor).toFixed(3)})`;
    context.beginPath();
    context.ellipse(cx, FIELD.groundY + 6, 44 * airFactor + 8, 6, 0, 0, Math.PI * 2);
    context.fill();
    // Dust puffs behind the feet while running on the ground.
    if (turkey.air <= 0 && turkey.stumble === 0) {
      for (let i = 0; i < 2; i += 1) {
        const phase = (turkey.runPhase * 0.9 + i * 0.5) % 1;
        context.fillStyle = `rgba(214, 196, 160, ${(0.28 * (1 - phase)).toFixed(3)})`;
        context.beginPath();
        context.arc(cx - 34 - phase * 46, feet - 4 - phase * 10, 4 + phase * 5, 0, Math.PI * 2);
        context.fill();
      }
    }
    // Squash & stretch: stretched while moving fast up or down, squashed while sliding.
    const stretch = sliding ? 0.86 : 1 + Math.min(0.14, Math.abs(turkey.vy) / 8200);
    const squash = sliding ? 1.12 : 1 / Math.sqrt(stretch);
    context.save();
    context.translate(cx, feet);
    context.scale(scale * squash, scale * stretch);
    context.translate(-cx, -feet);
    const bodyY = feet - (sliding ? 22 : 34);
    const legSwing = Math.sin(turkey.runPhase) * (sliding ? 0 : 9);
    // Tail fan, behind the body.
    for (let index = 0; index < 4; index += 1) {
      context.fillStyle = PALETTE.turkeyTail[index];
      context.beginPath();
      context.arc(cx - 14, bodyY + 4, 34 - index * 6, Math.PI * 0.95, Math.PI * 2.05);
      context.fill();
    }
    // Legs.
    context.strokeStyle = '#e8a33c';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(cx - 8, feet - 12);
    context.lineTo(cx - 8 + legSwing, feet);
    context.moveTo(cx + 8, feet - 12);
    context.lineTo(cx + 8 - legSwing, feet);
    context.stroke();
    // Body.
    context.fillStyle = PALETTE.turkeyBody;
    context.beginPath();
    context.ellipse(cx, bodyY, sliding ? 34 : 28, sliding ? 16 : 24, 0, 0, Math.PI * 2);
    context.fill();
    // Wing.
    context.fillStyle = '#6b3a1f';
    context.beginPath();
    context.ellipse(cx - 4, bodyY + 2, 16, 10, -0.3, 0, Math.PI * 2);
    context.fill();
    // Head and beak.
    context.fillStyle = PALETTE.turkeyHead;
    context.beginPath();
    context.arc(cx + 22, bodyY - 22, 11, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#e8a33c';
    context.beginPath();
    context.moveTo(cx + 30, bodyY - 24);
    context.lineTo(cx + 42, bodyY - 20);
    context.lineTo(cx + 30, bodyY - 17);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.turkeyWattle;
    context.fillRect(cx + 26, bodyY - 14, 6, 11);
    context.fillStyle = '#222';
    context.beginPath();
    context.arc(cx + 25, bodyY - 25, 2, 0, Math.PI * 2);
    context.fill();
    if (turkey.feather) {
      context.fillStyle = '#fff';
      context.beginPath();
      context.ellipse(cx - 26, bodyY - 30, 5, 12, 0.5, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  /** The farmer: blue overalls, straw hat, beard, and arms pumping as he runs. Drawn
   *  1.35x over his physics box so he looms; when he is close he leans forward, arms
   *  reaching for the turkey, and a red "!" warns above his hat. */
  function drawFarmer(farmer, time) {
    const x = farmerX(farmer);
    if (x + FARMER_WIDTH < -20) return;
    const feet = FIELD.groundY;
    const close = farmer.gap < FARMER.warnGap;
    const veryClose = farmer.gap < 70;
    // Ground shadow, planted under his feet.
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(x + 36, FIELD.groundY + 6, 40, 6, 0, 0, Math.PI * 2);
    context.fill();
    context.save();
    context.translate(x + 36, feet);
    if (close) context.rotate(0.07);
    context.scale(FARMER.drawScale, FARMER.drawScale);
    context.translate(-(x + 36), -feet);
    const swing = Math.sin(time * 11) * 10;
    const reach = close ? 14 : 0;
    // Legs.
    context.strokeStyle = '#2c4a73';
    context.lineWidth = 7;
    context.beginPath();
    context.moveTo(x + 28, feet - 34);
    context.lineTo(x + 28 + swing, feet);
    context.moveTo(x + 44, feet - 34);
    context.lineTo(x + 44 - swing, feet);
    context.stroke();
    // Overalls.
    context.fillStyle = FARMER.shirt;
    context.fillRect(x + 18, feet - 78, 36, 46);
    context.fillStyle = '#3a5a80';
    context.fillRect(x + 18, feet - 78, 36, 12);
    // Arms reaching forward (further when close).
    context.strokeStyle = PALETTE.farmerSkin;
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(x + 48, feet - 66);
    context.lineTo(x + 66 + reach, feet - 56 + swing * 0.4);
    context.moveTo(x + 48, feet - 56);
    context.lineTo(x + 64 + reach, feet - 44 - swing * 0.4);
    context.stroke();
    // Head, beard, hat.
    context.fillStyle = PALETTE.farmerSkin;
    context.beginPath();
    context.arc(x + 36, feet - 88, 13, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#e8e0d0';
    context.beginPath();
    context.arc(x + 38, feet - 78, 9, 0, Math.PI);
    context.fill();
    context.fillStyle = PALETTE.farmerHat;
    context.fillRect(x + 18, feet - 100, 38, 6);
    context.fillRect(x + 26, feet - 112, 22, 13);
    if (farmer.mode === 'search') {
      text('?', x + 36, feet - 128, 30, PALETTE.gold, 'center');
    }
    context.restore();
    if (veryClose && Math.floor(time * 4) % 2 === 0) {
      text('!', x + 36, feet - 132, 34, PALETTE.danger, 'center');
    }
  }

  function drawFence(item) {
    context.fillStyle = PALETTE.fence;
    context.fillRect(item.x, item.y, 6, item.height);
    context.fillRect(item.x + item.width - 6, item.y, 6, item.height);
    context.fillRect(item.x, item.y + 12, item.width, 8);
    context.fillRect(item.x, item.y + 38, item.width, 8);
    context.fillRect(item.x, item.y + 62, item.width, 8);
  }

  function drawBale(item) {
    context.fillStyle = PALETTE.hay;
    context.beginPath();
    context.arc(item.x + item.width / 2, item.y + item.height / 2, item.width / 2, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.hayDark;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(item.x + item.width / 2, item.y + item.height / 2, item.width / 2 - 8, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.arc(item.x + item.width / 2, item.y + item.height / 2, item.width / 2 - 18, 0, Math.PI * 2);
    context.stroke();
  }

  function drawBranch(item) {
    context.strokeStyle = '#5a3a1a';
    context.lineWidth = 10;
    context.beginPath();
    context.moveTo(item.x - 10, item.y - 6);
    context.lineTo(item.x + item.width + 10, item.y - 6);
    context.stroke();
    context.fillStyle = '#7fb069';
    for (let i = 0; i < 5; i += 1) {
      context.beginPath();
      context.arc(item.x + 12 + i * 18, item.y + 8, 12, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPuddle(item) {
    context.fillStyle = 'rgba(90, 160, 220, 0.75)';
    context.beginPath();
    context.ellipse(item.x + item.width / 2, item.y + item.height / 2, item.width / 2, item.height / 2, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.35)';
    context.beginPath();
    context.ellipse(item.x + item.width / 2 - 14, item.y + item.height / 2 - 2, 18, 3, 0, 0, Math.PI * 2);
    context.fill();
  }

  /** A haystack: a triangle of hay. When the turkey hides inside it rustles — it wobbles,
   *  feathers poke out of the top, and a small HIDING note shows — so the turkey's
   *  presence still reads while it is hidden. The "hold down" hint lives in the HUD. */
  function drawHaystack(item, time, rustling) {
    const wobble = rustling ? Math.sin(time * 18) * 3 : 0;
    context.fillStyle = PALETTE.hay;
    context.beginPath();
    context.moveTo(item.x + wobble, item.y + item.height);
    context.lineTo(item.x + item.width / 2 + wobble, item.y);
    context.lineTo(item.x + item.width + wobble, item.y + item.height);
    context.closePath();
    context.fill();
    context.strokeStyle = PALETTE.hayDark;
    context.lineWidth = 2;
    for (let i = 1; i < 4; i += 1) {
      context.beginPath();
      context.moveTo(item.x + (item.width / 4) * i, item.y + item.height * 0.3);
      context.lineTo(item.x + (item.width / 4) * i - 8, item.y + item.height - 6);
      context.stroke();
    }
    if (rustling) {
      // Feathers poking out of the top while the turkey hides inside.
      context.fillStyle = '#fff';
      for (let i = 0; i < 3; i += 1) {
        context.beginPath();
        context.ellipse(item.x + item.width / 2 - 14 + i * 14, item.y - 6 + (i % 2) * 4, 4, 9, (i - 1) * 0.4, 0, Math.PI * 2);
        context.fill();
      }
      text('HIDING...', item.x + item.width / 2, item.y - 24, 17, PALETTE.text, 'center');
    }
  }

  function drawOven(item, time) {
    context.fillStyle = PALETTE.oven;
    context.fillRect(item.x, item.y, item.width, item.height);
    context.fillStyle = PALETTE.ovenDoor;
    context.fillRect(item.x + 12, item.y + 26, item.width - 24, 56);
    context.fillStyle = '#888';
    context.fillRect(item.x + 12, item.y + 8, item.width - 24, 8);
    if (item.flameOn) {
      for (let i = 0; i < 3; i += 1) {
        const wobble = Math.sin(time * 14 + i * 2) * 6;
        context.fillStyle = PALETTE.flame[i];
        context.beginPath();
        context.moveTo(item.x + 16 + i * 26 + wobble, item.y + 26);
        context.lineTo(item.x + 30 + i * 26 + wobble, item.y - 76 - i * 4);
        context.lineTo(item.x + 44 + i * 26 + wobble, item.y + 26);
        context.closePath();
        context.fill();
      }
      text('HOT!', item.x + item.width / 2, item.y - 92, 20, PALETTE.danger, 'center');
    } else {
      text('...', item.x + item.width / 2, item.y - 14, 18, PALETTE.muted, 'center');
    }
  }

  function drawKnife(item) {
    // Shadow on the ground first, so the fall is telegraphed.
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(item.x + item.width / 2, FIELD.groundY + 4, 20, 5, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.knifeHandle;
    context.fillRect(item.x + item.width * 0.4, item.y, item.width * 0.2, item.height * 0.32);
    context.fillStyle = PALETTE.knife;
    context.beginPath();
    context.moveTo(item.x, item.y + item.height * 0.32);
    context.lineTo(item.x + item.width, item.y + item.height * 0.32);
    context.lineTo(item.x + item.width / 2, item.y + item.height);
    context.closePath();
    context.fill();
  }

  function drawCorn(item, gold) {
    if (gold) {
      context.fillStyle = 'rgba(242, 201, 76, 0.3)';
      context.beginPath();
      context.arc(item.x + item.width / 2, item.y + item.height / 2, 26, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = PALETTE.cornHusk;
    context.beginPath();
    context.moveTo(item.x + 2, item.y + item.height);
    context.lineTo(item.x + item.width / 2, item.y + item.height * 0.4);
    context.lineTo(item.x + item.width - 2, item.y + item.height);
    context.closePath();
    context.fill();
    context.fillStyle = gold ? '#ffd94d' : PALETTE.corn;
    context.beginPath();
    context.ellipse(item.x + item.width / 2, item.y + item.height / 2 - 2, 8, 12, 0, 0, Math.PI * 2);
    context.fill();
  }

  function drawFeather(item) {
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.ellipse(item.x + 15, item.y + 15, 6, 13, 0.5, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#c9d2e3';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(item.x + 15, item.y + 2);
    context.lineTo(item.x + 15, item.y + 28);
    context.stroke();
  }

  /** One unmistakable landmark per stage, parallaxed with the run, so each stage reads
   *  at a glance: a windmill on the farm, a scarecrow in the corn, a glowing oven and
   *  hanging pots in the kitchen. */
  function drawLandmarks(state, time) {
    if (state.stageIndex === 0) {
      // Windmill: tapered tower and four blades turning slowly.
      const mx = ((1050 - state.distance * 22) % 1600 + 1600) % 1600 - 160;
      context.fillStyle = '#e8dcc0';
      context.beginPath();
      context.moveTo(mx - 26, FIELD.groundY);
      context.lineTo(mx - 14, FIELD.groundY - 190);
      context.lineTo(mx + 14, FIELD.groundY - 190);
      context.lineTo(mx + 26, FIELD.groundY);
      context.closePath();
      context.fill();
      context.fillStyle = '#a63d2f';
      context.beginPath();
      context.moveTo(mx - 18, FIELD.groundY - 190);
      context.lineTo(mx, FIELD.groundY - 222);
      context.lineTo(mx + 18, FIELD.groundY - 190);
      context.closePath();
      context.fill();
      context.strokeStyle = '#5a3a1a';
      context.lineWidth = 5;
      for (let i = 0; i < 4; i += 1) {
        const angle = time * 0.5 + (i * Math.PI) / 2;
        context.beginPath();
        context.moveTo(mx, FIELD.groundY - 196);
        context.lineTo(mx + Math.cos(angle) * 52, FIELD.groundY - 196 + Math.sin(angle) * 52);
        context.stroke();
      }
      // Fence line along the mid-ground.
      context.strokeStyle = '#6b4423';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(0, FIELD.groundY - 46);
      context.lineTo(FIELD.width, FIELD.groundY - 46);
      context.stroke();
      for (let fx = 40; fx < FIELD.width; fx += 130) {
        context.fillStyle = '#6b4423';
        context.fillRect(fx, FIELD.groundY - 64, 8, 64);
      }
    } else if (state.stageIndex === 1) {
      // Scarecrow on a cross, mid-distance, with a straw hat.
      const sx = ((700 - state.distance * 26) % 1600 + 1600) % 1600 - 160;
      context.strokeStyle = '#5a3a1a';
      context.lineWidth = 6;
      context.beginPath();
      context.moveTo(sx, FIELD.groundY - 30);
      context.lineTo(sx, FIELD.groundY - 140);
      context.moveTo(sx - 34, FIELD.groundY - 112);
      context.lineTo(sx + 34, FIELD.groundY - 112);
      context.stroke();
      context.fillStyle = '#4a6fa5';
      context.fillRect(sx - 22, FIELD.groundY - 112, 44, 44);
      context.fillStyle = '#e8b88a';
      context.beginPath();
      context.arc(sx, FIELD.groundY - 122, 12, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#c9a227';
      context.fillRect(sx - 18, FIELD.groundY - 138, 36, 5);
      context.fillRect(sx - 9, FIELD.groundY - 150, 18, 13);
      // Tall corn stalks framing both edges, darker and closer than the field.
      context.fillStyle = '#4d7c3a';
      for (const baseX of [-10, FIELD.width - 26]) {
        for (let i = 0; i < 3; i += 1) {
          const stalkX = baseX + i * 22;
          context.fillRect(stalkX, FIELD.groundY - 210, 10, 210);
          context.beginPath();
          context.ellipse(stalkX + 5, FIELD.groundY - 150, 16, 34, 0.3, 0, Math.PI * 2);
          context.fill();
        }
      }
    } else {
      // Kitchen: a big oven silhouette glowing in the back, hanging pots overhead,
      // and a checkered floor band along the ground.
      const ox = ((820 - state.distance * 20) % 1600 + 1600) % 1600 - 160;
      context.fillStyle = '#23232e';
      context.fillRect(ox, FIELD.groundY - 150, 170, 150);
      const glow = context.createRadialGradient(ox + 85, FIELD.groundY - 75, 8, ox + 85, FIELD.groundY - 75, 110);
      glow.addColorStop(0, 'rgba(251, 133, 0, 0.55)');
      glow.addColorStop(1, 'rgba(251, 133, 0, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(ox + 85, FIELD.groundY - 75, 110, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#fb8500';
      context.fillRect(ox + 55, FIELD.groundY - 100, 60, 50);
      // Hanging pots on lines from the top of the frame.
      context.strokeStyle = '#3a3f4a';
      context.lineWidth = 3;
      for (let i = 0; i < 3; i += 1) {
        const px = 240 + i * 380;
        context.beginPath();
        context.moveTo(px, 0);
        context.lineTo(px, 64);
        context.stroke();
        context.fillStyle = '#2c2f38';
        context.beginPath();
        context.arc(px, 82, 24, 0, Math.PI);
        context.fill();
        context.fillRect(px - 24, 78, 48, 8);
      }
      // Checkered floor band.
      for (let cx = 0; cx < FIELD.width; cx += 64) {
        context.fillStyle = (cx / 64) % 2 === 0 ? 'rgba(232, 224, 208, 0.16)' : 'rgba(0,0,0,0.16)';
        context.fillRect(cx, FIELD.groundY, 64, 14);
      }
    }
  }

  function drawBackdrop(state, time) {
    const stage = STAGES[state.stageIndex];
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.groundY);
    gradient.addColorStop(0, stage.sky[0]);
    gradient.addColorStop(1, stage.sky[1]);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY);
    // Sun or moon, with a soft glow after dark.
    context.fillStyle = state.stageIndex === 2 ? '#f4f1de' : '#fff3b0';
    context.beginPath();
    context.arc(1120, 96, 34, 0, Math.PI * 2);
    context.fill();
    if (state.stageIndex === 2) {
      const glow = context.createRadialGradient(1120, 96, 20, 1120, 96, 130);
      glow.addColorStop(0, 'rgba(244, 241, 222, 0.28)');
      glow.addColorStop(1, 'rgba(244, 241, 222, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(1120, 96, 130, 0, Math.PI * 2);
      context.fill();
    }
    // Clouds drifting with the run. Dimmer after dark, so the hanging pots read.
    context.fillStyle = state.stageIndex === 2 ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 4; i += 1) {
      const cx = ((i * 340 - state.distance * 12) % 1400 + 1400) % 1400 - 60;
      context.beginPath();
      context.ellipse(cx, 90 + i * 38, 52, 16, 0, 0, Math.PI * 2);
      context.fill();
    }
    // A lower cloud band and birds fill the middle of the frame, where the old sky
    // was an empty gradient above the action — the chase reads at a glance now.
    const lowCloudAlpha = state.stageIndex === 2 ? 0.32 : 0.6;
    for (let i = 0; i < 5; i += 1) {
      const cx = ((i * 290 + 120 - state.distance * 6) % 1500 + 1500) % 1500 - 110;
      const cy = 300 + hash(i * 3 + 7) * 130;
      context.fillStyle = `rgba(255,255,255,${lowCloudAlpha.toFixed(2)})`;
      context.beginPath();
      context.ellipse(cx, cy, 66 + hash(i * 5 + 1) * 30, 15 + hash(i * 7 + 2) * 8, 0, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.ellipse(cx - 30, cy + 6, 34, 11, 0, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.ellipse(cx + 34, cy + 5, 30, 10, 0, 0, Math.PI * 2);
      context.fill();
    }
    // Birds crossing the mid-sky: two strokes each, wings beating with elapsed time.
    context.strokeStyle = state.stageIndex === 2 ? 'rgba(232, 224, 208, 0.7)' : 'rgba(60, 40, 20, 0.55)';
    context.lineWidth = 3;
    for (let i = 0; i < 3; i += 1) {
      const bx = ((i * 470 + 200 - state.distance * 18) % 1500 + 1500) % 1500 - 110;
      const by = 250 + hash(i * 11 + 4) * 120;
      const flap = Math.sin(time * 6 + i * 2.1) * 5;
      context.beginPath();
      context.moveTo(bx - 12, by + flap);
      context.lineTo(bx, by);
      context.lineTo(bx + 12, by + flap);
      context.stroke();
    }
    // Distant barn and trees, parallaxed.
    const barnX = ((900 - state.distance * 30) % 1600 + 1600) % 1600 - 160;
    context.fillStyle = '#a63d2f';
    context.fillRect(barnX, FIELD.groundY - 110, 130, 110);
    context.fillStyle = '#7c2d22';
    context.beginPath();
    context.moveTo(barnX - 8, FIELD.groundY - 110);
    context.lineTo(barnX + 65, FIELD.groundY - 158);
    context.lineTo(barnX + 138, FIELD.groundY - 110);
    context.closePath();
    context.fill();
    // Two rows of distant trees, so the horizon reads even when the barn is off frame.
    context.fillStyle = '#4a5240';
    for (let i = 0; i < 9; i += 1) {
      const tx = ((i * 170 + 90 - state.distance * 38) % 1500 + 1500) % 1500 - 80;
      context.beginPath();
      context.moveTo(tx, FIELD.groundY - 84);
      context.lineTo(tx + 20, FIELD.groundY - 128);
      context.lineTo(tx + 40, FIELD.groundY - 84);
      context.closePath();
      context.fill();
    }
    context.fillStyle = '#5c6650';
    for (let i = 0; i < 5; i += 1) {
      const tx = ((i * 260 + 140 - state.distance * 45) % 1400 + 1400) % 1400 - 70;
      context.beginPath();
      context.moveTo(tx, FIELD.groundY - 84);
      context.lineTo(tx + 26, FIELD.groundY - 150);
      context.lineTo(tx + 52, FIELD.groundY - 84);
      context.closePath();
      context.fill();
    }
    drawLandmarks(state, time);
    // Ground and grass tufts.
    context.fillStyle = stage.ground;
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    context.fillStyle = stage.grass;
    context.fillRect(0, FIELD.groundY, FIELD.width, 10);
    for (let i = 0; i < 24; i += 1) {
      const gx = ((i * 97 - state.distance * 25) % 1400 + 1400) % 1400 - 60;
      const sway = Math.sin(time * 2 + i) * 3;
      context.strokeStyle = stage.grass;
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(gx, FIELD.groundY + 26);
      context.lineTo(gx + sway, FIELD.groundY + 12);
      context.stroke();
    }
    void hash;
  }

  function drawHud(state, difficultyKey, muted) {
    // Red danger vignette on the left edge while the farmer is close: the chase is felt
    // even before the warning text is read.
    if (state.farmer.gap < FARMER.warnGap) {
      const pulse = 0.12 + 0.1 * Math.sin(state.elapsed * 6);
      const vignette = context.createLinearGradient(0, 0, 110, 0);
      vignette.addColorStop(0, `rgba(229, 83, 75, ${pulse.toFixed(3)})`);
      vignette.addColorStop(1, 'rgba(229, 83, 75, 0)');
      context.fillStyle = vignette;
      context.fillRect(0, 0, 110, FIELD.height);
    }
    text(scoreLabel(Math.floor(state.score)), 24, 18, 30, PALETTE.text, 'left', 'top');
    text(`${Math.floor(state.distance)} m`, 24, 52, 22, PALETTE.muted, 'left', 'top');
    const stage = STAGES[state.stageIndex];
    text(stage.name, FIELD.width / 2, 18, 26, PALETTE.text, 'center', 'top');
    // Stage progress bar.
    const barX = FIELD.width / 2 - 110;
    const barW = 220;
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.fillRect(barX, 50, barW, 10);
    let start = 0;
    for (let i = 0; i < state.stageIndex; i += 1) start += STAGES[i].meters;
    const progress = Math.min(1, Math.max(0, (state.distance - start) / stage.meters));
    context.fillStyle = PALETTE.gold;
    context.fillRect(barX, 50, barW * progress, 10);
    // Lives as hearts.
    for (let life = 0; life < state.maxLives; life += 1) {
      drawHeart(FIELD.width - 30 - life * 30, 44, 22, life < state.lives);
    }
    text(DIFFICULTY[difficultyKey].label, FIELD.width - 24, 62, 18, PALETTE.muted, 'right', 'top');
    if (muted) text('MUTED (M)', FIELD.width - 24, 88, 16, PALETTE.muted, 'right', 'top');
    if (state.turkey.feather) text('FEATHER: double jump ready!', FIELD.width - 24, 112, 16, PALETTE.gold, 'right', 'top');
    // Farmer proximity meter.
    const gap = state.farmer.gap;
    const meterW = 220;
    const meterX = 24;
    const meterY = 96;
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.fillRect(meterX, meterY, meterW, 12);
    const safe = Math.min(1, gap / FARMER.maxGap);
    context.fillStyle = safe < 0.35 ? PALETTE.danger : safe < 0.65 ? '#fb8500' : '#7fb069';
    context.fillRect(meterX, meterY, meterW * safe, 12);
    text('FARMER', meterX, meterY + 16, 15, gap < FARMER.warnGap ? PALETTE.danger : PALETTE.muted, 'left', 'top');
    if (gap < FARMER.warnGap && Math.floor(state.elapsed * 4) % 2 === 0) {
      text('HE IS RIGHT BEHIND YOU!', FIELD.width / 2, 96, 24, PALETTE.danger, 'center', 'top');
    }
    // Stage banner.
    if (state.stageBanner > 0) {
      const alpha = Math.min(1, state.stageBanner);
      context.globalAlpha = alpha;
      text(stage.name, FIELD.width / 2, 190, 52, PALETTE.text, 'center');
      context.globalAlpha = 1;
    }
    // Hide hint as a bottom toast when a haystack is just ahead (not mid-field text).
    // Only while the run is live: never on the game-over screen.
    if (state.turkey.hiding === 0 && !state.over) {
      for (let index = 0; index < state.obstacles.length; index += 1) {
        const item = state.obstacles[index];
        if (item.active && item.kind === KIND_HAYSTACK && item.x > TURKEY.x - 40 && item.x < TURKEY.x + 420) {
          context.fillStyle = 'rgba(0,0,0,0.45)';
          context.fillRect(FIELD.width / 2 - 190, FIELD.height - 52, 380, 34);
          text('Hold ↓ to hide in the haystack', FIELD.width / 2, FIELD.height - 29, 19, PALETTE.text, 'center');
          break;
        }
      }
    }
    // Floating score popups (close calls): rise and fade.
    for (let index = 0; index < state.floaters.length; index += 1) {
      const floater = state.floaters[index];
      if (!floater.active) continue;
      const age = 1 - floater.ttl / floater.maxTtl;
      context.globalAlpha = Math.max(0, floater.ttl / floater.maxTtl);
      text(floater.text, floater.x, floater.y - age * 46, 24, PALETTE.gold, 'center');
      context.globalAlpha = 1;
    }
  }

  function drawField(state, time) {
    drawBackdrop(state, time);
    const items = state.obstacles;
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      if (!item.active) continue;
      if (item.kind === KIND_FENCE) drawFence(item);
      else if (item.kind === KIND_BALE) drawBale(item);
      else if (item.kind === KIND_BRANCH) drawBranch(item);
      else if (item.kind === KIND_PUDDLE) drawPuddle(item);
      else if (item.kind === KIND_HAYSTACK) {
        const rustling = state.turkey.hiding > 0 && item.x < TURKEY.x + TURKEY.width && item.x + item.width > TURKEY.x;
        drawHaystack(item, time, rustling);
      } else if (item.kind === KIND_OVEN) drawOven(item, time);
      else if (item.kind === KIND_KNIFE) drawKnife(item);
    }
    for (let index = 0; index < state.pickups.length; index += 1) {
      const item = state.pickups[index];
      if (!item.active) continue;
      if (item.kind === KIND_CORN) drawCorn(item, false);
      else if (item.kind === KIND_GOLD) drawCorn(item, true);
      else drawFeather(item);
    }
    drawFarmer(state.farmer, time);
    const turkey = state.turkey;
    if (turkey.hiding === 0 && (turkey.invulnerable === 0 || Math.floor(turkey.invulnerable * 10) % 2 === 1)) {
      drawTurkey(turkey, turkey.sliding > 0);
    }
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, difficultyKey, muted) {
    const time = state.elapsed;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#191923';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.save();
    if (state.shake > 0) {
      const magnitude = state.shake * 18;
      context.translate((Math.random() - 0.5) * magnitude, (Math.random() - 0.5) * magnitude);
    }
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state, time);
    context.restore();
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      const lines = [
        'Thanksgiving is coming. You are the dinner.',
        'Outrun the farmer from the farmyard to the kitchen —',
        'jump the fences, slide under branches, hide in haystacks,',
        'dodge the carving knives and the oven flames.',
        '',
        'SPACE / ↑ jump (twice with a feather)',
        '↓ slide & hide · P pause · M mute',
        'Difficulty: 1 Easy · 2 Normal · 3 Hard',
        bestLabel(best),
      ];
      // The panel sits on the right so the live chase — the turkey running from the
      // farmer — stays visible on the left instead of hiding behind a text box.
      panel('GOBBLE RUN', lines, 'Press Space or click to start the escape', PALETTE.gold, FIELD.width - PANEL.width - 56);
      return;
    }
    drawHud(state, difficultyKey, muted);
    if (screen === SCREEN_PAUSED) {
      panel('Paused', ['The farmer waits. The oven stays hot.', ''], 'Press P to keep running', PALETTE.panelEdge);
    } else if (screen === SCREEN_OVER) {
      if (state.escaped) {
        // Celebration: confetti falling over the field and the turkey bouncing with joy
        // at the left of the panel, so the escape reads even at a glance.
        const confetti = ['#f2c94c', '#e5534b', '#7fb069', '#fff7e6', '#fb8500'];
        for (let i = 0; i < 42; i += 1) {
          const seed = i * 127.1 + 311.7;
          const fall = ((hash(seed) * 720 + time * (60 + hash(seed + 1) * 90)) % 720);
          context.fillStyle = confetti[i % confetti.length];
          context.fillRect((hash(seed + 2) * FIELD.width) | 0, fall, 8, 5);
        }
        const bounce = Math.abs(Math.sin(time * 3.2)) * 70;
        drawTurkey(
          { ...state.turkey, air: bounce, vy: 0, runPhase: time * 6, feather: false, stumble: 0 },
          false,
          190,
          FIELD.groundY,
          1.7,
        );
        const lines = [
          'You made it past the kitchen and into the wild woods.',
          finalLabel(Math.floor(state.score)),
          bestLabel(best),
          '',
          'Stages cleared: 3 · Thanksgiving: survived.',
        ];
        panel('ESCAPED!', lines, 'Press Space or click to run again', PALETTE.gold);
      } else {
        const lines = [
          'The farmer caught the turkey. Dinner is served.',
          finalLabel(Math.floor(state.score)),
          `${distanceLabel(Math.floor(state.distance))} m — ${STAGES[state.stageIndex].name}`,
          bestLabel(best),
        ];
        panel('CAUGHT FOR DINNER', lines, 'Press Space or click to try again', PALETTE.danger);
      }
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
