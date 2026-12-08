// players.js — articulated footballer: every body segment reads on its own.
// Reference: real kicking footballer — head + hair, neck, jersey torso with
// wide shoulders, short sleeves + bare forearms with elbows, shorts block,
// bare thighs, KNEES, long socks, boots pointing forward. Strong colour
// breaks (jersey / white shorts / skin thigh / sock shin / black boot) so the
// silhouette reads as a HUMAN at broadcast distance, not a blob.
// Same public API as before: buildPlayer(p), posePlayer(mesh, snap, dt, time)
// with parts {legL,legR}{hip,knee}, torso, {armL,armR}{shoulder,elbow}, head, marker.

import * as THREE from 'three';
import { paintNumber, paintJersey } from './textures.js';

const JERSEY = [0xd21f2c, 0x1e5fd6]; // RIMBA red, GARUDA blue
const JERSEY_HEX = ['#d21f2c', '#1e5fd6'];
const JERSEY_ACCENT = ['rgba(255,255,255,0.9)', 'rgba(120,220,255,0.9)'];
const SHORTS = [0xf2f2f2, 0xf2f2f2];
const SOCKS = [0xd21f2c, 0x1e5fd6];
// Boots: red team black boots, blue team red boots (eFootball contrast).
const BOOT = [0x141414, 0xc22730];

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

// Torso: wide chest -> narrow waist, ends at the waist so the shorts block
// below it reads as a separate piece. Front-back flattened.
function torsoGeo() {
  const prof = [
    [0.001, 0.00], [0.168, 0.00], [0.175, 0.08], [0.150, 0.22],
    [0.155, 0.34], [0.186, 0.48], [0.196, 0.58], [0.182, 0.66],
    [0.130, 0.72], [0.001, 0.74],
  ];
  const pts = prof.map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, 20);
  g.scale(1, 1, 0.70);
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
// Coverage reaches further down the back of the head so hair reads from
// behind, not just from the front.
function hairMesh(style, color, headR) {
  let g;
  if (style === 2) {
    g = new THREE.SphereGeometry(headR * 1.08, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.66);
  } else {
    g = new THREE.SphereGeometry(headR * 1.04, 16, 10, 0, Math.PI * 2, 0, Math.PI * (style === 1 ? 0.46 : 0.60));
  }
  const m = new THREE.Mesh(g, mat(color, 0.9));
  m.position.y = headR * 0.10;
  if (style === 2) m.scale.set(1, 0.94, 1);
  return m;
}

