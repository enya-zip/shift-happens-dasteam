export const meta = { game: "SHIFT HAPPENS", minPlayers: 1, maxPlayers: 1 };

const CONFIG = [
  { goal: 8, interval: 11, patience: 42, work: 7 },
  { goal: 12, interval: 9, patience: 36, work: 8 },
  { goal: 15, interval: 8, patience: 32, work: 9 },
  { goal: 18, interval: 7, patience: 28, work: 10 },
  { goal: 21, interval: 6, patience: 25, work: 10 },
  { goal: 24, interval: 5, patience: 22, work: 11 },
];
const SITE_ROLES = [[0, 1, 3], [0, 1, 3], [2, 3, 2]];
const CLOCK = "@shift-clock";

function seedFor(id) {
  let n = 173;
  for (let i = 0; i < id.length; i++) n = (Math.imul(n, 31) + id.charCodeAt(i)) >>> 0;
  return n || 173;
}
function rng(s, max) {
  s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0;
  return s.seed % max;
}
function event(s, type, extra = {}) {
  s.event = { seq: s.event.seq + 1, type, tick: s.tick, ...extra };
}
function copy(s) {
  return { ...s, jobs: s.jobs.map(j => ({ ...j })), crew: s.crew.map(w => ({ ...w })), siteDone: [...s.siteDone] };
}
function addJob(s, forcedSite = null, forcedRole = null) {
  const counts = [0, 1, 2].map(site => s.jobs.filter(j => j.site === site).length);
  let site = forcedSite === null ? rng(s, 3) : forcedSite;
  if (counts[site] >= 3) site = counts.indexOf(Math.min(...counts));
  if (counts[site] >= 3) return;
  const cfg = CONFIG[s.level - 1];
  const role = forcedRole === null ? SITE_ROLES[site][rng(s, 3)] : forcedRole;
  const id = s.nextJob++;
  s.jobs.push({
    id, site, role, created: s.tick,
    deadline: s.tick + cfg.patience + rng(s, 9),
    duration: cfg.work + rng(s, 4),
    worker: null, started: null, finish: null,
  });
}

export function setup(players) {
  return {
    owner: players[0] || "player", phase: "ready", level: 1,
    tick: 0, limit: 180, seed: seedFor(players[0] || "player"),
    jobs: [], nextJob: 1,
    crew: [0, 1, 2, 3].map(role => ({ id: role, role, job: null })),
    goal: 8, completed: 0, misses: 0, maxMisses: 5,
    score: 0, streak: 0, bestStreak: 0, lastComplete: -100,
    backupUsed: false, siteDone: [0, 0, 0],
    event: { seq: 0, type: "ready", tick: 0 },
  };
}

export function validateAction(s, playerId, a) {
  if (!s || !a || typeof a !== "object" || Array.isArray(a) || typeof a.type !== "string") return { ok: false, error: "invalid-action" };
  if (a.type === "tick") return playerId === CLOCK && s.phase === "running" ? { ok: true } : { ok: false, error: "invalid-action" };
  if (playerId !== s.owner) return { ok: false, error: "spectator" };
  if (a.type === "start") {
    return s.phase === "ready" && Number.isInteger(a.level) && a.level >= 1 && a.level <= 6 ? { ok: true } : { ok: false, error: "invalid-level" };
  }
  if (a.type === "pause") return s.phase === "running" ? { ok: true } : { ok: false, error: "not-running" };
  if (a.type === "resume") return s.phase === "paused" ? { ok: true } : { ok: false, error: "not-paused" };
  if (s.phase !== "running") return { ok: false, error: "not-running" };
  if (a.type === "backup") {
    if (s.backupUsed) return { ok: false, error: "backup-used" };
    return s.jobs.some(j => j.worker === null) ? { ok: true } : { ok: false, error: "no-waiting" };
  }
  if (a.type !== "assign" || !Number.isInteger(a.worker) || !Number.isInteger(a.job)) return { ok: false, error: "invalid-action" };
  const worker = s.crew.find(w => w.id === a.worker);
  const job = s.jobs.find(j => j.id === a.job);
  if (!worker || !job) return { ok: false, error: "not-found" };
  if (worker.job !== null) return { ok: false, error: "worker-busy" };
  if (job.worker !== null) return { ok: false, error: "job-busy" };
  if (worker.role !== job.role) return { ok: false, error: "wrong-role" };
  return { ok: true };
}

