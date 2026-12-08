// sim.js — Night Derby match simulation (pure 2D, no rendering dependency).
// A 5v5 match on a 68 x 44 pitch. Fixed timestep, seeded RNG, so a match is
// deterministic for a given seed. The renderer only reads positions.

export const FIELD_W = 68; // x: -34 .. 34
export const FIELD_H = 44; // z: -22 .. 22
export const GOAL_W = 7.4; // goal mouth width
export const GOAL_DEPTH = 2.2;
export const MATCH_LEN = 120; // seconds
export const TEAM = { RED: 0, BLUE: 1 };

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

const SKINS = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524];
const HAIRS = [0x1a1210, 0x3a2415, 0x6b4423, 0xd9c07a];

// Formation spots for a team attacking +x (red). Mirrored for blue.
const SPOTS = [
  { role: 'GK', x: -31.5, z: 0 },
  { role: 'DF', x: -19, z: -9 },
  { role: 'DF', x: -19, z: 9 },
  { role: 'MF', x: -7, z: 0 },
  { role: 'FW', x: 6, z: 0 },
];

export function makePlayer(team, i, rng) {
  const spot = SPOTS[i];
  const dir = team === TEAM.RED ? 1 : -1;
  return {
    team, num: i + 1, role: spot.role,
    homeX: spot.x * dir, homeZ: spot.z,
    x: spot.x * dir, z: spot.z,
    vx: 0, vz: 0, face: dir > 0 ? 0 : Math.PI, // facing angle (radians, 0 = +x)
    speed: 0, runPhase: rng() * 6.28,
    stamina: 1, sprinting: false,
    height: 1.74 + rng() * 0.14,
    skin: SKINS[(rng() * SKINS.length) | 0],
    hair: HAIRS[(rng() * HAIRS.length) | 0],
    hairStyle: (rng() * 3) | 0, // 0 short, 1 buzz, 2 curly
    hasBall: false, kickCd: 0, tackleCd: 0,
    celebrate: 0,
  };
}

export function createMatch(seed = 7) {
  const rng = mulberry32(seed);
  const players = [];
  for (let t = 0; t < 2; t++) for (let i = 0; i < 5; i++) players.push(makePlayer(t, i, rng));
  const match = {
    seed, rng,
    players,
    ball: { x: 0, z: 0, h: 0, vh: 0, vx: 0, vz: 0, lastTouch: TEAM.RED, rolling: false },
    clock: 0, score: [0, 0],
    phase: 'kickoff', // kickoff | play | goal | fulltime
    phaseT: 0, // time in current phase
    goalInfo: null, // {team, scorer, assist}
    stats: { shots: [0, 0], possession: [0, 0], scorers: [] },
    controlled: 0, // index into players[] of the human-controlled red player
    events: [],
    aiT: 0,
    stepCount: 0,
    kickoffTeam: TEAM.RED,
  };
  resetKickoff(match, TEAM.RED);
  return match;
}

export function resetKickoff(m, team) {
  m.kickoffTeam = team;
  for (const p of m.players) {
    const dir = p.team === TEAM.RED ? 1 : -1;
    p.x = p.homeX; p.z = p.homeZ;
    p.vx = 0; p.vz = 0; p.speed = 0;
    p.face = dir > 0 ? 0 : Math.PI;
    p.hasBall = false; p.celebrate = 0;
  }
  // Kicker stands on the ball, teammate just behind.
  const fw = m.players.find((p) => p.team === team && p.role === 'FW');
  const mf = m.players.find((p) => p.team === team && p.role === 'MF');
  if (fw) { fw.x = -0.9 * (team === TEAM.RED ? 1 : -1); fw.z = 0; fw.hasBall = true; }
  if (mf) { mf.x = -2.4 * (team === TEAM.RED ? 1 : -1); mf.z = 1.5; }
  m.ball.x = 0; m.ball.z = 0; m.ball.h = 0; m.ball.vh = 0;
  m.ball.vx = 0; m.ball.vz = 0; m.ball.lastTouch = team; m.ball.rolling = false;
  m.phase = 'kickoff'; m.phaseT = 0; m.goalInfo = null;
  m.controlled = m.players.indexOf(fw);
}