export function buildPlayer(p) {
  const team = p.team;
  const jersey = JERSEY[team], shorts = SHORTS[team], socks = SOCKS[team];
  // Slightly enlarged (x1.07) so segments read at broadcast distance.
  const s = (p.height / 1.8) * 1.07;
  const g = new THREE.Group();
  const parts = {};

  // --- legs: bare thigh (skin) -> KNEE BALL -> sock shin -> boot -----------
  // Hip pivots set wider so the two legs separate in the silhouette.
  function leg(side) { // side: -1 left, +1 right
    const hip = new THREE.Group();
    hip.position.set(side * 0.10 * s, 0.94 * s, 0);
    const thigh = capsule(0.064 * s, 0.26 * s, p.skin, 0.62);
    thigh.position.y = -0.17 * s;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.40 * s;
    // Knee ball: a visible joint, skin like a bare knee.
    const kneeBall = sphere(0.060 * s, p.skin, 0.62);
    knee.add(kneeBall);
    const shin = capsule(0.056 * s, 0.30 * s, socks);
    shin.position.y = -0.19 * s;
    knee.add(shin);
    // Sock stripes: two white rings on the shin.
    const stripe1 = trimRing(0.061 * s, 0.010 * s);
    stripe1.position.y = -0.10 * s;
    knee.add(stripe1);
    const stripe2 = trimRing(0.061 * s, 0.010 * s);
    stripe2.position.y = -0.17 * s;
    knee.add(stripe2);
    // Boot: bigger, clearly forward-pointing, black against the sock
    // (red for the blue team — eFootball contrast).
    const boot = sphere(0.082 * s, BOOT[team], 0.45);
    boot.scale.set(1, 0.58, 2.0);
    boot.position.set(0, -0.46 * s, 0.055 * s);
    knee.add(boot);
    hip.add(knee);
    g.add(hip);
    return { hip, knee };
  }
  parts.legL = leg(-1);
  parts.legR = leg(1);

  // --- shorts BLOCK: separate white piece at the hips -----------------------
  // Flattened ellipsoid, wider than the torso bottom and the thigh tops:
  // jersey torso / WHITE shorts / skin thigh is the key three-band read.
  const shortsBlock = sphere(0.19 * s, shorts, 0.68);
  shortsBlock.scale.set(1.18, 0.55, 0.84);
  shortsBlock.position.y = 0.97 * s;
  g.add(shortsBlock);

  // --- torso (lathe jersey) + shoulder BAR + numbers ------------------------
  // Cinematic round: jersey fabric texture (subtle geometric pattern like
  // the eFootball kits) instead of flat colour — the biggest jersey surface
  // now has visible fabric, not plastic.
  const jerseyTex = new THREE.CanvasTexture(paintJersey(JERSEY_HEX[team], JERSEY_ACCENT[team]));
  jerseyTex.colorSpace = THREE.SRGBColorSpace;
  const torsoMat = new THREE.MeshStandardMaterial({ map: jerseyTex, roughness: 0.66, metalness: 0.04 });
  const torso = new THREE.Mesh(torsoGeo(), torsoMat);
  torso.castShadow = true;
  torso.position.y = 1.00 * s;
  torso.scale.setScalar(s);
  g.add(torso);
  parts.torso = torso;

  // Shoulder bar: horizontal capsule across the top of the chest. This is
  // what makes the silhouette read as SHOULDERS instead of a vase.
  const shoulderBar = capsule(0.085 * s, 0.26 * s, jersey, 0.66);
  shoulderBar.rotation.z = Math.PI / 2;
  shoulderBar.position.y = 1.63 * s;
  g.add(shoulderBar);

  // Jersey hem trim: thin white ring at the bottom of the shirt.
  const hem = trimRing(0.175 * s, 0.011 * s);
  hem.position.y = 1.03 * s;
  hem.scale.set(1, 0.70, 1);
  g.add(hem);

  const chestNum = numberPlane(p.num, 0.15 * s, 0.15 * s);
  chestNum.position.set(0, 1.46 * s, 0.15 * s);
  g.add(chestNum);
  const backNum = numberPlane(p.num, 0.30 * s, 0.30 * s);
  backNum.position.set(0, 1.46 * s, -0.15 * s);
  backNum.rotation.y = Math.PI;
  g.add(backNum);

  // --- arms: upper (jersey sleeve) -> ELBOW -> forearm (skin) -> hand ------
  // Shoulder pivots sit OUTSIDE the shoulder bar and the arms hang angled
  // away from the torso, so they never merge into the torso silhouette.
  function arm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.235 * s, 1.60 * s, 0);
    const upper = capsule(0.058 * s, 0.20 * s, jersey);
    upper.position.y = -0.13 * s;
    shoulder.add(upper);
    // Sleeve cuff: white ring at the end of the short sleeve.
    const cuff = trimRing(0.062 * s, 0.009 * s);
    cuff.position.y = -0.25 * s;
    shoulder.add(cuff);
    const elbow = new THREE.Group();
    elbow.position.y = -0.28 * s;
    // Elbow ball: the joint reads as a bend, not a sausage fold.
    const elbowBall = sphere(0.052 * s, p.skin, 0.62);
    elbow.add(elbowBall);
    const fore = capsule(0.050 * s, 0.22 * s, p.skin);
    fore.position.y = -0.14 * s;
    elbow.add(fore);
    const hand = sphere(0.050 * s, p.skin, 0.6);
    hand.position.y = -0.30 * s;
    elbow.add(hand);
    shoulder.add(elbow);
    g.add(shoulder);
    return { shoulder, elbow };
  }
  parts.armL = arm(-1);
  parts.armR = arm(1);

  // --- neck + head + hair ----------------------------------------------------
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * s, 0.060 * s, 0.10 * s, 12), mat(p.skin, 0.6));
  neck.position.y = 1.74 * s;
  neck.castShadow = true;
  g.add(neck);
  const headG = new THREE.Group();
  headG.position.y = 1.86 * s;
  const head = sphere(0.115 * s, p.skin, 0.55);
  headG.add(head);
  headG.add(hairMesh(p.hairStyle, p.hair, 0.115 * s));
  // Nose: a visible forward bump so the face has a direction, not a ball.
  const nose = sphere(0.024 * s, p.skin, 0.55);
  nose.scale.set(0.7, 1, 1.5);
  nose.position.set(0, -0.01 * s, 0.112 * s);
  headG.add(nose);
  g.add(headG);
  parts.head = headG;

  // --- active-player marker: small chevron above the head -----------------
  const marker = new THREE.Mesh(
    new THREE.ConeGeometry(0.09 * s, 0.14 * s, 4),
    new THREE.MeshBasicMaterial({ color: team === 0 ? 0xffd24a : 0x6aa8ff }),
  );
  marker.rotation.x = Math.PI;
  marker.position.y = 2.30 * s;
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
    // Arms up high, little jumps, legs split — celebration reads at distance.
    const jump = Math.max(0, Math.sin(time * 7)) * 0.16;
    mesh.position.y = jump;
    parts.armL.shoulder.rotation.z = 2.6;
    parts.armR.shoulder.rotation.z = -2.6;
    parts.armL.shoulder.rotation.x = 0.15;
    parts.armR.shoulder.rotation.x = 0.15;
    parts.armL.elbow.rotation.x = -0.15;
    parts.armR.elbow.rotation.x = -0.15;
    parts.legL.hip.rotation.x = -0.18;
    parts.legR.hip.rotation.x = 0.14;
    parts.legL.knee.rotation.x = 0.25;
    parts.legR.knee.rotation.x = 0.15;
    parts.torso.rotation.x = -0.08;
    parts.head.rotation.x = -0.12;
    return;
  }
  mesh.position.y = 0;

  const amp = Math.min(1, speed / 5.5); // 0 idle -> 1 full run
  const swing = Math.sin(ph) * 0.68 * amp;
  const swing2 = Math.sin(ph + Math.PI) * 0.68 * amp;
  // Legs: thigh swings wide, knee bends hard when the leg lifts forward —
  // the knee ball makes the bend visible instead of a smooth sausage fold.
  parts.legL.hip.rotation.x = swing;
  parts.legR.hip.rotation.x = swing2;
  parts.legL.knee.rotation.x = Math.max(0, -Math.sin(ph + 0.9)) * 1.05 * amp + 0.08;
  parts.legR.knee.rotation.x = Math.max(0, -Math.sin(ph + Math.PI + 0.9)) * 1.05 * amp + 0.08;
  // Arms counter-swing, held AWAY from the torso (z) with bent elbows —
  // like the reference kicker's balancing arm, not glued to the body.
  parts.armL.shoulder.rotation.x = swing2 * 0.8;
  parts.armR.shoulder.rotation.x = swing * 0.8;
  parts.armL.shoulder.rotation.z = 0.20 + amp * 0.08;
  parts.armR.shoulder.rotation.z = -0.20 - amp * 0.08;
  parts.armL.elbow.rotation.x = -0.65 - amp * 0.30;
  parts.armR.elbow.rotation.x = -0.65 - amp * 0.30;
  // Torso leans into the run and bobs; head stays level.
  parts.torso.rotation.x = 0.04 + amp * 0.15;
  parts.head.rotation.x = -(0.02 + amp * 0.10);
  mesh.position.y = Math.abs(Math.cos(ph)) * 0.04 * amp * s;
}