export function applyAction(state, playerId, a) {
  if (!validateAction(state, playerId, a).ok) return state;
  const s = copy(state);
  if (a.type === "start") {
    s.phase = "running";
    s.level = a.level;
    s.goal = CONFIG[a.level - 1].goal;
    s.seed = seedFor(s.owner) + a.level * 99991;
    addJob(s, 0, 0);
    addJob(s, 1, 1);
    addJob(s, 2, 2);
    event(s, "start");
    return s;
  }
  if (a.type === "pause" || a.type === "resume") {
    s.phase = a.type === "pause" ? "paused" : "running";
    event(s, a.type);
    return s;
  }
  if (a.type === "assign") {
    const worker = s.crew.find(w => w.id === a.worker);
    const job = s.jobs.find(j => j.id === a.job);
    worker.job = job.id;
    job.worker = worker.id;
    job.started = s.tick;
    job.finish = s.tick + job.duration;
    event(s, "dispatch", { role: job.role, site: job.site });
    return s;
  }
  if (a.type === "backup") {
    const job = s.jobs.filter(j => j.worker === null).sort((x, y) => x.deadline - y.deadline)[0];
    job.worker = 4;
    job.started = s.tick;
    job.finish = s.tick + job.duration;
    s.backupUsed = true;
    event(s, "backup", { role: job.role, site: job.site });
    return s;
  }
  s.tick++;
  const completed = s.jobs.filter(j => j.finish !== null && j.finish <= s.tick);
  for (const j of completed) {
    const worker = s.crew.find(w => w.id === j.worker);
    if (worker) worker.job = null;
    s.completed++;
    s.siteDone[j.site]++;
    s.streak = s.tick - s.lastComplete <= 14 ? s.streak + 1 : 1;
    s.bestStreak = Math.max(s.bestStreak, s.streak);
    s.lastComplete = s.tick;
    const multiplier = Math.min(3, 1 + Math.floor(s.streak / 3));
    const points = (100 + Math.min(40, Math.max(0, j.deadline - j.started))) * multiplier;
    s.score += points;
    event(s, "complete", { points, role: j.role, site: j.site, multiplier });
  }
  const expired = s.jobs.filter(j => j.worker === null && j.deadline <= s.tick);
  if (expired.length) {
    s.misses += expired.length;
    s.streak = 0;
    event(s, "miss", { count: expired.length });
  }
  const removed = new Set([...completed, ...expired].map(j => j.id));
  s.jobs = s.jobs.filter(j => !removed.has(j.id));
  const cfg = CONFIG[s.level - 1];
  if (s.tick % cfg.interval === 0) addJob(s);
  if (s.level >= 3 && (s.tick === 60 || s.tick === 120)) {
    addJob(s);
    event(s, "rush");
  }
  if (s.completed >= s.goal) { s.phase = "won"; event(s, "won"); }
  else if (s.misses >= s.maxMisses || s.tick >= s.limit) { s.phase = "lost"; event(s, "lost"); }
  return s;
}

export function isGameOver(s) {
  if (s.phase !== "won" && s.phase !== "lost") return { over: false };
  return {
    over: true, winner: s.phase === "won" ? s.owner : null,
    success: s.phase === "won", score: s.score, level: s.level,
    stars: s.phase === "won" ? (s.misses === 0 ? 3 : s.misses <= 2 ? 2 : 1) : 0,
    completed: s.completed, goal: s.goal, misses: s.misses,
  };
}

export function viewFor(s, playerId) {
  const { seed, owner, ...view } = s;
  return { ...view, canAct: owner === playerId };
}

