// stadium.js — the bowl: three-tier stands packed with an instanced crowd,
// floodlight masts with glow + light cones, a roof band over the far stand,
// a live scoreboard, haze and a night sky.

import * as THREE from 'three';
import { paintGlow, paintCrowdMass, makeScoreboard } from './textures.js';

// Crowd palette — MUTED and desaturated on purpose (cinematic round).
// The old bright rainbow pins pulled the eye away from the players; a real
// broadcast crowd reads as a dark, warm-grey mass with a few team colours.
const CROWD_COLORS = [
  0x8a8578, 0x9a938a, 0x6b6f75, 0x7a6a5a, 0x5a6a7a,
  0x555a60, 0x9a8a6a, 0x74655a, 0xa09a8a, 0x3a3f45,
  0xd21f2c, 0x1e5fd6, // sparse team clusters only
  0x8a4a42, 0x4a5a6a, 0xb0a894,
];

// Tier bank profile (2D, extruded): a sloped concrete terrace.
function tierBankGeo(width, depth, rise) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(depth, rise);
  s.lineTo(depth, rise + 0.8);
  s.lineTo(0, 0.8);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.25, bevelSegments: 2 });
  g.rotateY(Math.PI / 2);
  g.translate(-width / 2, 0, 0);
  return g;
}

