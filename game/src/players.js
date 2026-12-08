// players.js — builds a footballer that reads as an athlete, not a toy.
// Realistic ~7.5-head proportions, smooth organic parts (lathe torso, capsule
// limbs, sphere head + hair), kit-coloured jersey/shorts/socks/boots, shirt
// numbers on chest and back, and a procedural run cycle.

import * as THREE from 'three';
import { paintNumber } from './textures.js';

const JERSEY = [0xd21f2c, 0x1e5fd6]; // RIMBA red, GARUDA blue
const SHORTS = [0xf2f2f2, 0xf2f2f2];
const SOCKS = [0xd21f2c, 0x1e5fd6];
const BOOT = 0x141414;

const matCache = new Map();
function mat(color, rough = 0.72) {
  const key = `${color}|${rough}`;
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.04 }));
  }
  return matCache.get(key);
}

function capsule(r, len, color, rough) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), mat(color, rough));
  m.castShadow = true;
  return m;
}
function sphere(r, color, rough, w = 20, h = 14) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, w, h), mat(color, rough));
  m.castShadow = true;
  return m;
}

// Torso profile: hips -> waist -> chest -> shoulders, slightly flattened front-back.
// Slim athletic V-taper: narrow waist, broad chest, no bulbous belly.
function torsoGeo() {
  const pts = [];
  const prof = [
    [0.001, 0.00], [0.165, 0.00], [0.182, 0.06], [0.152, 0.24],
    [0.145, 0.36], [0.172, 0.50], [0.188, 0.60], [0.180, 0.68],
    [0.135, 0.76], [0.001, 0.78],
  ];
  for (const [r, y] of prof) pts.push(new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, 20);
  g.scale(1, 1, 0.66);
  return g;
}

// Thin trim ring (sock stripes, sleeve cuffs, jersey hem).
function trimRing(radius, tube, color = 0xffffff) {
  const m = new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, 8, 20),
    new THREE.MeshStandardMaterial({ color, roughness: 0.6 }),
  );
  m.rotation.x = Math.PI / 2;
  return m;
}

function numberPlane(num, w, h, color = '#ffffff') {
  const tex = new THREE.CanvasTexture(paintNumber(num, color));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  return m;
}

// Hair styles: 0 short cap, 1 buzz (thin cap), 2 curly (bumpy sphere).
function hairMesh(style, color, headR) {
  let g;
  if (style === 2) {
    g = new THREE.SphereGeometry(headR * 1.06, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62);
  } else {
    g = new THREE.SphereGeometry(headR * 1.03, 16, 10, 0, Math.PI * 2, 0, Math.PI * (style === 1 ? 0.42 : 0.55));
  }
  const m = new THREE.Mesh(g, mat(color, 0.9));
  m.position.y = headR * 0.12;
  if (style === 2) m.scale.set(1, 0.92, 1);
  return m;
}

