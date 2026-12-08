// render.js — Night Derby in WebGL: broadcast follow camera, night lighting,
// floodlight haze, and the sync from sim snapshots to meshes.

import * as THREE from 'three';
import { paintBall } from './textures.js';
import { buildPitch, scrollLed } from './pitch.js';
import { buildStadium, updateCrowd, updateScoreboard } from './stadium.js';
import { buildPlayer, posePlayer } from './players.js';
import { FIELD_W } from './sim.js';

export class Renderer {
  constructor(canvas, opts = {}) {
    const lowfx = !!opts.lowfx;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowfx });
    this.renderer.setPixelRatio(lowfx ? 0.5 : Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = !lowfx;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060b16);
    this.scene.fog = new THREE.FogExp2(0x0a1622, 0.0085);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
    this.camera.position.set(0, 6, 13);
    this.camTarget = new THREE.Vector3(0, 0.8, 0);
    this.camPos = new THREE.Vector3(0, 6, 13);
    this.goalZoom = 0; // 0..1, eases in after a goal

    // --- lighting: cool night sky + warm floodlight key ---------------------
    const hemi = new THREE.HemisphereLight(0x8fb4e8, 0x1d4d2a, 0.6);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff1cf, 1.9);
    key.position.set(18, 30, 14);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -45; key.shadow.camera.right = 45;
    key.shadow.camera.top = 35; key.shadow.camera.bottom = -35;
    key.shadow.camera.near = 5; key.shadow.camera.far = 80;
    key.shadow.bias = -0.0004;
    this.scene.add(key);
    this.keyLight = key;
    const rim = new THREE.DirectionalLight(0x6fa8ff, 0.7);
    rim.position.set(-20, 14, -18);
    this.scene.add(rim);
    // Two warm spots over the centre for the broadcast glow.
    for (const sx of [-1, 1]) {
      const spot = new THREE.SpotLight(0xffe9b8, 300, 70, 0.62, 0.65, 1.1);
      spot.position.set(sx * 22, 19, sx * 8);
      spot.target.position.set(-sx * 6, 0, 0);
      this.scene.add(spot);
      this.scene.add(spot.target);
    }

    // --- world ---------------------------------------------------------------
    this.pitch = buildPitch();
    this.scene.add(this.pitch);
    this.stadium = buildStadium();
    this.scene.add(this.stadium);
    this.ledRing = this.pitch.children.find((c) => c.userData.boards);

    // Ball: classic panel ball, slightly oversized so it reads at speed.
    const ballTex = new THREE.CanvasTexture(paintBall());
    ballTex.colorSpace = THREE.SRGBColorSpace;
    this.ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 28, 20),
      new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.42 }),
    );
    this.ball.castShadow = true;
    this.scene.add(this.ball);
    this.ballSpin = new THREE.Vector3();

    // Soft blob shadow under the ball when it is in the air.
    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }),
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.02;
    this.scene.add(this.ballShadow);

    this.playerMeshes = [];
    this.time = 0;
  }

  resize(w, h) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  buildPlayers(snaps) {
    for (const m of this.playerMeshes) this.scene.remove(m);
    this.playerMeshes = snaps.map((s) => {
      const mesh = buildPlayer(s);
      this.scene.add(mesh);
      return mesh;
    });
  }

  // Broadcast camera: low, close, tracking the ball. `frac` is the fraction
  // of frame height a player should fill at the ball's depth. Polish round:
  // pushed closer/lower so the athletes read big in frame, not dolls.
  computeCamera(snap) {
    const fov = this.camera.fov * Math.PI / 180;
    let frac = 0.23;
    if (snap.phase === 'kickoff') frac = 0.19; // wide for the kickoff frame
    if (snap.phase === 'goal') frac = 0.28; // push in on the celebration
    if (snap.phase === 'fulltime') frac = 0.15;
    const dist = 1.9 / (frac * 2 * Math.tan(fov / 2));
    const elev = 0.42; // ~24 degrees, lower than before: far stand enters the frame
    const bx = snap.ball.x, bz = snap.ball.z;
    const tx = THREE.MathUtils.clamp(bx * 0.82, -FIELD_W / 2 + 8, FIELD_W / 2 - 8);
    const tz = THREE.MathUtils.clamp(bz * 0.55, -8, 8);
    // Goal frame: aim between the ball and the celebrating scorer so the
    // scorer is in frame, not just the net.
    let tgtX = bx, tgtZ = bz;
    if (snap.phase === 'goal') {
      const scorer = snap.players.find((p) => p.celebrate > 0);
      if (scorer) {
        tgtX = bx + (scorer.x - bx) * 0.4;
        tgtZ = bz + (scorer.z - bz) * 0.4;
      }
    }
    return {
      pos: new THREE.Vector3(tx, dist * Math.sin(elev), tz + dist * Math.cos(elev)),
      tgt: new THREE.Vector3(tgtX, 0.9, tgtZ),
    };
  }

  // Jump the camera straight to its target framing. Used after a scenario
  // jump (?shot= / __GAME__.shot): in headless SwiftShader only ~1 frame
  // runs before the screenshot, so a lerp would catch the camera mid-flight
  // (the goal shot used to land inside the crowd). Live play still lerps.
  snapCamera(snap) {
    const { pos, tgt } = this.computeCamera(snap);
    this.camPos.copy(pos);
    this.camTarget.copy(tgt);
    this.camera.position.copy(pos);
    this.camera.lookAt(tgt);
  }

  updateCamera(snap, dt) {
    const { pos: wantPos, tgt: wantTgt } = this.computeCamera(snap);
    const k = 1 - Math.exp(-dt * (snap.phase === 'goal' ? 5 : 3.2));
    this.camPos.lerp(wantPos, k);
    this.camTarget.lerp(wantTgt, 1 - Math.exp(-dt * 4.5));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
    // Key light follows the ball so shadows stay crisp where the action is.
    this.keyLight.position.set(snap.ball.x + 18, 30, snap.ball.z + 14);
    this.keyLight.target.position.set(snap.ball.x, 0, snap.ball.z);
    this.keyLight.target.updateMatrixWorld();
  }

  update(snap, dt) {
    this.time += dt;
    if (this.playerMeshes.length !== snap.players.length) this.buildPlayers(snap.players);

    // Players.
    for (let i = 0; i < snap.players.length; i++) {
      const s = snap.players[i];
      const mesh = this.playerMeshes[i];
      mesh.position.x = s.x;
      mesh.position.z = s.z;
      mesh.rotation.y = s.face + Math.PI / 2;
      posePlayer(mesh, s, dt, this.time);
      mesh.userData.parts.marker.visible = (i === snap.controlled && snap.phase === 'play');
      mesh.userData.parts.marker.position.y = 2.22 * (mesh.userData.height / 1.8) + Math.sin(this.time * 4) * 0.05;
    }

    // Ball: roll + spin + arc.
    const b = snap.ball;
    this.ball.position.set(b.x, 0.17 + b.h, b.z);
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > 0.3) {
      const axis = new THREE.Vector3(b.vz, 0, -b.vx).normalize();
      this.ball.rotateOnWorldAxis(axis, (sp * dt) / 0.17);
    }
    this.ballShadow.position.set(b.x, 0.02, b.z);
    const shScale = Math.max(0.4, 1 - b.h * 0.35);
    this.ballShadow.scale.setScalar(shScale);
    this.ballShadow.material.opacity = 0.3 * shScale;

    // Stadium life.
    if (this.ledRing) scrollLed(this.ledRing, dt);
    const waveT = snap.phase === 'goal' ? Math.max(0, 3.2 - snap.phaseT) : 0;
    updateCrowd(this.stadium, this.time, waveT);
    updateScoreboard(this.stadium, snap.score, snap.clockText, snap.stats.scorers);

    this.updateCamera(snap, dt);
    this.renderer.render(this.scene, this.camera);
  }

  info() {
    return {
      calls: this.renderer.info.render.calls,
      tris: this.renderer.info.render.triangles,
    };
  }
}