export function buildStadium() {
  const group = new THREE.Group();
  const crowd = { bodies: null, heads: null, base: [], wave: 0 };

  // --- stands: 3 tiers on all four sides ---------------------------------
  // Cinematic round: darker concrete so the bowl recedes into the night
  // and the eye goes to the lit pitch, not to the stands.
  const standMat = new THREE.MeshStandardMaterial({ color: 0x232a33, roughness: 0.95 });
  const tierMat = new THREE.MeshStandardMaterial({ color: 0x2a323c, roughness: 0.95 });
  const tiers = [
    { y: 0.4, depth: 7, rise: 3.2, inset: 27.5 },
    { y: 4.0, depth: 7, rise: 3.4, inset: 35.0 },
    { y: 7.8, depth: 7, rise: 3.6, inset: 42.5 },
  ];
  // Short (end) sides sit FARTHER out: the pitch runs to x=+-36 and the
  // goals to x=+-34, so end stands starting at inset 27.5 would stand ON
  // the pitch in front of the goal and swallow the goal camera. Push them
  // beyond the pitch edge instead.
  const endTiers = [
    { y: 0.4, depth: 7, rise: 3.2, inset: 40.0 },
    { y: 4.0, depth: 7, rise: 3.4, inset: 47.5 },
    { y: 7.8, depth: 7, rise: 3.6, inset: 55.0 },
  ];
  // Long sides (north/south): tiers run along x.
  // NOTE (polish round): the rotation is on the SOUTH bank only. The raw
  // tierBankGeo rises toward -z, which is already correct for the north
  // stand (rises away from the pitch); the south stand needs the PI flip
  // to rise toward +z. The old code flipped the NORTH bank instead, so
  // both bowls rose toward the pitch and the crowd floated behind them —
  // that is why the far side read as a black void with only a row of heads.
  for (const sz of [-1, 1]) {
    for (const t of tiers) {
      const bank = new THREE.Mesh(tierBankGeo(96, t.depth, t.rise), tierMat);
      bank.position.set(0, t.y, sz * t.inset);
      if (sz > 0) bank.rotation.y = Math.PI;
      bank.receiveShadow = true;
      group.add(bank);
    }
    // Walkway band between tiers.
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(96, 1.6), standMat);
    walk.rotation.x = -Math.PI / 2;
    walk.position.set(0, 3.9, sz * 34.6);
    group.add(walk);
  }
  // Short sides (east/west): tiers run along z, narrower.
  for (const sx of [-1, 1]) {
    for (const t of endTiers) {
      const bank = new THREE.Mesh(tierBankGeo(56, t.depth, t.rise), tierMat);
      bank.position.set(sx * t.inset, t.y, 0);
      bank.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      bank.receiveShadow = true;
      group.add(bank);
    }
  }

  // --- crowd: instanced seated figures --------------------------------------
  const spots = [];
  // Long sides.
  for (const sz of [-1, 1]) {
    for (const t of tiers) {
      const rows = 4;
      for (let r = 0; r < rows; r++) {
        const f = (r + 0.5) / rows;
        const z = sz * (t.inset + 0.8 + f * (t.depth - 1.2));
        const y = t.y + 0.8 + f * t.rise + 0.55;
        for (let x = -46; x <= 46; x += 1.3) {
          if (Math.random() < 0.1) continue; // a few empty seats
          spots.push({ x: x + (Math.random() - 0.5) * 0.3, y, z, face: sz > 0 ? Math.PI : 0, s: 0.85 + Math.random() * 0.3 });
        }
      }
    }
  }
  // Short sides.
  for (const sx of [-1, 1]) {
    for (const t of endTiers) {
      const rows = 4;
      for (let r = 0; r < rows; r++) {
        const f = (r + 0.5) / rows;
        const x = sx * (t.inset + 0.8 + f * (t.depth - 1.2));
        const y = t.y + 0.8 + f * t.rise + 0.55;
        for (let z = -26; z <= 26; z += 1.3) {
          if (Math.random() < 0.1) continue;
          spots.push({ x, y, z: z + (Math.random() - 0.5) * 0.3, face: sx > 0 ? -Math.PI / 2 : Math.PI / 2, s: 0.85 + Math.random() * 0.3 });
        }
      }
    }
  }

  const bodyGeo = new THREE.CapsuleGeometry(0.26, 0.42, 2, 6);
  const headGeo = new THREE.SphereGeometry(0.17, 6, 5);
  const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const headMat = new THREE.MeshStandardMaterial({ roughness: 0.7 });
  const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, spots.length);
  const heads = new THREE.InstancedMesh(headGeo, headMat, spots.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const col = new THREE.Color();
  const skinTones = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0x6b4423];
  spots.forEach((sp, i) => {
    e.set(0, sp.face, 0);
    q.setFromEuler(e);
    v.set(sp.x, sp.y, sp.z);
    sc.set(sp.s, sp.s, sp.s);
    m4.compose(v, q, sc);
    bodies.setMatrixAt(i, m4);
    col.setHex(CROWD_COLORS[(Math.random() * CROWD_COLORS.length) | 0]);
    bodies.setColorAt(i, col);
    v.set(sp.x, sp.y + 0.52 * sp.s, sp.z);
    m4.compose(v, q, sc);
    heads.setMatrixAt(i, m4);
    col.setHex(skinTones[(Math.random() * skinTones.length) | 0]);
    heads.setColorAt(i, col);
    crowd.base.push({ x: sp.x, y: sp.y, z: sp.z, face: sp.face, s: sp.s });
  });
  bodies.instanceMatrix.needsUpdate = true;
  heads.instanceMatrix.needsUpdate = true;
  if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
  if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
  group.add(bodies);
  group.add(heads);
  crowd.bodies = bodies;
  crowd.heads = heads;
  crowd.count = spots.length;

  // --- crowd MASS planes: blurred crowd texture on each long-side tier -----
  // Cinematic round: the instanced pins sit in FRONT of these planes, so the
  // bowl reads as a continuous blurred crowd mass (eFootball) instead of
  // isolated sharp pins on bare concrete. Plane lies on the tier slope:
  // rotation.x = -PI/2 - sz*0.44 tilts the normal up + toward the pitch.
  const massTex = new THREE.CanvasTexture(paintCrowdMass());
  massTex.colorSpace = THREE.SRGBColorSpace;
  for (const sz of [-1, 1]) {
    for (const t of tiers) {
      const slopeLen = Math.hypot(t.depth, t.rise) + 0.6;
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(96, slopeLen),
        new THREE.MeshBasicMaterial({ map: massTex }),
      );
      plane.rotation.x = -Math.PI / 2 - sz * 0.44;
      plane.position.set(0, t.y + 0.8 + t.rise / 2 + 0.10, sz * (t.inset + t.depth / 2));
      group.add(plane);
    }
  }

  // --- floodlight masts -------------------------------------------------------
  // Polish round: a dedicated fill from the north so the far bowl is lit
  // (the key light comes from the south and leaves the far stand dark).
  const northFill = new THREE.DirectionalLight(0xbfd4ff, 0.55);
  northFill.position.set(0, 26, -34);
  northFill.target.position.set(0, 3, -30);
  group.add(northFill);
  group.add(northFill.target);

  const glowTex = new THREE.CanvasTexture(paintGlow());
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x1c222a, roughness: 0.8, metalness: 0.4 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffffff, emissiveIntensity: 2.2 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const mx = sx * 46, mz = sz * 32;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 17, 10), mastMat);
    mast.position.set(mx, 8.5, mz);
    group.add(mast);
    // Lamp head: a wide panel of bright lamps.
    const head = new THREE.Mesh(new THREE.BoxGeometry(7.5, 2.2, 0.5), lampMat);
    head.position.set(mx - sx * 1.2, 17.4, mz - sz * 1.2);
    head.lookAt(0, 0, 0);
    group.add(head);
    // Glow sprite at the head.
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xfff6d8, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    spr.scale.set(20, 20, 1);
    spr.position.copy(head.position);
    group.add(spr);
    // Light cone down to the pitch.
    const coneH = 24;
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(16, coneH, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfff2c0, transparent: true, opacity: 0.11,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    cone.position.set(mx - sx * 6, 17.4 - coneH / 2 + 2, mz - sz * 6);
    cone.lookAt(0, 0, 0);
    cone.rotateX(Math.PI / 2);
    cone.translateY(-coneH / 2);
    group.add(cone);
  }

  // --- floodlight haze over the far stand -------------------------------------
  // Polish round: big soft glows above the far stand, placed so they sit
  // inside the broadcast frame (y≈9 at z=-42 ≈ +4° elevation from the
  // kickoff camera at FOV 50). The mast heads are out of frame; these sell
  // the night-match haze over the bowl.
  for (const [gx, gy, gz, gs, go] of [
    [-30, 9, -42, 24, 0.4],
    [-15, 9.5, -42, 26, 0.45],
    [0, 9.5, -42, 28, 0.45],
    [15, 9.5, -42, 26, 0.45],
    [30, 9, -42, 24, 0.4],
  ]) {
    const haze = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xfff2c0, transparent: true, opacity: go,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    haze.scale.set(gs, gs, 1);
    haze.position.set(gx, gy, gz);
    group.add(haze);
  }

  // --- roof band + trusses over the far (north) stand -------------------------
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x141a21, roughness: 0.9, metalness: 0.3, side: THREE.DoubleSide });
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(110, 16), roofMat);
  roof.position.set(0, 14.5, -50);
  roof.rotation.x = Math.PI / 2.6;
  group.add(roof);
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x0c1015, roughness: 0.7, metalness: 0.5 });
  for (let x = -48; x <= 48; x += 12) {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 15, 6), trussMat);
    beam.position.set(x, 13.2, -48.5);
    beam.rotation.x = 0.6;
    group.add(beam);
  }

  // --- scoreboard on the far stand --------------------------------------------
  const sb = makeScoreboard();
  const sbTex = new THREE.CanvasTexture(sb.canvas);
  sbTex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(13, 3.8),
    new THREE.MeshBasicMaterial({ map: sbTex }),
  );
  board.position.set(0, 10.6, -49.2);
  group.add(board);
  group.userData.scoreboard = { sb, sbTex };

  // --- night sky: stars ---------------------------------------------------------
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(400 * 3);
  for (let i = 0; i < 400; i++) {
    const a = Math.random() * Math.PI * 2;
    const el = 0.25 + Math.random() * 1.2;
    const r = 190;
    starPos[i * 3] = Math.cos(a) * Math.cos(el) * r;
    starPos[i * 3 + 1] = Math.sin(el) * r;
    starPos[i * 3 + 2] = Math.sin(a) * Math.cos(el) * r;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xcfe0ff, size: 0.9, sizeAttenuation: false, transparent: true, opacity: 0.7 }));
  group.add(stars);

  group.userData.crowd = crowd;
  return group;
}

