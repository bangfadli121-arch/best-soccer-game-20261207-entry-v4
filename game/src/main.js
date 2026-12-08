// main.js — Night Derby boot: sim + renderer + broadcast HUD + input.
// Match: 5v5, RIMBA FC (red) vs GARUDA FC (blue), 2 minutes. You control the
// red player nearest the ball (WASD/arrows, Space/click shoot or pass,
// Shift sprint, P pause, R restart). AI runs both teams otherwise.

import * as THREE from 'three';
import { createMatch, step, setInput, snapshot, formatClock, MATCH_LEN, TEAM } from './sim.js';
import { Renderer } from './render.js';
import { ensureAudio, whistle, kickThump, crowdCheer } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '7', 10);
const shot = params.get('shot') || null; // kickoff | play | goal | fulltime
const fast = parseInt(params.get('fast') || '1', 10);
const lowfx = params.get('lowfx') === '1'; // cheap render for headless logic checks; screenshots use full quality

const canvas = document.getElementById('pitch');
const hud = {
  score: document.getElementById('score'),
  clock: document.getElementById('clock'),
  banner: document.getElementById('goal-banner'),
  bannerTeam: document.getElementById('goal-team'),
  fulltime: document.getElementById('fulltime-panel'),
  ftScore: document.getElementById('ft-score'),
  ftStats: document.getElementById('ft-stats'),
  pause: document.getElementById('pause-panel'),
  confetti: document.getElementById('confetti'),
  hint: document.getElementById('hint'),
};

let match = createMatch(seed);
let renderer;
try {
  renderer = new Renderer(canvas, { lowfx });
} catch (err) {
  document.getElementById('fatal').textContent = 'WebGL tidak tersedia: ' + err.message;
  throw err;
}

function resize() {
  renderer.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

// --- input -------------------------------------------------------------------
const keys = new Set();
let paused = false;
let mouseDown = false;

function readInput() {
  let ix = 0, iz = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) iz -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) iz += 1;
  return {
    ix, iz,
    kick: keys.has('Space') || mouseDown,
    sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
  };
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  ensureAudio();
  if (e.code === 'KeyP') { paused = !paused; hud.pause.classList.toggle('show', paused); }
  if (e.code === 'KeyR') restart();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('mousedown', () => { mouseDown = true; ensureAudio(); });
window.addEventListener('mouseup', () => { mouseDown = false; });
document.getElementById('again').addEventListener('click', restart);

function restart() {
  match = createMatch(seed + ((Math.random() * 1000) | 0));
  hud.fulltime.classList.remove('show');
  hud.banner.classList.remove('show');
  hud.pause.classList.remove('show');
  paused = false;
  updateHud(snapshot(match));
}

// --- HUD -----------------------------------------------------------------------
function updateHud(snap) {
  hud.score.textContent = `${snap.score[0]} - ${snap.score[1]}`;
  hud.clock.textContent = snap.clockText;
}

function showGoal(team, num, sticky = false) {
  hud.bannerTeam.textContent = team === TEAM.RED ? `RIMBA FC  •  #${num}` : `GARUDA FC  •  #${num}`;
  hud.banner.classList.add('show');
  spawnConfetti(sticky);
  crowdCheer();
  // Screenshot scenarios pass sticky=true: under SwiftShader a frame can take
  // >2.6s wall time, so the auto-hide would fire before the shutter.
  if (!sticky) setTimeout(() => hud.banner.classList.remove('show'), 2600);
}

function spawnConfetti(sticky = false) {
  const box = hud.confetti;
  box.innerHTML = '';
  const colors = ['#ff4d4d', '#5ea8ff', '#ffd24a', '#7dffb0', '#ffffff', '#ff8a5a'];
  for (let i = 0; i < 90; i++) {
    const d = document.createElement('i');
    d.style.left = `${Math.random() * 100}%`;
    d.style.background = colors[i % colors.length];
    d.style.animationDelay = `${Math.random() * 0.7}s`;
    d.style.animationDuration = `${1.6 + Math.random() * 1.4}s`;
    d.style.transform = `rotate(${Math.random() * 360}deg)`;
    box.appendChild(d);
  }
  if (!sticky) setTimeout(() => { box.innerHTML = ''; }, 3600);
}

function showFulltime(snap) {
  hud.ftScore.textContent = `${snap.score[0]} - ${snap.score[1]}`;
  const poss = snap.stats.possession;
  const tot = Math.max(1, poss[0] + poss[1]);
  const p0 = Math.round((poss[0] / tot) * 100);
  const scorers = snap.stats.scorers.length
    ? snap.stats.scorers.map((s) => `${s.team === TEAM.RED ? 'RIMBA' : 'GARUDA'} #${s.num} — ${formatClock(s.clock)}`).join('<br>')
    : 'Tidak ada gol';
  hud.ftStats.innerHTML =
    `Tembakan &nbsp; <b>${snap.stats.shots[0]} - ${snap.stats.shots[1]}</b><br>` +
    `Penguasaan bola &nbsp; <b>${p0}% - ${100 - p0}%</b><br><br>` +
    `<span class="scorers">${scorers}</span>`;
  hud.fulltime.classList.add('show');
  whistle(3);
}

