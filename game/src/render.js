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

  function panel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = accent ?? PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL.width, height);
    text(title, FIELD.width / 2, y + 76, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 23, PALETTE.gold, 'center');
  }

  function drawHeart(x, y, size, filled) {
    context.fillStyle = filled ? PALETTE.danger : 'rgba(255,255,255,0.18)';
    context.beginPath();
    context.moveTo(x, y + size * 0.35);
    context.bezierCurveTo(x - size * 0.55, y - size * 0.25, x - size * 0.2, y - size * 0.7, x, y - size * 0.2);
    context.bezierCurveTo(x + size * 0.2, y - size * 0.7, x + size * 0.55, y - size * 0.25, x, y + size * 0.35);
    context.fill();
  }

  /** The turkey: a brown body under a fan of tail feathers, a pale head, a red wattle, legs that run. */
  function drawTurkey(turkey, sliding) {
    const cx = TURKEY.x + 32;
    const feet = FIELD.groundY - turkey.air;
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
  }

  /** The farmer: blue overalls, straw hat, beard, and arms pumping as he runs. */
  function drawFarmer(farmer, time) {
    const x = farmerX(farmer);
    if (x + FARMER_WIDTH < -20) return;
    const feet = FIELD.groundY;
    const swing = Math.sin(time * 11) * 10;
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
    // Arms reaching forward.
    context.strokeStyle = PALETTE.farmerSkin;
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(x + 48, feet - 66);
    context.lineTo(x + 66, feet - 56 + swing * 0.4);
    context.moveTo(x + 48, feet - 56);
    context.lineTo(x + 64, feet - 44 - swing * 0.4);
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

  function drawHaystack(item, time) {
    context.fillStyle = PALETTE.hay;
    context.beginPath();
    context.moveTo(item.x, item.y + item.height);
    context.lineTo(item.x + item.width / 2, item.y);
    context.lineTo(item.x + item.width, item.y + item.height);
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
    if (time % 2 < 1) {
      const labelX = Math.min(Math.max(item.x + item.width / 2, 90), FIELD.width - 90);
      text('HIDE: hold ↓', labelX, item.y - 12, 17, PALETTE.text, 'center');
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

  function drawBackdrop(state, time) {
    const stage = STAGES[state.stageIndex];
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.groundY);
    gradient.addColorStop(0, stage.sky[0]);
    gradient.addColorStop(1, stage.sky[1]);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY);
    // Sun or moon.
    context.fillStyle = state.stageIndex === 2 ? '#f4f1de' : '#fff3b0';
    context.beginPath();
    context.arc(1120, 96, 34, 0, Math.PI * 2);
    context.fill();
    // Clouds drifting with the run.
    context.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 4; i += 1) {
      const cx = ((i * 340 - state.distance * 12) % 1400 + 1400) % 1400 - 60;
      context.beginPath();
      context.ellipse(cx, 90 + i * 38, 52, 16, 0, 0, Math.PI * 2);
      context.fill();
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
      else if (item.kind === KIND_HAYSTACK) drawHaystack(item, time);
      else if (item.kind === KIND_OVEN) drawOven(item, time);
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
    if (turkey.hiding > 0) {
      text('HIDING...', TURKEY.x + 32, FIELD.groundY - 150, 20, PALETTE.text, 'center');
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
      panel('GOBBLE RUN', lines, 'Press Space or click to start the escape', PALETTE.gold);
      return;
    }
    drawHud(state, difficultyKey, muted);
    if (screen === SCREEN_PAUSED) {
      panel('Paused', ['The farmer waits. The oven stays hot.', ''], 'Press P to keep running', PALETTE.panelEdge);
    } else if (screen === SCREEN_OVER) {
      if (state.escaped) {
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