export function buildPlayer(p) {
  const team = p.team;
  const jersey = JERSEY[team], shorts = SHORTS[team], socks = SOCKS[team];
  const s = p.height / 1.8; // scale everything to the player's height
  const g = new THREE.Group();
  const parts = {};

  // --- legs: thigh (shorts) -> knee -> shin (sock) -> boot --------------
  // Long athletic legs: hip pivot at 0.96 of the 1.90 visual height.
  function leg(side) { // side: -1 left, +1 right
    const hip = new THREE.Group();
    hip.position.set(side * 0.085 * s, 0.96 * s, 0);
    const thigh = capsule(0.058 * s, 0.32 * s, shorts);
    thigh.position.y = -0.20 * s;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.44 * s;
    const shin = capsule(0.047 * s, 0.32 * s, socks);
    shin.position.y = -0.20 * s;
    knee.add(shin);
    // Sock stripes: two white rings on the shin.
    const stripe1 = trimRing(0.052 * s, 0.009 * s);
    stripe1.position.y = -0.10 * s;
    knee.add(stripe1);
    const stripe2 = trimRing(0.052 * s, 0.009 * s);
    stripe2.position.y = -0.16 * s;
    knee.add(stripe2);
    const boot = sphere(0.075 * s, BOOT, 0.5);
    boot.scale.set(1, 0.55, 1.9);
    boot.position.set(0, -0.46 * s, 0.045 * s);
    knee.add(boot);
    hip.add(knee);
    g.add(hip);
    return { hip, knee };
  }
  parts.legL = leg(-1);
  parts.legR = leg(1);

  // --- torso (lathe jersey) + numbers ------------------------------------
  const torso = new THREE.Mesh(torsoGeo(), mat(jersey, 0.66));
  torso.castShadow = true;
  torso.position.y = 0.96 * s;
  torso.scale.setScalar(s);
  g.add(torso);
  parts.torso = torso;

  // Jersey hem trim: thin white ring at the bottom of the shirt.
  const hem = trimRing(0.175 * s, 0.011 * s);
  hem.position.y = 0.99 * s;
  hem.scale.set(1, 0.66, 1); // match the lathe's front-back flattening (local Y -> world Z after the ring's X rotation)
  g.add(hem);

  const chestNum = numberPlane(p.num, 0.15 * s, 0.15 * s);
  chestNum.position.set(0, 1.42 * s, 0.145 * s);
  g.add(chestNum);
  const backNum = numberPlane(p.num, 0.28 * s, 0.28 * s);
  backNum.position.set(0, 1.42 * s, -0.145 * s);
  backNum.rotation.y = Math.PI;
  g.add(backNum);

  // --- shoulders / arms: upper (jersey) -> elbow -> forearm (skin) -------
  function arm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.20 * s, 1.60 * s, 0);
    const upper = capsule(0.052 * s, 0.22 * s, jersey);
    upper.position.y = -0.14 * s;
    shoulder.add(upper);
    // Sleeve cuff: white ring at the end of the sleeve.
    const cuff = trimRing(0.056 * s, 0.008 * s);
    cuff.position.y = -0.27 * s;
    shoulder.add(cuff);
    const elbow = new THREE.Group();
    elbow.position.y = -0.30 * s;
    const fore = capsule(0.044 * s, 0.22 * s, p.skin);
    fore.position.y = -0.14 * s;
    elbow.add(fore);
    const hand = sphere(0.045 * s, p.skin, 0.6);
    hand.position.y = -0.30 * s;
    elbow.add(hand);
    shoulder.add(elbow);
    g.add(shoulder);
    return { shoulder, elbow };
  }
  parts.armL = arm(-1);
  parts.armR = arm(1);

  // --- neck + head + hair --------------------------------------------------
  // Smaller head (r 0.105) on the taller frame: ~1:8.5 head-to-height, athlete read.
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * s, 0.055 * s, 0.09 * s, 12), mat(p.skin, 0.6));
  neck.position.y = 1.73 * s;
  neck.castShadow = true;
  g.add(neck);
  const headG = new THREE.Group();
  headG.position.y = 1.83 * s;
  const head = sphere(0.105 * s, p.skin, 0.55);
  headG.add(head);
  headG.add(hairMesh(p.hairStyle, p.hair, 0.105 * s));
  // Nose hint: tiny flattened sphere, keeps the face from reading as a ball.
  const nose = sphere(0.02 * s, p.skin, 0.55);
  nose.scale.set(0.7, 1, 1.4);
  nose.position.set(0, -0.01 * s, 0.105 * s);
  headG.add(nose);
  g.add(headG);
  parts.head = headG;

  // --- active-player marker: small chevron above the head -----------------
  const marker = new THREE.Mesh(
    new THREE.ConeGeometry(0.09 * s, 0.14 * s, 4),
    new THREE.MeshBasicMaterial({ color: team === 0 ? 0xffd24a : 0x6aa8ff }),
  );
  marker.rotation.x = Math.PI;
  marker.position.y = 2.22 * s;
  marker.visible = false;
  g.add(marker);
  parts.marker = marker;

  g.userData.parts = parts;
  g.userData.height = p.height;
  return g;
}

// Procedural animation. `snap` is the sim snapshot row for this player.
// phase = run cycle position, speed in units/s, celebrate 0..3.2s.
export function posePlayer(mesh, snap, dt, time) {
  const parts = mesh.userData.parts;
  const speed = snap.speed;
  const s = mesh.userData.height / 1.8;
  const ph = snap.runPhase;

  if (snap.celebrate > 0) {
    // Arms up, little jumps.
    const jump = Math.max(0, Math.sin(time * 7)) * 0.16;
    mesh.position.y = jump;
    parts.armL.shoulder.rotation.z = 2.5;
    parts.armR.shoulder.rotation.z = -2.5;
    parts.armL.shoulder.rotation.x = 0.2;
    parts.armR.shoulder.rotation.x = 0.2;
    parts.legL.hip.rotation.x = -0.15;
    parts.legR.hip.rotation.x = 0.1;
    parts.torso.rotation.x = -0.06;
    return;
  }
  mesh.position.y = 0;

  const amp = Math.min(1, speed / 5.5); // 0 idle -> 1 full run
  const swing = Math.sin(ph) * 0.62 * amp;
  const swing2 = Math.sin(ph + Math.PI) * 0.62 * amp;
  // Legs: thigh swings, knee bends when the leg swings back / lifts.
  parts.legL.hip.rotation.x = swing;
  parts.legR.hip.rotation.x = swing2;
  parts.legL.knee.rotation.x = Math.max(0, -Math.sin(ph + 0.9)) * 0.9 * amp + 0.06;
  parts.legR.knee.rotation.x = Math.max(0, -Math.sin(ph + Math.PI + 0.9)) * 0.9 * amp + 0.06;
  // Arms counter-swing, elbows bent.
  parts.armL.shoulder.rotation.x = swing2 * 0.75;
  parts.armR.shoulder.rotation.x = swing * 0.75;
  parts.armL.shoulder.rotation.z = 0.12;
  parts.armR.shoulder.rotation.z = -0.12;
  parts.armL.elbow.rotation.x = -0.55 - amp * 0.35;
  parts.armR.elbow.rotation.x = -0.55 - amp * 0.35;
  // Torso leans into the run, bobs a little.
  parts.torso.rotation.x = 0.04 + amp * 0.14;
  parts.head.rotation.x = -(0.02 + amp * 0.10);
  mesh.position.y = Math.abs(Math.cos(ph)) * 0.035 * amp * s;
}
