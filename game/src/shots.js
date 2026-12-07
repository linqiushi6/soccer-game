// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by the world's own
// autopilot, so the frame is what a short game really looks like and the same seed always
// gives the same frame. The start scene keeps the title screen over a match already in
// motion; the goal scene plays until someone scores; the end scene plays a whole match.

import { STEP } from './config.js';
import { EVENT_END, EVENT_GOAL } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 24;
const END_LIMIT_SECONDS = 600;
const SAMPLE = STEP;

/** Step the world with the autopilot driving the home side for `seconds` of play. */
function simulate(world, seconds, stopOn) {
  let events = 0;
  const steps = Math.floor(seconds / SAMPLE);
  for (let index = 0; index < steps; index += 1) {
    events = world.step(SAMPLE, world.autopilotControl());
    if (stopOn !== undefined && events & stopOn) return events;
    if (world.state.phase === 'end') return events;
  }
  return events;
}

export function stageShot(name, world) {
  world.reset(0);
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    simulate(world, START_SECONDS);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    simulate(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'goal') {
    // Play until a goal goes in (or the match ends first); rewind the celebration so the
    // banner is at its brightest when the screenshot is taken.
    simulate(world, END_LIMIT_SECONDS, EVENT_GOAL);
    if (world.state.phase === 'goal') {
      world.state.goalTimer = 2.6;
      return { screen: SCREEN_PLAY, best: 0 };
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // end: a whole match, autopilot on both sides.
  simulate(world, END_LIMIT_SECONDS, EVENT_END);
  const best = world.state.score[0] > world.state.score[1]
    ? `${world.state.score[0]}-${world.state.score[1]} win`
    : '';
  return { screen: SCREEN_OVER, best };
}
