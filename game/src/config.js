// Every tuning number, colour and name in one place. The playfield is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule below depends on the
// screen size. Street Cup is a 4v4 street-soccer match: walls keep the ball in play, there
// are no throw-ins, and a match lasts two minutes.

export const FIELD = { width: 1280, height: 720 };

/** The pitch rectangle the ball and players live in. */
export const PITCH = { left: 70, right: 1210, top: 80, bottom: 640 };

/** A goal mouth is the vertical opening in the pitch's end wall; the net sits behind it. */
export const GOAL = { mouthTop: 290, mouthBottom: 430, depth: 26 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match lasts two minutes of playing time. */
export const MATCH_SECONDS = 120;

/** Seconds the GOAL banner holds the game after a goal, before the next kick-off. */
export const GOAL_PAUSE = 2.6;

export const BALL = {
  radius: 9,
  /** Exponential damping per second on a loose ball. */
  friction: 0.55,
  /** Speed of a shot, in pitch units per second. */
  shotSpeed: 700,
  /** Speed of a pass, in pitch units per second. */
  passSpeed: 440,
  /** The fastest a loose ball ever travels. */
  maxSpeed: 720,
};

export const PLAYER = {
  radius: 16,
  speed: 258,
  sprintSpeed: 338,
  /** Acceleration in pitch units per second squared. */
  accel: 2600,
  /** How close a player must be to a loose ball to trap it. */
  trapRadius: 24,
  /** How close a defender must be to a ball carrier to attempt a steal. */
  stealRadius: 30,
  /** Seconds a player who just won the ball cannot lose it again. */
  immuneSeconds: 0.35,
};

/** The two teams. Home attacks to the right; away attacks to the left. */
export const TEAMS = [
  { name: 'Ember Foxes', short: 'FOX', colour: '#e5484d', dark: '#8f2a2e', trim: '#ffd166' },
  { name: 'Azure Herons', short: 'HER', colour: '#2f7fe0', dark: '#1d4f96', trim: '#a8d8ff' },
];

/** Difficulty only tunes the away side: speed, steal chance and goalkeeper reach. */
export const DIFFICULTY = {
  casual: { label: 'Casual', speed: 0.88, steal: 0.045, keeper: 0.85, shotError: 34 },
  pro: { label: 'Pro', speed: 1.0, steal: 0.075, keeper: 1.0, shotError: 22 },
  legend: { label: 'Legend', speed: 1.12, steal: 0.11, keeper: 1.18, shotError: 14 },
};
export const DIFFICULTY_KEYS = ['casual', 'pro', 'legend'];

/** Formation spots, as fractions across the pitch, for the home side (attacking right). */
export const FORMATION = [
  { role: 'gk', x: 0.06, y: 0.5 },
  { role: 'df', x: 0.28, y: 0.22 },
  { role: 'df', x: 0.28, y: 0.78 },
  { role: 'fw', x: 0.45, y: 0.5 },
];

export const PALETTE = {
  backdrop: '#0d1f14',
  stand: '#12291a',
  crowdDark: '#233d2b',
  stripeA: '#2e9e4f',
  stripeB: '#2a8f47',
  line: 'rgba(255,255,255,0.85)',
  net: 'rgba(255,255,255,0.55)',
  post: '#f4f6f8',
  ball: '#f8fafc',
  ballMark: '#1c2430',
  panel: 'rgba(10, 20, 14, 0.82)',
  text: '#f2f5f0',
  muted: '#b9c8bd',
  gold: '#ffd166',
  shadow: 'rgba(0,0,0,0.28)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'street-cup.best';

/** The match clock's display: 120 seconds reads 02:00. */
export function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}
