// The match simulation: players, the ball, goals and the clock. Everything here runs in
// fixed 1/60 s steps and uses only the seeded random source, so a match replays exactly
// from its seed. The user drives one home player (the `control` argument); every other
// player is driven by the same AI, home and away alike.

import { BALL, DIFFICULTY, FORMATION, GOAL, GOAL_PAUSE, MATCH_SECONDS, PITCH, PLAYER, TEAMS } from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_SHOT = 2;
export const EVENT_SAVE = 4;
export const EVENT_END = 8;
export const EVENT_KICKOFF = 16;
export const EVENT_STEAL = 32;

const HOME = 0;
const AWAY = 1;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where a team's goal is: home attacks the right-hand goal, away the left-hand one. */
function goalX(team) {
  return team === HOME ? PITCH.right : PITCH.left;
}

export function createWorld(random, difficultyKey) {
  const difficulty = DIFFICULTY[difficultyKey] ?? DIFFICULTY.pro;

  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < FORMATION.length; index += 1) {
      const spot = FORMATION[index];
      players.push({
        team,
        role: spot.role,
        num: index === 0 ? 1 : [7, 9, 10][index - 1],
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        fx: team === HOME ? 1 : -1,
        fy: 0,
        baseX: 0,
        baseY: 0,
        immune: 0,
        thinkAt: 0,
        decideX: 0,
        decideY: 0,
      });
    }
  }

  const state = {
    players,
    ball: { x: 0, y: 0, vx: 0, vy: 0, owner: -1, target: -1, trail: [] },
    score: [0, 0],
    clock: MATCH_SECONDS,
    phase: 'play',
    goalTimer: 0,
    goalTeam: -1,
    kickoffTeam: HOME,
    controlled: 3,
    lastShot: [-10, -10],
    gkError: [0, 0],
    gkErrorAt: 0,
    stats: {
      shots: [0, 0],
      saves: [0, 0],
      steals: [0, 0],
      passes: [0, 0],
      possession: [0, 0],
    },
    time: 0,
  };

  function formationSpot(player) {
    const spot = FORMATION[players.indexOf(player) % FORMATION.length];
    const width = PITCH.right - PITCH.left;
    const height = PITCH.bottom - PITCH.top;
    const x = PITCH.left + spot.x * width;
    const y = PITCH.top + spot.y * height;
    return player.team === HOME ? { x, y } : { x: PITCH.right - (x - PITCH.left), y };
  }

  function placePlayers() {
    for (const player of players) {
      const spot = formationSpot(player);
      player.x = spot.x;
      player.y = spot.y;
      player.vx = 0;
      player.vy = 0;
      player.fx = player.team === HOME ? 1 : -1;
      player.fy = 0;
      player.baseX = spot.x;
      player.baseY = spot.y;
      player.immune = 0;
    }
  }

  function reset(kickoffTeam) {
    placePlayers();
    state.ball.x = (PITCH.left + PITCH.right) / 2;
    state.ball.y = (PITCH.top + PITCH.bottom) / 2;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.target = -1;
    state.ball.lastBlock = -1;
    state.ball.noTouch = -1;
    state.ball.noTouchUntil = 0;
    state.ball.trail.length = 0;
    state.kickoffTeam = kickoffTeam;
    state.goalTeam = -1;
    state.phase = 'play';
    state.goalTimer = 0;
    // The kick-off team's forward starts with the ball.
    const forward = players.find((p) => p.team === kickoffTeam && p.role === 'fw');
    state.ball.owner = players.indexOf(forward);
    state.controlled = state.ball.owner;
  }

  function ballSpeed() {
    return Math.hypot(state.ball.vx, state.ball.vy);
  }

  function nearestPlayer(team, x, y, outfieldOnly) {
    let best = null;
    let bestDistance = Infinity;
    for (let index = 0; index < players.length; index += 1) {
      const player = players[index];
      if (player.team !== team) continue;
      if (outfieldOnly && player.role === 'gk') continue;
      const d = distance(player.x, player.y, x, y);
      if (d < bestDistance) {
        bestDistance = d;
        best = index;
      }
    }
    return best;
  }

  function nearestOpponentTo(player, team) {
    let best = null;
    let bestDistance = Infinity;
    for (const other of players) {
      if (other.team === team) continue;
      const d = distance(player.x, player.y, other.x, other.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = other;
      }
    }
    return { player: best, distance: bestDistance };
  }

  /** The teammate a pass should go to: furthest forward with the most space. */
  function bestPassTarget(passer) {
    const direction = passer.team === HOME ? 1 : -1;
    let best = null;
    let bestScore = -Infinity;
    for (let index = 0; index < players.length; index += 1) {
      const mate = players[index];
      if (mate.team !== passer.team || mate === passer || mate.role === 'gk') continue;
      const forward = (mate.x - passer.x) * direction;
      const nearest = nearestOpponentTo(mate, mate.team);
      const score = forward * 1.0 + nearest.distance * 0.9 - distance(passer.x, passer.y, mate.x, mate.y) * 0.25;
      if (score > bestScore) {
        bestScore = score;
        best = index;
      }
    }
    return best;
  }

  function shootBall(ownerIndex, aimX, aimY) {
    const owner = players[ownerIndex];
    const dx = aimX - state.ball.x;
    const dy = aimY - state.ball.y;
    const length = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / length) * BALL.shotSpeed;
    state.ball.vy = (dy / length) * BALL.shotSpeed;
    state.ball.owner = -1;
    state.ball.target = -1;
    state.ball.lastBlock = -1;
    // The shooter cannot touch his own shot for a moment, or he would block it.
    state.ball.noTouch = ownerIndex;
    state.ball.noTouchUntil = state.time + 0.3;
    state.stats.shots[owner.team] += 1;
    state.lastShot[owner.team] = state.time;
  }

  function passBall(ownerIndex) {
    const owner = players[ownerIndex];
    const target = bestPassTarget(owner);
    if (target === null) return false;
    const mate = players[target];
    const tx = mate.x + mate.vx * 0.25;
    const ty = mate.y + mate.vy * 0.25;
    const dx = tx - state.ball.x;
    const dy = ty - state.ball.y;
    const length = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / length) * BALL.passSpeed;
    state.ball.vy = (dy / length) * BALL.passSpeed;
    state.ball.owner = -1;
    state.ball.target = target;
    state.ball.lastBlock = -1;
    state.ball.noTouch = ownerIndex;
    state.ball.noTouchUntil = state.time + 0.3;
    state.stats.passes[owner.team] += 1;
    return true;
  }

  /** What the AI does with the ball: shoot in range, pass under pressure, else dribble. */
  function aiWithBall(player, now) {
    if (now < player.thinkAt) return { mx: player.decideX, my: player.decideY, sprint: false, shoot: false, pass: false };
    player.thinkAt = now + 0.2;
    // A goalkeeper who has just caught the ball clears it upfield at once.
    if (player.role === 'gk') return { mx: 0, my: 0, sprint: false, shoot: false, pass: true };
    const gx = goalX(player.team);
    const gy = (GOAL.mouthTop + GOAL.mouthBottom) / 2;
    const distGoal = distance(player.x, player.y, gx, gy);
    const pressure = nearestOpponentTo(player, player.team);
    // One shot a second per team: no rebound machine-gun.
    if (distGoal < 280 && now - state.lastShot[player.team] > 1.0) {
      // Aim at the far post from the goalkeeper.
      const keeper = players.find((p) => p.team !== player.team && p.role === 'gk');
      const farPost = Math.abs(keeper.y - GOAL.mouthTop) > Math.abs(keeper.y - GOAL.mouthBottom)
        ? GOAL.mouthTop + 22
        : GOAL.mouthBottom - 22;
      const error = random.range(-difficulty.shotError, difficulty.shotError);
      return { mx: 0, my: 0, sprint: false, shoot: true, pass: false, aimX: gx, aimY: farPost + error };
    }
    if (pressure.distance < 36) {
      return { mx: 0, my: 0, sprint: false, shoot: false, pass: true };
    }
    // Dribble at the goal, sidestepping the nearest defender.
    let dx = gx - player.x;
    let dy = gy - player.y;
    const length = Math.hypot(dx, dy) || 1;
    dx /= length;
    dy /= length;
    if (pressure.player) {
      const px = player.x - pressure.player.x;
      const py = player.y - pressure.player.y;
      const pl = Math.hypot(px, py) || 1;
      dx += (px / pl) * 0.45;
      dy += (py / pl) * 0.45;
    }
    const norm = Math.hypot(dx, dy) || 1;
    player.decideX = dx / norm;
    player.decideY = dy / norm;
    return { mx: player.decideX, my: player.decideY, sprint: distGoal > 420, shoot: false, pass: false };
  }

  /** Where an AI player without the ball should run. */
  function aiWithoutBall(player, now) {
    const ball = state.ball;
    const owner = ball.owner >= 0 ? players[ball.owner] : null;
    const ourBall = owner !== null && owner.team === player.team;
    const ballX = ball.x;
    const ballY = ball.y;
    if (player.role === 'gk') {
      // Hold the goalmouth, tracking the ball with a positioning error that is re-rolled
      // every few seconds: a well-placed shot at the far post beats him.
      const gx = goalX(player.team) + (player.team === HOME ? -26 : 26);
      const targetY = clamp(ballY + state.gkError[player.team], GOAL.mouthTop - 30, GOAL.mouthBottom + 30);
      if (ball.owner < 0 && ballSpeed() > 240) {
        const headingGoal = (player.team === HOME && ball.vx < 0) || (player.team === AWAY && ball.vx > 0);
        const nearGoal = Math.abs(ballX - goalX(player.team)) < 300;
        if (headingGoal && nearGoal) {
          const t = clamp((goalX(player.team) - ballX) / (ball.vx || 1), 0, 1);
          return { mx: clamp((ballX + ball.vx * t - player.x) / 40, -1, 1), my: clamp((ballY + ball.vy * t - player.y) / 40, -1, 1), sprint: true };
        }
      }
      return { mx: clamp((gx - player.x) / 40, -1, 1), my: clamp((targetY - player.y) / 40, -1, 1), sprint: false };
    }
    if (ourBall) {
      // Spread out ahead of the ball, offering a passing lane.
      const direction = player.team === HOME ? 1 : -1;
      const tx = clamp(player.baseX + (ballX - player.baseX) * 0.45 + direction * 60, PITCH.left + 40, PITCH.right - 40);
      const ty = clamp(player.baseY + (ballY - player.baseY) * 0.35, PITCH.top + 40, PITCH.bottom - 40);
      return { mx: clamp((tx - player.x) / 60, -1, 1), my: clamp((ty - player.y) / 60, -1, 1), sprint: false };
    }
    // Defending: the nearest outfield player presses the ball; the rest stay goal-side.
    const chaser = nearestPlayer(player.team, ballX, ballY, true);
    if (players.indexOf(player) === chaser) {
      const tx = owner ? owner.x : ballX;
      const ty = owner ? owner.y : ballY;
      return { mx: clamp((tx - player.x) / 50, -1, 1), my: clamp((ty - player.y) / 50, -1, 1), sprint: true };
    }
    const gx = goalX(player.team);
    const tx = (player.baseX + ballX) / 2 + (gx - ballX) * 0.12;
    const ty = (player.baseY + ballY) / 2;
    return { mx: clamp((tx - player.x) / 60, -1, 1), my: clamp((ty - player.y) / 60, -1, 1), sprint: false };
  }

  function movePlayer(player, move, dt) {
    const speedScale = player.team === AWAY ? difficulty.speed : 1;
    let speed = (move.sprint ? PLAYER.sprintSpeed : PLAYER.speed) * speedScale;
    // A goalkeeper shuffles along his line; he only sprints when he rushes a loose ball.
    if (player.role === 'gk' && !move.sprint) {
      speed = Math.min(speed, 175 * (player.team === AWAY ? difficulty.keeper : 1));
    }
    const length = Math.hypot(move.mx, move.my);
    let desiredX = 0;
    let desiredY = 0;
    if (length > 0.01) {
      desiredX = (move.mx / length) * speed;
      desiredY = (move.my / length) * speed;
      player.fx = move.mx / length;
      player.fy = move.my / length;
    }
    const maxDelta = PLAYER.accel * dt;
    player.vx += clamp(desiredX - player.vx, -maxDelta, maxDelta);
    player.vy += clamp(desiredY - player.vy, -maxDelta, maxDelta);
    player.x = clamp(player.x + player.vx * dt, PITCH.left + PLAYER.radius, PITCH.right - PLAYER.radius);
    player.y = clamp(player.y + player.vy * dt, PITCH.top + PLAYER.radius, PITCH.bottom - PLAYER.radius);
    if (player.immune > 0) player.immune -= dt;
  }

  function stepBall(dt) {
    const ball = state.ball;
    if (ball.owner >= 0) {
      const owner = players[ball.owner];
      const ahead = 22 + (Math.hypot(owner.vx, owner.vy) > 300 ? 8 : 0);
      ball.x = owner.x + owner.fx * ahead;
      ball.y = owner.y + owner.fy * ahead;
      ball.vx = 0;
      ball.vy = 0;
      // Walking the ball over the line inside the mouth is a goal, too.
      if (ball.x < PITCH.left && ball.y > GOAL.mouthTop && ball.y < GOAL.mouthBottom) return AWAY;
      if (ball.x > PITCH.right && ball.y > GOAL.mouthTop && ball.y < GOAL.mouthBottom) return HOME;
      ball.x = clamp(ball.x, PITCH.left, PITCH.right);
      return null;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.exp(-BALL.friction * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    const speed = ballSpeed();
    if (speed > BALL.maxSpeed) {
      ball.vx = (ball.vx / speed) * BALL.maxSpeed;
      ball.vy = (ball.vy / speed) * BALL.maxSpeed;
    }
    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > 10) ball.trail.shift();
    // Goals: the ball crosses an end line inside the mouth.
    if (ball.x < PITCH.left) {
      if (ball.y > GOAL.mouthTop && ball.y < GOAL.mouthBottom) return AWAY;
      ball.x = PITCH.left;
      ball.vx = Math.abs(ball.vx) * 0.55;
    } else if (ball.x > PITCH.right) {
      if (ball.y > GOAL.mouthTop && ball.y < GOAL.mouthBottom) return HOME;
      ball.x = PITCH.right;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
    if (ball.y < PITCH.top + BALL.radius) {
      ball.y = PITCH.top + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.55;
    } else if (ball.y > PITCH.bottom - BALL.radius) {
      ball.y = PITCH.bottom - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.55;
    }
    return null;
  }

  function tryPickups() {
    const ball = state.ball;
    if (ball.owner >= 0) return 0;
    const speed = ballSpeed();
    // Nearest player first, so a crowded ball goes to the closest boot.
    const order = players
      .map((player, index) => ({ player, index, d: distance(player.x, player.y, ball.x, ball.y) }))
      .sort((a, b) => a.d - b.d);
    let events = 0;
    for (const { player, index, d } of order) {
      if (d > PLAYER.trapRadius + BALL.radius) continue;
      if (index === ball.noTouch && state.time < ball.noTouchUntil) continue;
      if (index === ball.target) {
        ball.owner = index;
        ball.target = -1;
        ball.vx = 0;
        ball.vy = 0;
        return events;
      }
      if (speed > 380) {
        // A hard ball: the goalkeeper catches it near his own goal, anyone else blocks it.
        const ownGoalX = goalX(player.team);
        const nearOwnGoal = Math.abs(ball.x - ownGoalX) < 190;
        if (player.role === 'gk' && nearOwnGoal) {
          ball.owner = index;
          ball.target = -1;
          ball.vx = 0;
          ball.vy = 0;
          state.stats.saves[player.team] += 1;
          return EVENT_SAVE;
        }
        if (ball.lastBlock !== index) {
          ball.lastBlock = index;
          ball.vx = -ball.vx * 0.45 + random.range(-60, 60);
          ball.vy = -ball.vy * 0.45 + random.range(-60, 60);
          ball.target = -1;
        }
        return events;
      }
      ball.owner = index;
      ball.target = -1;
      ball.vx = 0;
      ball.vy = 0;
      return events;
    }
    return events;
  }

  function trySteals(dt) {
    const ball = state.ball;
    if (ball.owner < 0) return 0;
    const owner = players[ball.owner];
    if (owner.immune > 0) return 0;
    for (let index = 0; index < players.length; index += 1) {
      const defender = players[index];
      if (defender.team === owner.team || defender.role === 'gk') continue;
      if (distance(defender.x, defender.y, ball.x, ball.y) > PLAYER.stealRadius) continue;
      const rate = defender.team === AWAY ? difficulty.steal * 22 : 1.6;
      if (random.chance(rate * dt)) {
        ball.owner = index;
        players[index].immune = PLAYER.immuneSeconds;
        state.stats.steals[defender.team] += 1;
        return EVENT_STEAL;
      }
    }
    return 0;
  }

  function goalScored(team) {
    state.score[team] += 1;
    state.phase = 'goal';
    state.goalTimer = GOAL_PAUSE;
    state.goalTeam = team;
    state.ball.vx *= 0.2;
    state.ball.vy *= 0.2;
  }

  function step(dt, control) {
    let events = 0;
    state.time += dt;
    if (state.phase === 'goal') {
      state.goalTimer -= dt;
      for (const player of players) {
        player.vx *= 0.9;
        player.vy *= 0.9;
        player.x = clamp(player.x + player.vx * dt, PITCH.left + PLAYER.radius, PITCH.right - PLAYER.radius);
        player.y = clamp(player.y + player.vy * dt, PITCH.top + PLAYER.radius, PITCH.bottom - PLAYER.radius);
      }
      if (state.goalTimer <= 0) {
        reset(state.goalTeam === HOME ? AWAY : HOME);
        events |= EVENT_KICKOFF;
      }
      return events;
    }
    if (state.phase === 'end') return events;

    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'end';
      return EVENT_END;
    }

    // Re-roll each goalkeeper's positioning error every few seconds.
    if (state.time > state.gkErrorAt) {
      state.gkError = [random.range(-50, 50), random.range(-50, 50)];
      state.gkErrorAt = state.time + 2.5;
    }

    // Who the user drives: the home player with the ball, else the nearest outfield player.
    if (state.ball.owner >= 0 && players[state.ball.owner].team === HOME) {
      state.controlled = state.ball.owner;
    } else {
      state.controlled = nearestPlayer(HOME, state.ball.x, state.ball.y, true);
    }
    if (state.ball.owner >= 0) {
      state.stats.possession[players[state.ball.owner].team] += dt;
    }

    for (let index = 0; index < players.length; index += 1) {
      const player = players[index];
      let move;
      if (index === state.controlled) {
        move = {
          mx: control.mx,
          my: control.my,
          sprint: control.sprint,
        };
        if (state.ball.owner === index) {
          if (control.shoot) {
            const gx = goalX(HOME);
            shootBall(index, control.aimX ?? gx, control.aimY ?? (GOAL.mouthTop + GOAL.mouthBottom) / 2);
            events |= EVENT_SHOT;
          } else if (control.pass) {
            passBall(index);
          }
        }
      } else if (state.ball.owner === index) {
        const decision = aiWithBall(player, state.time);
        move = { mx: decision.mx, my: decision.my, sprint: decision.sprint };
        if (decision.shoot) {
          shootBall(index, decision.aimX, decision.aimY);
          events |= EVENT_SHOT;
        } else if (decision.pass) {
          passBall(index);
        }
      } else {
        move = aiWithoutBall(player, state.time);
      }
      movePlayer(player, move, dt);
    }

    const scorer = stepBall(dt);
    if (scorer !== null) {
      goalScored(scorer);
      events |= EVENT_GOAL;
      return events;
    }
    events |= tryPickups();
    events |= trySteals(dt);
    return events;
  }

  /** A control for the home side with no human: the nearest player chases, the carrier shoots. */
  function autopilotControl() {
    const ball = state.ball;
    const controlled = state.controlled;
    const player = players[controlled];
    if (ball.owner === controlled) {
      const decision = aiWithBall(player, state.time);
      return {
        mx: decision.mx,
        my: decision.my,
        sprint: decision.sprint,
        shoot: decision.shoot,
        pass: decision.pass,
        aimX: decision.aimX,
        aimY: decision.aimY,
      };
    }
    const move = aiWithoutBall(player, state.time);
    return { mx: move.mx, my: move.my, sprint: move.sprint, shoot: false, pass: false };
  }

  reset(HOME);

  return {
    state,
    reset,
    step,
    autopilotControl,
    teams: TEAMS,
    difficulty,
  };
}
