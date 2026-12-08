// textures.js — every texture in Night Derby is painted on a canvas at boot.
// No image files are shipped: grass, ball panels, shirt numbers, LED boards,
// scoreboard, net and glow are all drawn here.

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// --- pitch -----------------------------------------------------------------
// Canvas maps 1:1 onto the 72 x 48 ground plane (stripes run across the width).
export function paintGrass() {
  const W = 2048, H = 1365;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  // Rich, darker mowing stripes: 12 bands across the pitch length.
  // eFootball grass is deep green with light pools, never bright flat lime.
  const bands = 12;
  for (let i = 0; i < bands; i++) {
    g.fillStyle = i % 2 === 0 ? '#1f7a3c' : '#176831';
    g.fillRect((i * W) / bands, 0, W / bands + 1, H);
  }
  // Warm floodlight pools: soft amber light falling on the centre.
  for (let i = 0; i < 26; i++) {
    const x = W * (0.2 + Math.random() * 0.6), y = Math.random() * H;
    const r = 180 + Math.random() * 320;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,226,150,0.10)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Dark patches toward the edges (light falls off away from the centre).
  for (let i = 0; i < 40; i++) {
    const x = Math.random() < 0.5 ? Math.random() * W * 0.12 : W * (0.88 + Math.random() * 0.12);
    const y = Math.random() * H;
    const r = 120 + Math.random() * 260;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(0,20,5,0.16)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Large soft mottling so the green is not flat.
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * W, y = Math.random() * H;
    const r = 40 + Math.random() * 160;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const light = Math.random() > 0.5;
    grad.addColorStop(0, light ? 'rgba(255,255,255,0.05)' : 'rgba(0,60,10,0.08)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Fine speckle: thousands of short blades.
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * W, y = Math.random() * H;
    g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,40,0,0.09)';
    g.fillRect(x, y, 1.6, 3 + Math.random() * 3);
  }
  // White markings. Pitch in canvas space: x 0..W = -36..36, z 0..H = -24..24.
  const X = (u) => ((u + 36) / 72) * W;
  const Z = (u) => ((u + 24) / 48) * H;
  const S = W / 72; // pixels per unit
  g.strokeStyle = 'rgba(255,255,255,0.92)';
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.lineWidth = S * 0.14;
  // Touchlines + goal lines.
  g.strokeRect(X(-34), Z(-22), 68 * S, 44 * S);
  // Halfway line.
  g.beginPath(); g.moveTo(X(0), Z(-22)); g.lineTo(X(0), Z(22)); g.stroke();
  // Centre circle + spot.
  g.beginPath(); g.arc(X(0), Z(0), 5.9 * S, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(X(0), Z(0), S * 0.16, 0, Math.PI * 2); g.fill();
  for (const s of [-1, 1]) {
    // Penalty box: 26.1 wide, 10.7 deep. Goal area: 11.9 wide, 3.6 deep.
    g.strokeRect(X(s > 0 ? 34 - 10.7 : -34), Z(-13.05), 10.7 * S, 26.1 * S);
    g.strokeRect(X(s > 0 ? 34 - 3.6 : -34), Z(-5.95), 3.6 * S, 11.9 * S);
    // Penalty spot + arc.
    g.beginPath(); g.arc(X(s * (34 - 7.1)), Z(0), S * 0.16, 0, Math.PI * 2); g.fill();
    g.beginPath();
    const cx = X(s * (34 - 7.1)), cy = Z(0), r = 5.9 * S;
    const a0 = s > 0 ? Math.PI * 0.62 : -Math.PI * 0.38;
    const a1 = s > 0 ? Math.PI * 1.38 : Math.PI * 0.38;
    g.arc(cx, cy, r, a0, a1); g.stroke();
    // Corner arcs.
    for (const cz of [-22, 22]) {
      g.beginPath(); g.arc(X(s * 34), Z(cz), 0.9 * S, 0, Math.PI * 2); g.stroke();
    }
  }
  return c;
}

// --- ball ------------------------------------------------------------------
// Classic 32-panel ball: white with black pentagons. Equirect-ish layout that
// reads as a real ball from any angle at our camera distance.
export function paintBall() {
  const W = 1024, H = 512;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.fillStyle = '#f4f1e8';
  g.fillRect(0, 0, W, H);
  // Subtle panel shading.
  for (let i = 0; i < 40; i++) {
    g.fillStyle = 'rgba(0,0,0,0.03)';
    g.fillRect(Math.random() * W, Math.random() * H, 60 + Math.random() * 120, 40 + Math.random() * 80);
  }
  const pent = (cx, cy, r, rot) => {
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = rot + (i * Math.PI * 2) / 5 - Math.PI / 2;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    g.fillStyle = '#141414';
    g.fill();
  };
  // Rows of pentagons around the equator, offset like a real ball.
  const rows = [0.22, 0.5, 0.78];
  rows.forEach((fy, ri) => {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const fx = (i + (ri % 2) * 0.5) / n;
      pent(fx * W, fy * H, 46, ri * 0.5 + i);
    }
  });
  // Poles.
  pent(W * 0.5, 8, 40, 0.3);
  pent(W * 0.5, H - 8, 40, 0.9);
  // Modern match-ball graphics: coloured swooshes (yellow + blue) so the
  // ball reads as a current pro ball, not a 1970s classic.
  g.fillStyle = '#ffd24a';
  g.beginPath();
  g.moveTo(W * 0.08, H * 0.42); g.lineTo(W * 0.30, H * 0.30); g.lineTo(W * 0.34, H * 0.44); g.lineTo(W * 0.12, H * 0.56);
  g.closePath(); g.fill();
  g.fillStyle = '#1e5fd6';
  g.beginPath();
  g.moveTo(W * 0.62, H * 0.62); g.lineTo(W * 0.84, H * 0.50); g.lineTo(W * 0.88, H * 0.64); g.lineTo(W * 0.66, H * 0.76);
  g.closePath(); g.fill();
  g.fillStyle = '#d21f2c';
  g.beginPath();
  g.moveTo(W * 0.42, H * 0.82); g.lineTo(W * 0.58, H * 0.74); g.lineTo(W * 0.60, H * 0.88); g.lineTo(W * 0.44, H * 0.94);
  g.closePath(); g.fill();
  return c;
}