function teamPlayers(m, team) { return m.players.filter((p) => p.team === team); }
function ballCarrier(m) { return m.players.find((p) => p.hasBall) || null; }

function nearestTo(m, x, z, team, exclude) {
  let best = null, bd = 1e9;
  for (const p of m.players) {
    if (team !== undefined && p.team !== team) continue;
    if (exclude && p === exclude) continue;
    const d = dist(p.x, p.z, x, z);
    if (d < bd) { bd = d; best = p; }
  }
  return { p: best, d: bd };
}

function goalCenter(team) { return { x: team === TEAM.RED ? 34 : -34, z: 0 }; }
function ownGoalCenter(team) { return { x: team === TEAM.RED ? -34 : 34, z: 0 }; }

// --- ball actions ---------------------------------------------------------

function kickBall(m, p, tx, tz, power, height, kind) {
  const dx = tx - m.ball.x, dz = tz - m.ball.z;
  const d = Math.hypot(dx, dz) || 1;
  const sp = clamp(power, 4, 26);
  m.ball.vx = (dx / d) * sp; m.ball.vz = (dz / d) * sp;
  m.ball.vh = height || 0;
  m.ball.rolling = true;
  m.ball.kind = kind || 'loose';
  p.hasBall = false;
  p.kickCd = 0.45;
  m.ball.lastTouch = p.team;
}

function shootAtGoal(m, p) {
  const target = goalCenter(p.team); // the goal this team attacks
  const gz = (m.rng() * 2 - 1) * (GOAL_W / 2 - 1.1); // aim at a corner, on target
  const err = (m.rng() * 2 - 1) * 0.9;
  kickBall(m, p, target.x, gz + err, 19 + m.rng() * 5, 2.2 + m.rng() * 2.4, 'shot');
  m.stats.shots[p.team]++;
}

function passTo(m, p, mate) {
  // Lead the pass slightly ahead of the receiver.
  const lx = mate.x + mate.vx * 0.35, lz = mate.z + mate.vz * 0.35;
  const d = dist(p.x, p.z, lx, lz);
  kickBall(m, p, lx, lz, clamp(d * 1.15 + 3, 6, 15), 0.4, 'pass');
}

function bestPassTarget(m, p) {
  let best = null, bs = -1e9;
  for (const mate of teamPlayers(m, p.team)) {
    if (mate === p) continue;
    const fwd = (mate.x - p.x) * (p.team === TEAM.RED ? 1 : -1);
    const open = nearestTo(m, mate.x, mate.z, 1 - p.team).d;
    const d = dist(p.x, p.z, mate.x, mate.z);
    const s = fwd * 1.6 + open * 2.2 - d * 0.55 + (mate.role === 'FW' ? 3 : 0);
    if (s > bs) { bs = s; best = mate; }
  }
  return best;
}

// --- movement --------------------------------------------------------------

function moveToward(m, p, tx, tz, maxSpeed, dt, sprint) {
  const dx = tx - p.x, dz = tz - p.z;
  const d = Math.hypot(dx, dz);
  let sp = maxSpeed;
  if (sprint && p.stamina > 0.08) {
    sp *= 1.38; p.stamina = Math.max(0, p.stamina - dt * 0.22); p.sprinting = true;
  } else {
    p.sprinting = false;
    p.stamina = Math.min(1, p.stamina + dt * 0.09);
  }
  if (d > 0.05) {
    const want = Math.min(sp, d / dt);
    p.vx = (dx / d) * want; p.vz = (dz / d) * want;
    p.face = Math.atan2(-dz, dx); // facing: atan2 of -z because z grows toward viewer
  } else { p.vx = 0; p.vz = 0; }
  p.x = clamp(p.x + p.vx * dt, -FIELD_W / 2 + 0.6, FIELD_W / 2 - 0.6);
  p.z = clamp(p.z + p.vz * dt, -FIELD_H / 2 + 0.6, FIELD_H / 2 - 0.6);
  p.speed = Math.hypot(p.vx, p.vz);
  if (p.speed > 0.4) p.runPhase += dt * p.speed * 1.9;
}

