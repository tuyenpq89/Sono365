/**
 * Generates assets/icon.png (256x256) using raw PNG bytes — no deps needed.
 * Design: dark navy background, 5 signal bars (gray→blue→green), antenna dot.
 */
const zlib = require('zlib');
const fs   = require('fs');
const path = require('path');

const W = 256, H = 256;
const pixels = new Uint8Array(W * H * 4);

// ── Helper: set pixel RGBA ─────────────────────────
function px(x, y, r, g, b, a = 255) {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) * 4;
  pixels[i] = r; pixels[i+1] = g; pixels[i+2] = b; pixels[i+3] = a;
}

// ── Draw filled rectangle ─────────────────────────
function rect(x, y, w, h, r, g, b, a = 255) {
  for (let dy = 0; dy < h; dy++)
    for (let dx = 0; dx < w; dx++)
      px(x + dx, y + dy, r, g, b, a);
}

// ── Draw filled circle (approximated) ─────────────
function circle(cx, cy, radius, r, g, b, a = 255) {
  for (let dy = -radius; dy <= radius; dy++)
    for (let dx = -radius; dx <= radius; dx++)
      if (dx*dx + dy*dy <= radius*radius)
        px(cx + dx, cy + dy, r, g, b, a);
}

// ── Draw rounded rectangle ─────────────────────────
function roundRect(x, y, w, h, rad, r, g, b, a = 255) {
  // Fill body
  rect(x + rad, y,       w - rad*2, h,       r, g, b, a);
  rect(x,       y + rad, w,         h - rad*2, r, g, b, a);
  // Four corners
  for (let dy = 0; dy < rad; dy++)
    for (let dx = 0; dx < rad; dx++) {
      const dist = Math.sqrt((dx - rad + 1)**2 + (dy - rad + 1)**2);
      if (dist <= rad) {
        px(x + dx,           y + dy,           r, g, b, a); // TL
        px(x + w - 1 - dx,  y + dy,           r, g, b, a); // TR
        px(x + dx,           y + h - 1 - dy,  r, g, b, a); // BL
        px(x + w - 1 - dx,  y + h - 1 - dy,  r, g, b, a); // BR
      }
    }
}

// ── Background ────────────────────────────────────
roundRect(0, 0, W, H, 40, 15, 23, 42); // #0f1726 dark navy

// ── Signal bars ───────────────────────────────────
// 5 bars, bottom-aligned at y=195, bar width=28, gap=10
// Total width = 5*28 + 4*10 = 180, centered at 128 → starts at 38
const barW   = 28;
const barGap = 10;
const startX = Math.round((W - (5*barW + 4*barGap)) / 2); // 38
const baseY  = 195;

const barDefs = [
  { h: 42,  r: 71,  g: 85,  b: 105 },  // gray    #475569
  { h: 60,  r: 100, g: 116, b: 139 },  // gray+   #64748b
  { h: 80,  r: 96,  g: 165, b: 250 },  // blue    #60a5fa
  { h: 100, r: 59,  g: 130, b: 246 },  // blue+   #3b82f6
  { h: 120, r: 34,  g: 197, b: 94  },  // green   #22c55e
];

barDefs.forEach((bar, i) => {
  const x = startX + i * (barW + barGap);
  const y = baseY - bar.h;
  roundRect(x, y, barW, bar.h, 6, bar.r, bar.g, bar.b);
});

// ── Antenna dot at top ───────────────────────────
// Small white dot above tallest bar
const antX = startX + 4 * (barW + barGap) + barW / 2;
const antY  = baseY - 120 - 16;
circle(antX, antY, 8, 34, 197, 94);    // green dot
circle(antX, antY, 4, 220, 255, 220);  // bright center

// ── Subtle glow under bars (highlight line) ───────
rect(startX - 4, baseY + 2, 5*barW + 4*barGap + 8, 3, 79, 142, 247, 60);

// ── "GSM" text — simple pixel font ───────────────
// Draw 3 mini rectangles as letter approximations (8px each, stylized)
function drawLetterG(ox, oy, r, g, b) {
  // G: outer arc + right bar
  const pts = [
    [1,0],[2,0],[3,0],[4,0],
    [0,1],[0,2],[0,3],[0,4],
    [1,5],[2,5],[3,5],[4,5],
    [5,3],[5,4],[3,3],[4,3],
    [5,2]
  ];
  pts.forEach(([dx,dy]) => rect(ox+dx*2, oy+dy*2, 2, 2, r, g, b));
}
function drawLetterS(ox, oy, r, g, b) {
  const pts = [
    [1,0],[2,0],[3,0],[4,0],[5,0],
    [0,1],[0,2],
    [1,3],[2,3],[3,3],[4,3],
    [5,4],[5,5],
    [0,6],[1,6],[2,6],[3,6],[4,6],
    [2,2],[3,2]
  ];
  pts.forEach(([dx,dy]) => rect(ox+dx*2, oy+dy*2, 2, 2, r, g, b));
}
function drawLetterM(ox, oy, r, g, b) {
  const pts = [
    [0,0],[1,0],[4,0],[5,0],
    [0,1],[1,1],[2,1],[3,1],[4,1],[5,1],
    [0,2],[2,2],[3,2],[5,2],
    [0,3],[5,3],[0,4],[5,4],
    [0,5],[5,5],[0,6],[5,6],
  ];
  pts.forEach(([dx,dy]) => rect(ox+dx*2, oy+dy*2, 2, 2, r, g, b));
}

const textY   = 212;
const textR   = 148, textG = 163, textB = 184; // slate-400
drawLetterG(58,  textY, textR, textG, textB);
drawLetterS(90,  textY, textR, textG, textB);
drawLetterM(122, textY, textR, textG, textB);

// ── Build PNG ─────────────────────────────────────
function crc32(buf) {
  let t = [], c;
  for (let i = 0; i < 256; i++) {
    c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c;
  }
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) crc = t[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

// Raw image data with filter byte per row
const raw = Buffer.alloc(H * (1 + W * 4));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 4)] = 0; // filter: None
  for (let x = 0; x < W; x++) {
    const src = (y * W + x) * 4;
    const dst = y * (1 + W * 4) + 1 + x * 4;
    raw[dst]   = pixels[src];
    raw[dst+1] = pixels[src+1];
    raw[dst+2] = pixels[src+2];
    raw[dst+3] = pixels[src+3];
  }
}

const compressed = zlib.deflateSync(raw);
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 6; // RGBA

const png = Buffer.concat([
  Buffer.from([137,80,78,71,13,10,26,10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', compressed),
  chunk('IEND', Buffer.alloc(0)),
]);

const outPath = path.join(__dirname, '..', 'assets', 'icon.png');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, png);
console.log(`✅ Icon generated: ${outPath} (${png.length} bytes)`);