// --- scenarios (?shot=) for screenshots + tests ---------------------------------
function applyShot(name) {
  if (name === 'play') {
    // Jump to a live mid-match moment.
    for (let i = 0; i < 25 * 60; i++) step(match, 1 / 60);
  } else if (name === 'goal') {
    for (let i = 0; i < 24 * 60; i++) step(match, 1 / 60);
    // Force a goal for the frame: put the ball in the blue net, celebrate.
    // Scorer is the red FW, #5 (numbers run 1-5 per team; the old code used
    // a nonexistent #9, so nobody celebrated and the camera had no scorer).
    match.ball.x = 33.0; match.ball.z = 0.5; match.ball.vx = 3; match.ball.vz = 0;
    match.score[0] = 1;
    match.goalInfo = { team: TEAM.RED, scorer: 5 };
    match.stats.scorers.push({ team: TEAM.RED, num: 5, clock: match.clock });
    match.stats.shots[0]++;
    match.phase = 'goal'; match.phaseT = 0.4;
    const scorer = match.players.find((p) => p.team === TEAM.RED && p.num === 5);
    if (scorer) {
      // Teleport the scorer into the frame, in front of the goal, facing the
      // broadcast camera (south, +z) with arms up — the old shot framed only
      // the net and the keeper.
      scorer.x = 30.2; scorer.z = 2.6; scorer.vx = 0; scorer.vz = 0;
      scorer.face = -Math.PI / 2;
      scorer.celebrate = 3.2;
    }
    showGoal(TEAM.RED, 5, true); // sticky: banner + confetti stay for the shutter
  } else if (name === 'fulltime') {
    for (let i = 0; i < MATCH_LEN * 60; i++) step(match, 1 / 60);
    if (match.score[0] === 0 && match.score[1] === 0) { match.score = [2, 1]; }
    const snap = snapshot(match);
    updateHud(snap);
    showFulltime(snap);
  }
}

// --- main loop -------------------------------------------------------------------
const DT = 1 / 60;
let acc = 0;
let last = performance.now();
let frames = 0;
let lastKick = false;

function frame(now) {
  requestAnimationFrame(frame);
  // dt cap scales with fast: at fast=1 it stays 0.1s (spiral protection on
  // real machines); the headless playtest runs fast=8 so the sim can catch
  // up instead of crawling at ~0.1x realtime under SwiftShader.
  let dt = Math.min(0.1 * fast, (now - last) / 1000);
  last = now;
  frames++;

  if (!paused) {
    setInput(match, ...(() => { const i = readInput(); return [i.ix, i.iz, i.kick, i.sprint]; })());
    acc += dt;
    let n = 0;
    while (acc >= DT && n < 8 * fast) {
      const evs = step(match, DT);
      for (const ev of evs) {
        if (ev.type === 'goal') showGoal(ev.team, ev.scorer);
        if (ev.type === 'fulltime') showFulltime(snapshot(match));
      }
      acc -= DT;
      n++;
    }
    if (n >= 8 * fast) acc = 0;
    const inp = readInput();
    if (inp.kick && !lastKick) kickThump();
    lastKick = inp.kick;
  }

  const snap = snapshot(match);
  updateHud(snap);
  renderer.update(snap, dt);
  if (frames === 5) window.__GAME__.ready = true;
}

if (shot) applyShot(shot);
renderer.snapCamera(snapshot(match)); // scenario jumps start framed, not mid-lerp
updateHud(snapshot(match));
whistle(1);

window.__GAME__ = {
  version: 'night-derby-v4',
  ready: false,
  frames: () => frames,
  state: () => snapshot(match),
  info: () => renderer.info(),
  shot: (name) => { match = createMatch(seed); applyShot(name); renderer.snapCamera(snapshot(match)); updateHud(snapshot(match)); },
  debug: () => ({ humanT: match.humanT, input: match.input, phase: match.phase, controlled: match.controlled, clock: match.clock, cam: renderer.camera.position.toArray().map((v) => +v.toFixed(1)), camTgt: [renderer.camTarget.x, renderer.camTarget.y, renderer.camTarget.z].map((v) => +v.toFixed(1)), ball: [match.ball.x, match.ball.z].map((v) => +v.toFixed(1)) }),
  fastForward: (seconds) => {
    const steps = Math.round(seconds * 60);
    for (let i = 0; i < steps; i++) step(match, DT);
    return snapshot(match);
  },
  restart: () => restart(),
};

requestAnimationFrame(frame);