function decide(m, p, dt) {
  const carrier = ballCarrier(m);
  const atk = p.team === TEAM.RED ? 1 : -1; // attacking direction
  const oppGoal = goalCenter(p.team);
  const b = m.ball;

  if (p.role === 'GK') {
    // With the ball: distribute to a defender quickly.
    if (carrier === p) {
      const mate = bestPassTarget(m, p);
      if (mate && p.kickCd <= 0) { passTo(m, p, mate); return; }
      const up = teamPlayers(m, p.team).find((q) => q.role === 'DF');
      if (up && p.kickCd <= 0) { passTo(m, p, up); return; }
    }
    // Hold the line, shuffle with the ball, rush a close loose ball.
    const gx = ownGoalCenter(p.team).x + (p.team === TEAM.RED ? 1.2 : -1.2);
    const tz = clamp(b.z * 0.5, -2.8, 2.8);
    const ballSpeed = Math.hypot(b.vx, b.vz);
    // Only rush a slow loose ball — a 20 u/s shot is past him before he moves.
    if (!carrier && ballSpeed < 8 && dist(p.x, p.z, b.x, b.z) < 4.5 && Math.abs(b.x - gx) < 10) {
      moveToward(m, p, b.x, b.z, 6.4, dt, true);
    } else {
      moveToward(m, p, gx, tz, 4.6, dt, false);
    }
    return;
  }

  if (carrier === p) {
    // With the ball: drive at goal, pass if pressed, shoot in range.
    const dg = dist(p.x, p.z, oppGoal.x, oppGoal.z);
    const press = nearestTo(m, p.x, p.z, 1 - p.team).d;
    const angleOk = Math.abs(Math.atan2(oppGoal.z - p.z, (oppGoal.x - p.x) * atk)) < 0.6;
    if (dg < 15 && angleOk && p.kickCd <= 0 && m.rng() < 0.75) { shootAtGoal(m, p); return; }
    if ((press < 2.4 || dg > 26) && p.kickCd <= 0 && m.rng() < 0.5) {
      const mate = bestPassTarget(m, p);
      if (mate && (press < 2.4 || m.rng() < 0.35)) { passTo(m, p, mate); return; }
    }
    // Dribble: head for goal, but swing wide around the nearest defender.
    let tx = oppGoal.x, tz = clamp(p.z * 0.7, -14, 14);
    const def = nearestTo(m, p.x, p.z, 1 - p.team).p;
    if (def && dist(p.x, p.z, def.x, def.z) < 3.2) {
      tz += (p.z >= def.z ? 1 : -1) * 4.5;
    }
    moveToward(m, p, tx, tz, 5.4, dt, press < 4);
    return;
  }

  if (carrier && carrier.team === p.team) {
    // Off the ball: push into space ahead of the carrier.
    const fwd = clamp(carrier.x * 0.35 + p.homeX * 0.65 + atk * 4, -30, 30);
    const side = clamp(p.homeZ + (b.z - p.homeZ) * 0.25, -19, 19);
    moveToward(m, p, fwd, side, 4.8, dt, false);
    return;
  }

  // Defending: nearest two press, the rest hold a shifted shape.
  const rank = teamPlayers(m, p.team)
    .filter((q) => q.role !== 'GK')
    .sort((a, c) => dist(a.x, a.z, b.x, b.z) - dist(c.x, c.z, b.x, b.z));
  const pressIdx = rank.indexOf(p);
  if (pressIdx === 0 || pressIdx === 1) {
    const chase = carrier ? carrier : b;
    const tx = carrier ? carrier.x : b.x, tz = carrier ? carrier.z : b.z;
    moveToward(m, p, tx, tz, pressIdx === 0 ? 6.6 : 5.6, dt, pressIdx === 0);
    // Tackle: close on the carrier and the ball comes loose.
    if (carrier && carrier.team !== p.team && p.tackleCd <= 0 && dist(p.x, p.z, carrier.x, carrier.z) < 1.15) {
      p.tackleCd = 0.8;
      carrier.hasBall = false;
      m.ball.rolling = true;
      m.ball.kind = 'loose';
      const a = m.rng() * Math.PI * 2;
      m.ball.vx = Math.cos(a) * 3.2; m.ball.vz = Math.sin(a) * 3.2;
      m.ball.lastTouch = p.team;
    }
  } else {
    const sx = clamp(p.homeX + b.x * 0.32, -30, 30);
    const sz = clamp(p.homeZ + b.z * 0.3, -19, 19);
    moveToward(m, p, sx, sz, 4.6, dt, false);
  }
}

