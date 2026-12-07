// Everything the player sees: the pitch, the players, the ball, the scoreboard and every
// screen (title, goal banner, paused, full time). The playfield is a fixed 1280x720 logical
// area; the canvas scales it to the window, so the drawing never depends on the screen size.

import { FIELD, GOAL, PALETTE, PITCH, PLAYER, TEAMS, formatClock } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Difficulty buttons on the title screen, in logical coordinates. */
export const DIFF_BUTTONS = [
  { key: 'casual', x: 340, y: 470, w: 180, h: 56 },
  { key: 'pro', x: 550, y: 470, w: 180, h: 56 },
  { key: 'legend', x: 760, y: 470, w: 180, h: 56 },
];
/** The big button on the title and full-time screens. */
export const START_BUTTON = { x: 490, y: 560, w: 300, h: 62 };
export const AGAIN_BUTTON = { x: 490, y: 566, w: 300, h: 62 };

/** The crowd: fixed dots from a fixed seed, so every render of the same match looks alike. */
const crowdRandom = createRandom(20261207);
const CROWD = [];
for (let index = 0; index < 420; index += 1) {
  CROWD.push({
    x: crowdRandom.range(0, FIELD.width),
    y: crowdRandom.pick([crowdRandom.range(6, 62), crowdRandom.range(658, 714)]),
    colour: crowdRandom.pick(['#e8dcc8', '#c96a5a', '#7fa8d8', '#e8b64c', '#9db98a', '#d8d8d8']),
    size: crowdRandom.range(2, 4),
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    canvas.width = Math.round(FIELD.width * scale * window.devicePixelRatio);
    canvas.height = Math.round(FIELD.height * scale * window.devicePixelRatio);
    canvas.style.width = `${Math.round(FIELD.width * scale)}px`;
    canvas.style.height = `${Math.round(FIELD.height * scale)}px`;
    ctx.setTransform((canvas.width / FIELD.width) * 1, 0, 0, (canvas.height / FIELD.height) * 1, 0, 0);
  }

  function drawStands() {
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, 0, FIELD.width, PITCH.top - 14);
    ctx.fillRect(0, PITCH.bottom + 14, FIELD.width, FIELD.height - PITCH.bottom - 14);
    for (const dot of CROWD) {
      ctx.fillStyle = dot.colour;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPitch() {
    // Mowing stripes.
    const stripes = 12;
    const stripeWidth = (PITCH.right - PITCH.left) / stripes;
    for (let index = 0; index < stripes; index += 1) {
      ctx.fillStyle = index % 2 === 0 ? PALETTE.stripeA : PALETTE.stripeB;
      ctx.fillRect(PITCH.left + index * stripeWidth, PITCH.top, stripeWidth + 1, PITCH.bottom - PITCH.top);
    }
    // Markings.
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    ctx.beginPath();
    ctx.moveTo((PITCH.left + PITCH.right) / 2, PITCH.top);
    ctx.lineTo((PITCH.left + PITCH.right) / 2, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc((PITCH.left + PITCH.right) / 2, (PITCH.top + PITCH.bottom) / 2, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc((PITCH.left + PITCH.right) / 2, (PITCH.top + PITCH.bottom) / 2, 5, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.line;
    ctx.fill();
    // Penalty boxes.
    ctx.strokeRect(PITCH.left, 210, 150, 300);
    ctx.strokeRect(PITCH.right - 150, 210, 150, 300);
    ctx.strokeRect(PITCH.left, 280, 58, 160);
    ctx.strokeRect(PITCH.right - 58, 280, 58, 160);
    // Penalty spots.
    ctx.beginPath();
    ctx.arc(PITCH.left + 108, 360, 4, 0, Math.PI * 2);
    ctx.arc(PITCH.right - 108, 360, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    for (const [cx, cy, start] of [
      [PITCH.left, PITCH.top, 0],
      [PITCH.right, PITCH.top, Math.PI / 2],
      [PITCH.right, PITCH.bottom, Math.PI],
      [PITCH.left, PITCH.bottom, Math.PI * 1.5],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 22, start, start + Math.PI / 2);
      ctx.stroke();
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const x = side === 0 ? PITCH.left - GOAL.depth : PITCH.right;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x, GOAL.mouthTop, GOAL.depth, GOAL.mouthBottom - GOAL.mouthTop);
      ctx.strokeStyle = PALETTE.net;
      ctx.lineWidth = 1;
      for (let gx = x + 6; gx <= x + GOAL.depth; gx += 6) {
        ctx.beginPath();
        ctx.moveTo(gx, GOAL.mouthTop);
        ctx.lineTo(gx, GOAL.mouthBottom);
        ctx.stroke();
      }
      for (let gy = GOAL.mouthTop + 8; gy <= GOAL.mouthBottom; gy += 8) {
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.lineTo(x + GOAL.depth, gy);
        ctx.stroke();
      }
      // Posts.
      ctx.fillStyle = PALETTE.post;
      ctx.fillRect(side === 0 ? PITCH.left - 4 : PITCH.right - 2, GOAL.mouthTop - 4, 6, 10);
      ctx.fillRect(side === 0 ? PITCH.left - 4 : PITCH.right - 2, GOAL.mouthBottom - 6, 6, 10);
    }
  }

  function drawPlayer(player, controlled, now) {
    const team = TEAMS[player.team];
    // Shadow.
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(player.x + 3, player.y + 12, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled-player ring.
    if (controlled) {
      const pulse = 3 + Math.sin(now * 6) * 1.5;
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius + 7 + pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(player.x, player.y - PLAYER.radius - 18);
      ctx.lineTo(player.x - 7, player.y - PLAYER.radius - 30);
      ctx.lineTo(player.x + 7, player.y - PLAYER.radius - 30);
      ctx.closePath();
      ctx.fill();
    }
    // Body.
    ctx.fillStyle = team.colour;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 3;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(player.x + player.fx * (PLAYER.radius - 2), player.y + player.fy * (PLAYER.radius - 2));
    ctx.stroke();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.num), player.x, player.y + 0.5);
  }

  function drawBall(ball) {
    for (const spot of ball.trail) {
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, BALL_RADIUS * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + 7, 8, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.ballMark;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = PALETTE.ballMark;
    ctx.beginPath();
    ctx.arc(ball.x - 2, ball.y - 1, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x + 4, ball.y + 3, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  const BALL_RADIUS = 9;

  function drawScoreboard(state) {
    const home = TEAMS[0];
    const away = TEAMS[1];
    const width = 560;
    const x = (FIELD.width - width) / 2;
    const y = 8;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, width, 46, 12);
    ctx.fill();
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = home.trim;
    ctx.fillText(`${home.short}  ${state.score[0]}`, x + 110, y + 24);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(formatClock(state.clock), x + width / 2, y + 24);
    ctx.fillStyle = away.trim;
    ctx.fillText(`${state.score[1]}  ${away.short}`, x + width - 110, y + 24);
    // Team names under the score, small.
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(home.name, x + 110, y + 62);
    ctx.fillText(away.name, x + width - 110, y + 62);
  }

  function drawHint(text) {
    ctx.font = '15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(text, FIELD.width / 2, FIELD.height - 18);
  }

  function drawGoalBanner(state, now) {
    const team = TEAMS[state.goalTeam];
    const scale = 1 + Math.max(0, 0.35 - (now % 1)) * 0.12;
    ctx.save();
    ctx.translate(FIELD.width / 2, 300);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(8, 16, 10, 0.72)';
    roundRect(ctx, -260, -70, 520, 140, 20);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = team.trim;
    ctx.font = 'bold 72px system-ui, sans-serif';
    ctx.fillText('GOAL!', 0, -12);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(`${team.name}  ${state.score[0]} – ${state.score[1]}`, 0, 44);
    ctx.restore();
  }

  function drawTitle(state, ui) {
    ctx.fillStyle = 'rgba(6, 14, 9, 0.66)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.fillText('STREET CUP', FIELD.width / 2, 150);
    ctx.fillStyle = '#ffffff';
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText('Four-a-side street soccer. Two minutes. One golden boot.', FIELD.width / 2, 214);
    ctx.fillStyle = TEAMS[0].colour;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(`You are the ${TEAMS[0].name}  •  ${TEAMS[1].name} defend the far goal`, FIELD.width / 2, 258);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('WASD / arrows to move  •  Shift to sprint  •  Space or click to shoot  •  X to pass', FIELD.width / 2, 300);
    ctx.fillText('P pauses  •  M mutes  •  Take the ball, beat the keeper, win the cup.', FIELD.width / 2, 328);
    // Difficulty buttons.
    ctx.font = 'bold 20px system-ui, sans-serif';
    for (const button of DIFF_BUTTONS) {
      const selected = ui.difficulty === button.key;
      ctx.fillStyle = selected ? PALETTE.gold : PALETTE.panel;
      roundRect(ctx, button.x, button.y, button.w, button.h, 12);
      ctx.fill();
      ctx.fillStyle = selected ? '#1a2b1e' : '#ffffff';
      ctx.fillText(
        `${button.key === 'casual' ? 'Casual' : button.key === 'pro' ? 'Pro' : 'Legend'}`,
        button.x + button.w / 2,
        button.y + button.h / 2,
      );
    }
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Pick a difficulty, or press 1 / 2 / 3', FIELD.width / 2, 448);
    // Start button.
    ctx.fillStyle = TEAMS[0].colour;
    roundRect(ctx, START_BUTTON.x, START_BUTTON.y, START_BUTTON.w, START_BUTTON.h, 14);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('KICK OFF', START_BUTTON.x + START_BUTTON.w / 2, START_BUTTON.y + START_BUTTON.h / 2);
    if (ui.best) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = '17px system-ui, sans-serif';
      ctx.fillText(`Best result: ${ui.best}`, FIELD.width / 2, 660);
    }
  }

  function drawOver(state, ui) {
    ctx.fillStyle = 'rgba(6, 14, 9, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const homeWon = state.score[0] > state.score[1];
    const draw = state.score[0] === state.score[1];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = draw ? '#ffffff' : homeWon ? PALETTE.gold : '#ff9d9d';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(draw ? 'DRAW' : homeWon ? 'YOU WIN THE CUP!' : 'FULL TIME — DEFEAT', FIELD.width / 2, 130);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText(`${TEAMS[0].name}  ${state.score[0]} – ${state.score[1]}  ${TEAMS[1].name}`, FIELD.width / 2, 214);
    // Stats.
    const stats = state.stats;
    const possessionTotal = Math.max(1, stats.possession[0] + stats.possession[1]);
    const rows = [
      ['Shots', stats.shots[0], stats.shots[1]],
      ['Saves', stats.saves[0], stats.saves[1]],
      ['Steals', stats.steals[0], stats.steals[1]],
      ['Possession', `${Math.round((stats.possession[0] / possessionTotal) * 100)}%`, `${Math.round((stats.possession[1] / possessionTotal) * 100)}%`],
    ];
    ctx.font = '20px system-ui, sans-serif';
    let y = 300;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('FOX', 520, y - 34);
    ctx.fillText('HER', 760, y - 34);
    for (const [label, homeValue, awayValue] of rows) {
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, FIELD.width / 2, y);
      ctx.fillStyle = TEAMS[0].trim;
      ctx.fillText(String(homeValue), 520, y);
      ctx.fillStyle = TEAMS[1].trim;
      ctx.fillText(String(awayValue), 760, y);
      y += 40;
    }
    ctx.fillStyle = TEAMS[0].colour;
    roundRect(ctx, AGAIN_BUTTON.x, AGAIN_BUTTON.y, AGAIN_BUTTON.w, AGAIN_BUTTON.h, 14);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('PLAY AGAIN', AGAIN_BUTTON.x + AGAIN_BUTTON.w / 2, AGAIN_BUTTON.y + AGAIN_BUTTON.h / 2);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('Press R or click Play Again', FIELD.width / 2, 652);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(6, 14, 9, 0.66)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillText('PAUSED', FIELD.width / 2, 320);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Press P or Esc to resume', FIELD.width / 2, 380);
  }

  function draw(state, screen, ui, now) {
    fit();
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    drawStands();
    drawPitch();
    drawGoals();
    for (let index = 0; index < state.players.length; index += 1) {
      drawPlayer(state.players[index], screen === SCREEN_PLAY && index === state.controlled, now);
    }
    drawBall(state.ball);
    if (screen !== SCREEN_TITLE) drawScoreboard(state);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, ui);
    } else if (screen === SCREEN_PLAY) {
      drawHint('Space / click: shoot   •   X: pass   •   Shift: sprint   •   P: pause');
      if (state.phase === 'goal') drawGoalBanner(state, now);
    } else if (screen === SCREEN_PAUSED) {
      drawPaused();
    } else if (screen === SCREEN_OVER) {
      drawOver(state, ui);
    }
  }

  return { draw, fit };
}
