// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match's random pattern. ?shot=start|play|goal|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady for
// a screenshot.
import { BEST_KEY, DIFFICULTY_KEYS, GOAL, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_END,
  EVENT_GOAL,
  EVENT_KICKOFF,
  EVENT_SAVE,
  EVENT_SHOT,
  EVENT_STEAL,
  createWorld,
} from './world.js';
import {
  ACTION_CONFIRM,
  ACTION_MUTE,
  ACTION_PASS,
  ACTION_PAUSE,
  ACTION_RESTART,
  createInput,
} from './input.js';
import {
  AGAIN_BUTTON,
  DIFF_BUTTONS,
  SCREEN_OVER,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  START_BUTTON,
  createRenderer,
} from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const input = createInput(canvas);
const renderer = createRenderer(canvas);

let difficulty = 'pro';
let world = createWorld(createRandom(seed), difficulty);

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function inside(point, rect) {
  return point !== null && point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { difficulty, best: scene.best || readBest() }, performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // A read-only handle for automated play-testing (never used by the game itself).
  window.__streetCup = {
    state: () => world.state,
    screen: () => screen,
    difficulty: () => difficulty,
  };

  function announce(message) {
    status.textContent = message;
  }

  function newMatch() {
    world = createWorld(createRandom(seed), difficulty);
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.whistle(1);
    announce('Playing. Ember Foxes against Azure Herons. Two minutes on the clock.');
  }

  function endMatch() {
    screen = SCREEN_OVER;
    const won = world.state.score[0] > world.state.score[1];
    if (won) {
      best = `${world.state.score[0]}-${world.state.score[1]} win (${difficulty})`;
      saveBest(best);
    }
    announce(
      `Full time. Ember Foxes ${world.state.score[0]}, Azure Herons ${world.state.score[1]}. ` +
        (won ? 'You win the cup!' : world.state.score[0] === world.state.score[1] ? 'A draw.' : 'Defeat.'),
    );
  }

  function handleTitleInput() {
    const digit = input.takeDigit();
    if (digit >= 1 && digit <= 3) {
      difficulty = DIFFICULTY_KEYS[digit - 1];
      world = createWorld(createRandom(seed), difficulty);
      audio.click();
    }
    const click = input.takeClick();
    if (click) {
      for (const button of DIFF_BUTTONS) {
        if (inside(click, button)) {
          difficulty = button.key;
          world = createWorld(createRandom(seed), difficulty);
          audio.click();
          return;
        }
      }
      if (inside(click, START_BUTTON)) {
        newMatch();
        return;
      }
    }
    if (input.takeActions() & ACTION_CONFIRM) newMatch();
  }

  function handleOverInput() {
    const click = input.takeClick();
    if (click && inside(click, AGAIN_BUTTON)) {
      newMatch();
      return;
    }
    const actions = input.takeActions();
    if (actions & (ACTION_CONFIRM | ACTION_RESTART)) newMatch();
  }

  function handlePausedInput() {
    const actions = input.takeActions();
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  // `frameInput` is read once per frame and applied to the first simulation step only;
  // later steps in the same frame run with movement alone.
  function stepWorld(frameInput) {
    const direction = input.direction();
    const control = {
      mx: direction.x,
      my: direction.y,
      sprint: input.sprint(),
      shoot: false,
      pass: false,
      aimX: undefined,
      aimY: undefined,
    };
    if (frameInput) {
      // Space shoots at the goal; a click (either button) shoots at the clicked spot.
      if (frameInput.actions & ACTION_CONFIRM) {
        control.shoot = true;
        control.aimX = 1210;
        control.aimY = (GOAL.mouthTop + GOAL.mouthBottom) / 2 + direction.y * 60;
      }
      const aimClick = frameInput.shootClick ?? frameInput.click;
      if (aimClick) {
        control.shoot = true;
        control.aimX = aimClick.x;
        control.aimY = aimClick.y;
      }
      if (frameInput.actions & ACTION_PASS) control.pass = true;
    }
    const events = world.step(STEP, control);
    if (events & EVENT_GOAL) {
      audio.goal();
      announce(
        `Goal for ${world.state.goalTeam === 0 ? 'the Ember Foxes' : 'the Azure Herons'}. ` +
          `${world.state.score[0]} to ${world.state.score[1]}.`,
      );
    }
    if (events & EVENT_SHOT) audio.kick();
    if (events & EVENT_SAVE) audio.save();
    if (events & EVENT_KICKOFF) audio.whistle(1);
    if (events & EVENT_STEAL) audio.click();
    if (events & EVENT_END) {
      audio.whistle(3);
      endMatch();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (screen === SCREEN_TITLE) {
      handleTitleInput();
      // The title screen shows a match idling behind it.
      while (accumulator >= STEP) {
        world.step(STEP, world.autopilotControl());
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_PLAY) {
      // Input is read once per frame, here, so an edge (a tap, a click) is never lost
      // between the pause check and the simulation steps.
      const actions = input.takeActions();
      const click = input.takeClick();
      const shootClick = input.takeShootClick();
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else {
        if (actions & ACTION_MUTE) {
          audio.setMuted(!audio.isMuted());
          announce(audio.isMuted() ? 'Sound off.' : 'Sound on.');
        }
        let first = true;
        while (accumulator >= STEP && screen === SCREEN_PLAY) {
          stepWorld(first ? { actions, click, shootClick } : null);
          accumulator -= STEP;
          first = false;
        }
      }
    } else if (screen === SCREEN_PAUSED) {
      handlePausedInput();
      accumulator = 0;
    } else if (screen === SCREEN_OVER) {
      handleOverInput();
      accumulator = 0;
    }
    renderer.draw(world.state, screen, { difficulty, best }, now / 1000);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Street Cup. Pick a difficulty and kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