// --- human control ---------------------------------------------------------

export function setInput(m, ix, iz, kick, sprint) {
  m.input = { ix, iz, kick, sprint };
  // Any real input marks the human as active; without it for 2s the AI takes
  // the controlled player back (headless / attract mode).
  if (ix || iz || kick || sprint) m.humanT = m.clock;
}

export function controlStep(m, dt) {
  const humanActive = m.clock - (m.humanT ?? -99) < 2;
  if (!humanActive) return; // AI drives the controlled player instead
  const p = m.players[m.controlled];
  if (!p || m.phase !== 'play') return;
  const inp = m.input || { ix: 0, iz: 0, kick: false, sprint: false };
  const mag = Math.hypot(inp.ix, inp.iz);
  if (mag > 0.05) {
    const nx = inp.ix / mag, nz = inp.iz / mag;
    let sp = 5.6;
    if (inp.sprint && p.stamina > 0.08) { sp *= 1.38; p.stamina = Math.max(0, p.stamina - dt * 0.22); p.sprinting = true; }
    else { p.sprinting = false; p.stamina = Math.min(1, p.stamina + dt * 0.09); }
    p.vx = nx * sp; p.vz = nz * sp;
    p.face = Math.atan2(-nz, nx);
    p.x = clamp(p.x + p.vx * dt, -FIELD_W / 2 + 0.6, FIELD_W / 2 - 0.6);
    p.z = clamp(p.z + p.vz * dt, -FIELD_H / 2 + 0.6, FIELD_H / 2 - 0.6);
    p.speed = sp;
    p.runPhase += dt * sp * 1.9;
  } else {
    p.vx = 0; p.vz = 0; p.speed = 0; p.sprinting = false;
    p.stamina = Math.min(1, p.stamina + dt * 0.09);
  }
  if (inp.kick && p.hasBall && p.kickCd <= 0) {
    const dg = dist(p.x, p.z, goalCenter(p.team).x, goalCenter(p.team).z);
    if (dg < 19) shootAtGoal(m, p);
    else { const mate = bestPassTarget(m, p); if (mate) passTo(m, p, mate); }
  }
  // Auto-switch control when the human is NOT steering: to the ball carrier
  // when red has it, else to the red player nearest the ball. Never yank
  // control away mid-steer — that breaks a WASD run and the playtest.
  const carrier = ballCarrier(m);
  if (mag <= 0.05) {
    if (carrier && carrier.team === TEAM.RED && carrier !== p) {
      m.controlled = m.players.indexOf(carrier);
    } else if (!carrier || carrier.team !== TEAM.RED) {
      const near = nearestTo(m, m.ball.x, m.ball.z, TEAM.RED);
      if (near.p && near.p !== p && near.d < 9) m.controlled = m.players.indexOf(near.p);
    }
  }
}

// --- main step ---------------------------------------------------------------