// Crowd wave after a goal: a travelling bump through the stands.
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

export function updateCrowd(stadium, time, waveT) {
  const crowd = stadium.userData.crowd;
  if (!crowd || !crowd.bodies) return;
  if (waveT <= 0) {
    if (crowd.wave !== 0) {
      // Restore base pose once.
      crowd.wave = 0;
      for (let i = 0; i < crowd.count; i++) {
        const b = crowd.base[i];
        _e.set(0, b.face, 0); _q.setFromEuler(_e);
        _v.set(b.x, b.y, b.z); _s.set(b.s, b.s, b.s);
        _m4.compose(_v, _q, _s);
        crowd.bodies.setMatrixAt(i, _m4);
        _v.set(b.x, b.y + 0.52 * b.s, b.z);
        _m4.compose(_v, _q, _s);
        crowd.heads.setMatrixAt(i, _m4);
      }
      crowd.bodies.instanceMatrix.needsUpdate = true;
      crowd.heads.instanceMatrix.needsUpdate = true;
    }
    return;
  }
  crowd.wave = waveT;
  for (let i = 0; i < crowd.count; i += 2) {
    const b = crowd.base[i];
    const d = Math.hypot(b.x, b.z);
    const lift = Math.max(0, Math.sin(time * 5 - d * 0.35)) * 0.45;
    _e.set(0, b.face, 0); _q.setFromEuler(_e);
    _v.set(b.x, b.y + lift, b.z); _s.set(b.s, b.s, b.s);
    _m4.compose(_v, _q, _s);
    crowd.bodies.setMatrixAt(i, _m4);
    _v.set(b.x, b.y + 0.52 * b.s + lift, b.z);
    _m4.compose(_v, _q, _s);
    crowd.heads.setMatrixAt(i, _m4);
  }
  crowd.bodies.instanceMatrix.needsUpdate = true;
  crowd.heads.instanceMatrix.needsUpdate = true;
}

export function updateScoreboard(stadium, score, clockText, scorers) {
  const sb = stadium.userData.scoreboard;
  if (!sb) return;
  const key = `${score[0]}-${score[1]}|${clockText}|${scorers.length}`;
  if (sb.lastKey === key) return;
  sb.lastKey = key;
  sb.sb.draw(score, clockText, scorers);
  sb.sbTex.needsUpdate = true;
}