// --- jersey fabric -----------------------------------------------------------
// Subtle geometric pattern like the eFootball kits: thin diagonal chevrons
// over the base colour, slightly lighter, plus a soft vertical sheen.
export function paintJersey(base, accent) {
  const W = 256, H = 256;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  // Diagonal chevron bands.
  g.strokeStyle = accent;
  g.globalAlpha = 0.16;
  g.lineWidth = 7;
  for (let i = -H; i < W + H; i += 34) {
    g.beginPath();
    g.moveTo(i, 0); g.lineTo(i + H * 0.5, H);
    g.stroke();
  }
  // Faint diamond grid.
  g.globalAlpha = 0.08;
  g.lineWidth = 3;
  for (let i = 0; i < W; i += 32) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, H); g.stroke();
    g.beginPath(); g.moveTo(i + 128, 0); g.lineTo(i, H); g.stroke();
  }
  g.globalAlpha = 1;
  // Soft top-light sheen.
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(255,255,255,0.14)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.16)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  return c;
}

// --- crowd mass --------------------------------------------------------------
// A blurred crowd: thousands of soft muted dots in rows on a dark base.
// Read from broadcast distance as a crowd MASS, not individual pins.
export function paintCrowdMass() {
  const W = 1024, H = 256;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.fillStyle = '#12161c';
  g.fillRect(0, 0, W, H);
  const palette = [
    '#8a8578', '#9a938a', '#6b6f75', '#7a6a5a', '#5a6a7a',
    '#8a4a42', '#4a5a6a', '#9a8a6a', '#555a60', '#a09a8a',
    '#3a3f45', '#b0a894', '#74655a', '#5c5c50',
  ];
  const rows = 9;
  for (let r = 0; r < rows; r++) {
    const y = (r + 0.5) * (H / rows);
    for (let x = 6; x < W; x += 11 + Math.random() * 6) {
      const rad = 4 + Math.random() * 5;
      const grad = g.createRadialGradient(x, y + (Math.random() - 0.5) * 6, 0, x, y, rad);
      const col = palette[(Math.random() * palette.length) | 0];
      grad.addColorStop(0, col);
      grad.addColorStop(1, 'rgba(18,22,28,0)');
      g.globalAlpha = 0.55 + Math.random() * 0.4;
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
  }
  g.globalAlpha = 1;
  // Dark horizontal gaps between rows (seat rows).
  g.fillStyle = 'rgba(8,10,14,0.55)';
  for (let r = 1; r < rows; r++) g.fillRect(0, r * (H / rows) - 2, W, 4);
  return c;
}

// --- shirt number ------------------------------------------------------------
export function paintNumber(num, color = '#ffffff') {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.font = '900 84px Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,0.55)';
  g.strokeText(String(num), 64, 70);
  g.fillStyle = color;
  g.fillText(String(num), 64, 70);
  return c;
}

// --- LED boards ---------------------------------------------------------------
// eFootball style: solid RED board, bold WHITE text (like KONAMI boards).
// One strong colour reads as broadcast advertising; the old rainbow words
// looked like a toy.
// SEAM RULE: the segment tiles the canvas EXACTLY (font scaled so n
// segments fill 2048px) — the old while-loop cut the last word mid-letter
// at the seam and screenshots showed "GARL" instead of "GARUDA FC".
export function paintLed() {
  const W = 2048, H = 64;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.fillStyle = '#d31145';
  g.fillRect(0, 0, W, H);
  // Slight vertical shading so the board has depth.
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(255,255,255,0.14)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.22)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  const words = ['NIGHT DERBY', 'RIMBA FC', 'GARUDA FC', 'MAKE.FUN'];
  const GAP = 46; // px between word and arrow, arrow and next word
  g.font = '900 40px Arial, sans-serif';
  const segW40 = words.reduce((a, w) => a + g.measureText(w).width + GAP * 2, 0);
  const n = Math.max(1, Math.round(W / segW40));
  let fontPx = Math.round(40 * (W / (n * segW40)));
  if (fontPx < 28) { fontPx = 40; }
  const scale = fontPx / 40;
  g.font = `900 ${fontPx}px Arial, sans-serif`;
  g.textBaseline = 'middle';
  const y = 34;
  const drawSeg = (x0) => {
    let x = x0;
    for (const w of words) {
      g.fillStyle = '#ffffff';
      g.fillText(w, x, y);
      x += g.measureText(w).width + GAP * scale;
      g.fillStyle = '#ffd24a';
      g.beginPath();
      g.moveTo(x - 12 * scale, 22); g.lineTo(x, 32); g.lineTo(x - 12 * scale, 42);
      g.closePath();
      g.fill();
      x += GAP * scale;
    }
    return x - x0;
  };
  if (fontPx >= 28 && n > 1) {
    const segW = drawSeg(0);
    for (let i = 1; i < n; i++) drawSeg(i * segW);
  } else {
    drawSeg(10); // single segment + clean red gap, never a cut word
  }
  return c;
}