export function step(m, dt) {
  m.events.length = 0;
  m.stepCount++;
  if (m.phase === 'fulltime') return m.events;
  m.clock += dt;
  m.phaseT += dt;
  for (const p of m.players) { p.kickCd = Math.max(0, p.kickCd - dt); p.tackleCd = Math.max(0, p.tackleCd - dt); p.saveCd = Math.max(0, (p.saveCd || 0) - dt); }

  if (m.phase === 'kickoff') {
    if (m.phaseT > 0.9) { m.phase = 'play'; m.phaseT = 0; }
    return m.events;
  }

  if (m.phase === 'goal') {
    // Celebration: scorer jumps, teammates gather.
    for (const p of m.players) {
      if (p.celebrate > 0) p.celebrate = Math.max(0, p.celebrate - dt);
    }
    if (m.phaseT > 3.2) {
      resetKickoff(m, m.goalInfo ? 1 - m.goalInfo.team : TEAM.RED);
      m.events.push({ type: 'kickoff' });
    }
    // Ball sits in the net, gently settling.
    m.ball.vx *= 0.9; m.ball.vz *= 0.9;
    m.ball.x += m.ball.vx * dt; m.ball.z += m.ball.vz * dt;
    if (m.ball.h > 0) { m.ball.vh -= 9.8 * dt; m.ball.h = Math.max(0, m.ball.h + m.ball.vh * dt); }
    return m.events;
  }

  // play
  if (m.clock >= MATCH_LEN - 1e-6) {
    m.phase = 'fulltime'; m.phaseT = 0;
    m.events.push({ type: 'fulltime' });
    return m.events;
  }

  m.aiT += dt;
  const decideNow = m.aiT >= 0.22;
  if (decideNow) m.aiT = 0;
  const humanActive = m.clock - (m.humanT ?? -99) < 2;
  // Rotate the iteration order each step: whoever decides first would
  // otherwise get a systematic edge (first move + first rng draws), and
  // with a fixed array order that edge always belonged to one team.
  const off = m.stepCount % m.players.length;
  for (let k = 0; k < m.players.length; k++) {
    const p = m.players[(k + off) % m.players.length];
    if (p === m.players[m.controlled] && p.team === TEAM.RED && humanActive) continue; // human
    if (decideNow || p.role === 'GK') decide(m, p, dt);
    else { // keep running toward the last target at current velocity
      p.x = clamp(p.x + p.vx * dt, -FIELD_W / 2 + 0.6, FIELD_W / 2 - 0.6);
      p.z = clamp(p.z + p.vz * dt, -FIELD_H / 2 + 0.6, FIELD_H / 2 - 0.6);
      p.speed = Math.hypot(p.vx, p.vz);
      if (p.speed > 0.4) p.runPhase += dt * p.speed * 1.9;
    }
  }
  controlStep(m, dt);

  // Ball physics.
  const b = m.ball;
  const carrier = ballCarrier(m);
  if (carrier) {
    const fx = Math.cos(carrier.face), fz = -Math.sin(carrier.face);
    b.x = carrier.x + fx * 0.62; b.z = carrier.z + fz * 0.62;
    b.vx = carrier.vx; b.vz = carrier.vz;
    b.lastTouch = carrier.team;
    b.rolling = carrier.speed > 0.5;
    m.stats.possession[carrier.team] += dt;
  } else {
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > 0.01) {
      const dec = 2.1 * dt;
      const ns = Math.max(0, sp - dec);
      b.vx = (b.vx / sp) * ns; b.vz = (b.vz / sp) * ns;
      b.x += b.vx * dt; b.z += b.vz * dt;
      b.rolling = ns > 0.4;
    } else { b.rolling = false; }
    if (b.h > 0 || b.vh > 0) {
      b.vh -= 14 * dt; b.h = Math.max(0, b.h + b.vh * dt);
      if (b.h === 0) b.vh = 0;
    }
    // Goalkeeper save: a fast ball heading for his goal gets parried or caught.
    // Control only switches to a red GK catch when the human is not
    // actively steering another player (never yank control mid-steer).
    const steering = m.clock - (m.humanT ?? -99) < 2 && Math.hypot(m.input?.ix || 0, m.input?.iz || 0) > 0.05;
    for (const gk of m.players.filter((p) => p.role === 'GK')) {
      const toward = (gk.team === TEAM.RED && b.vx < -2.5) || (gk.team === TEAM.BLUE && b.vx > 2.5);
      const d = dist(b.x, b.z, gk.x, gk.z);
      if (toward && d < 1.0 && (gk.saveCd || 0) <= 0) {
        if (d < 0.6 || m.rng() < 0.5) {
          gk.saveCd = 0.7;
          if (m.rng() < 0.25) {
            gk.hasBall = true; b.vx = 0; b.vz = 0; b.vh = 0; b.rolling = false; b.kind = 'loose';
            if (!steering && gk.team === TEAM.RED) m.controlled = m.players.indexOf(gk);
          } else {
            b.vx = -b.vx * 0.35 + (gk.x - b.x) * 0.6;
            b.vz += (m.rng() * 2 - 1) * 7;
            b.vh = 1.4; b.kind = 'loose';
          }
        }
      }
    }
    // Sidelines: bounce back in. Goal lines: bounce unless a SHOT crosses
    // inside the mouth (a pass that runs through is a goal kick, not a goal).
    if (Math.abs(b.z) > FIELD_H / 2 - 0.16) { b.z = Math.sign(b.z) * (FIELD_H / 2 - 0.16); b.vz *= -0.55; }
    if (Math.abs(b.x) > FIELD_W / 2 - 0.16) {
      const inMouth = Math.abs(b.z) < GOAL_W / 2;
      if (inMouth && b.kind === 'shot') {
        // GOAL
        const team = b.x > 0 ? TEAM.RED : TEAM.BLUE;
        m.score[team]++;
        const scorer = m.players.find((p) => p.team === team && p.role === 'FW') || teamPlayers(m, team)[0];
        m.goalInfo = { team, scorer: scorer ? scorer.num : 0 };
        m.stats.scorers.push({ team, num: m.goalInfo.scorer, clock: m.clock });
        m.phase = 'goal'; m.phaseT = 0;
        if (scorer) scorer.celebrate = 3.2;
        m.events.push({ type: 'goal', team, scorer: m.goalInfo.scorer });
        return m.events;
      }
      b.x = Math.sign(b.x) * (FIELD_W / 2 - 0.16); b.vx *= -0.55; b.kind = 'loose';
    }
    // Loose ball pickup (trapping a pass needs a ball slow enough to control).
    if (Math.hypot(b.vx, b.vz) < 13) {
      const near = nearestTo(m, b.x, b.z);
      if (near.p && near.d < 1.05) {
        near.p.hasBall = true;
        near.p.face = Math.atan2(-(b.z - near.p.z), b.x - near.p.x) || near.p.face;
        b.lastTouch = near.p.team;
        if (!steering && near.p.team === TEAM.RED) m.controlled = m.players.indexOf(near.p);
      }
    }
  }
  return m.events;
}

export function formatClock(t) {
  const s = Math.max(0, Math.min(MATCH_LEN, Math.floor(t)));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function snapshot(m) {
  return {
    clock: m.clock, clockText: formatClock(m.clock),
    score: [...m.score], phase: m.phase, phaseT: m.phaseT,
    goalInfo: m.goalInfo ? { ...m.goalInfo } : null,
    stats: { shots: [...m.stats.shots], possession: [...m.stats.possession], scorers: m.stats.scorers.map((s) => ({ ...s })) },
    ball: { ...m.ball },
    controlled: m.controlled,
    players: m.players.map((p) => ({
      team: p.team, num: p.num, role: p.role, x: p.x, z: p.z,
      face: p.face, speed: p.speed, runPhase: p.runPhase,
      stamina: p.stamina, hasBall: p.hasBall, celebrate: p.celebrate,
      height: p.height, skin: p.skin, hair: p.hair, hairStyle: p.hairStyle,
    })),
  };
}
