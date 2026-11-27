// Keyboard and pointer input for a runner: jump is an edge (one press, one jump), duck is
// held, and menu presses (confirm, pause, mute, difficulty) are queued as bit flags and
// taken once by the loop, so a press between two frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const JUMP = new Set(['Space', 'ArrowUp', 'KeyW']);
const DUCK = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const DIFFICULTY = new Map([['Digit1', 0], ['Digit2', 1], ['Digit3', 2]]);

export function createInput(target) {
  let duck = false;
  let jumpQueued = false;
  let difficultyQueued = -1;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (JUMP.has(event.code)) {
      if (!event.repeat) {
        jumpQueued = true;
        actions |= ACTION_CONFIRM;
      }
    } else if (DUCK.has(event.code)) {
      duck = true;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (DIFFICULTY.has(event.code)) {
      if (!event.repeat) difficultyQueued = DIFFICULTY.get(event.code);
    } else {
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (DUCK.has(event.code)) duck = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    duck = false;
  });
  // A tap is a jump in play and a confirm on a menu, exactly like Space.
  target.addEventListener('pointerdown', () => {
    jumpQueued = true;
    actions |= ACTION_CONFIRM;
  });

  return {
    /** True once per press of jump (Space, up, W, or a tap); reading it clears it. */
    jumpPressed() {
      const pressed = jumpQueued;
      jumpQueued = false;
      return pressed;
    },
    /** True while the duck key (down or S) is held. */
    duckHeld() {
      return duck;
    },
    /** -1, or the difficulty index (0 easy, 1 normal, 2 hard) pressed since the last call. */
    difficultyPressed() {
      const pressed = difficultyQueued;
      difficultyQueued = -1;
      return pressed;
    },
    /** The one-shot menu presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