// --- scoreboard ----------------------------------------------------------------
export function makeScoreboard() {
  const c = makeCanvas(1024, 300);
  const draw = (score, clockText, scorers) => {
    const g = c.getContext('2d');
    g.fillStyle = '#070d18';
    g.fillRect(0, 0, 1024, 300);
    g.strokeStyle = '#1d3a5f'; g.lineWidth = 6;
    g.strokeRect(4, 4, 1016, 292);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 92px Arial, sans-serif';
    g.fillStyle = '#ff4d4d'; g.fillText('RIMBA', 220, 100);
    g.fillStyle = '#ffffff'; g.fillText(`${score[0]} - ${score[1]}`, 512, 100);
    g.fillStyle = '#5ea8ff'; g.fillText('GARUDA', 804, 100);
    g.font = '700 56px Arial, sans-serif';
    g.fillStyle = '#ffd24a'; g.fillText(clockText, 512, 205);
    g.font = '600 34px Arial, sans-serif';
    g.fillStyle = '#9fc3e8';
    const line = scorers.length
      ? scorers.map((s) => `${s.team === 0 ? 'RIMBA' : 'GARUDA'} #${s.num} ${s.clock}`).join('   •   ')
      : 'DERBY MALAM  •  5v5';
    g.fillText(line.slice(0, 60), 512, 262);
  };
  return { canvas: c, draw };
}

// --- net ------------------------------------------------------------------------
export function paintNet() {
  const W = 256, H = 256;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.clearRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = 2;
  for (let i = 0; i <= W; i += 16) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, H); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(W, i); g.stroke();
  }
  return c;
}

// --- soft round glow -------------------------------------------------------------
export function paintGlow() {
  const S = 256;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  return c;
}
