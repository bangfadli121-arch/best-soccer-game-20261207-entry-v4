// pitch.js — the playing surface, the two goals and the LED ring.
// The grass texture (stripes + markings) is painted in textures.js.

import * as THREE from 'three';
import { paintGrass, paintNet, paintLed } from './textures.js';
import { FIELD_W, FIELD_H, GOAL_W, GOAL_DEPTH } from './sim.js';

function grassTexture() {
  const tex = new THREE.CanvasTexture(paintGrass());
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function netTexture() {
  const tex = new THREE.CanvasTexture(paintNet());
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function buildPitch() {
  const group = new THREE.Group();

  // Ground: 72 x 48 plane, vivid striped grass with painted markings.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(72, 48),
    new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 0.85, metalness: 0 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  // Dark apron around the pitch so the green ends cleanly.
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 90),
    new THREE.MeshStandardMaterial({ color: 0x0d2817, roughness: 1 }),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.06;
  apron.receiveShadow = true;
  group.add(apron);

  // Corner flags.
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xffd24a, roughness: 0.6, side: THREE.DoubleSide });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8), poleMat);
    pole.position.set(sx * 34, 0.75, sz * 22);
    group.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.35), flagMat);
    flag.position.set(sx * 34 - sx * 0.28, 1.32, sz * 22);
    flag.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(flag);
  }

  // Goals at both ends.
  group.add(buildGoal(1));
  group.add(buildGoal(-1));

  // LED advertising ring.
  group.add(buildLedRing());

  return group;
}

function buildGoal(side) {
  // side +1: goal at x = +34 (blue defends it); -1: x = -34.
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.35 });
  const hw = GOAL_W / 2, H = 2.44, x0 = side * (FIELD_W / 2);
  for (const sz of [-hw, hw]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, H, 12), postMat);
    post.position.set(x0, H / 2, sz);
    post.castShadow = true;
    g.add(post);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, GOAL_W, 12), postMat);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(x0, H, 0);
  bar.castShadow = true;
  g.add(bar);

  // Net: back + roof + sides, slightly sagging, white grid texture.
  const netTex = netTexture();
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex, transparent: true, opacity: 0.5, side: THREE.DoubleSide,
    roughness: 0.9, depthWrite: false,
  });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_W, H), netMat.clone());
  back.material.map = netTex.clone();
  back.material.map.repeat.set(4, 2);
  back.material.map.needsUpdate = true;
  back.position.set(x0 + side * GOAL_DEPTH, H / 2, 0);
  back.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
  g.add(back);
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_W, GOAL_DEPTH), netMat.clone());
  roof.material.map = netTex.clone();
  roof.material.map.repeat.set(4, 1.4);
  roof.material.map.needsUpdate = true;
  roof.rotation.x = -Math.PI / 2;
  roof.rotation.z = side > 0 ? 0.1 : -0.1;
  roof.position.set(x0 + side * GOAL_DEPTH / 2, H - 0.06, 0);
  g.add(roof);
  for (const sz of [-hw, hw]) {
    const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_DEPTH, H), netMat.clone());
    sideNet.material.map = netTex.clone();
    sideNet.material.map.repeat.set(1.4, 2);
    sideNet.material.map.needsUpdate = true;
    sideNet.position.set(x0 + side * GOAL_DEPTH / 2, H / 2, sz);
    sideNet.rotation.y = side > 0 ? Math.PI : 0;
    g.add(sideNet);
  }
  return g;
}

function ledBoard(length) {
  const tex = new THREE.CanvasTexture(paintLed());
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(Math.max(1, Math.round(length / 14)), 1);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(length, 0.95),
    new THREE.MeshBasicMaterial({ map: tex }),
  );
  m.userData.ledTex = tex;
  return m;
}

function buildLedRing() {
  const ring = new THREE.Group();
  const boards = [];
  // Long sides (north/south), just outside the touchlines.
  for (const sz of [-1, 1]) {
    const b = ledBoard(76);
    b.position.set(0, 0.55, sz * 24.6);
    if (sz > 0) b.rotation.y = Math.PI;
    ring.add(b);
    boards.push(b);
  }
  // Short sides (east/west), behind the goals.
  for (const sx of [-1, 1]) {
    const b = ledBoard(52);
    b.position.set(sx * 36.6, 0.55, 0);
    b.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
    ring.add(b);
    boards.push(b);
  }
  ring.userData.boards = boards;
  return ring;
}

export function scrollLed(ring, dt) {
  for (const b of ring.userData.boards || []) {
    b.userData.ledTex.offset.x -= dt * 0.018;
  }
}
