// Today's News in One Image — Sunday 6 December 2026 (UTC)
// A zero-dependency program: renders a newspaper-style front page summing up
// the world news of 6 December 2026 and writes it to /output/entry.png.
// All news content is embedded below; no network is used at runtime.
// Rendering is fully deterministic: same code -> byte-identical PNG.

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

// ---------------------------------------------------------------- news data
// Every story was reported by the named source in the run-up to, or on,
// 6 December 2026 (UTC). Background items carry their real earlier dates.

const DATE = "6 December 2026";

const LEAD = {
  kicker: "LEAD STORY - STRAIT OF HORMUZ",
  headline: "U.S. F-16 Down Near Hormuz; Drone Boat Rescues Pilot",
  deck:
    "U.S. forces also destroyed a second Iranian mine-laying drone; " +
    "4,000+ ships escorted safely.",
  source: "U.S. Central Command / AP",
};

type Story = { section: string; headline: string; source: string };

const STORIES: Story[] = [
  // WORLD
  { section: "WORLD", headline: "Balochistan mine seized; 5 dead, hostages held", source: "Reuters" },
  { section: "WORLD", headline: "Trump names Waltz press secretary from Jan 1", source: "AP" },
  { section: "WORLD", headline: "Putin unlikely at Florida G20; Lavrov to attend", source: "Reuters" },
  { section: "WORLD", headline: "Nuclear arms center blast kills 5 in Russia", source: "AP" },
  { section: "WORLD", headline: "China tunnel fire kills 26 in southeast", source: "AP" },
  { section: "WORLD", headline: "Papua unrest kills at least 62 in Indonesia", source: "Reuters" },
  { section: "WORLD", headline: "Gonzalez back in Venezuela after 2 years", source: "BBC" },
  { section: "WORLD", headline: "Kim Jong Un departs on first China state visit", source: "KCNA" },
  { section: "WORLD", headline: "UN: possible war crimes by both sides in Lebanon", source: "UN report" },
  { section: "WORLD", headline: "Estonia closes border crossings with Russia", source: "Reuters" },
  // ASIA
  { section: "ASIA", headline: "Indonesia pitches $194B pipeline at Bali forum", source: "Jagran" },
  { section: "ASIA", headline: "Modi chairs 61st police chiefs' meet in Tirupati", source: "PTI" },
  { section: "ASIA", headline: "Supreme Court to hear CEC law pleas Dec 8", source: "PTI" },
  { section: "ASIA", headline: "Henna joins UNESCO list; India's tally hits 17", source: "UNESCO" },
  // BUSINESS & TECH
  { section: "BUSINESS & TECH", headline: "Nasdaq falls 2.37% on OpenAI revenue report", source: "WSJ" },
  { section: "BUSINESS & TECH", headline: "Nvidia delays filing, cites two weaknesses", source: "Nvidia" },
  { section: "BUSINESS & TECH", headline: "TSMC adds $10B to Arizona chip campus expansion", source: "TSMC" },
  { section: "BUSINESS & TECH", headline: "NSA, tech giants urge post-quantum encryption", source: "NSA" },
  { section: "BUSINESS & TECH", headline: "EU prepares AI Act probes into OpenAI, Anthropic", source: "Bloomberg" },
  { section: "BUSINESS & TECH", headline: "Oracle below $100, first time since May 2023", source: "Reuters" },
  { section: "BUSINESS & TECH", headline: "White House sets safety deadlines for six AI labs", source: "Semafor" },
  // SPORT
  { section: "SPORT", headline: "Gukesh draws Game 9, trails Sindarov by two", source: "FIDE" },
  { section: "SPORT", headline: "Pretorius, 20, youngest centurion in all formats", source: "ICC" },
  { section: "SPORT", headline: "Utah stuns Texas Tech 34-33 to win Big 12 title", source: "ESPN" },
  { section: "SPORT", headline: "Wembanyama scores 40 as Spurs reach NBA Cup semis", source: "ESPN" },
  { section: "SPORT", headline: "Norris, Verstappen in Abu Dhabi title shootout", source: "Formula 1" },
  { section: "SPORT", headline: "Sydney Sixers beat Perth to win WBBL final", source: "ESPNcricinfo" },
];

const BACKGROUND: { headline: string; source: string; date: string }[] = [
  { headline: "Nepal confirms thousands more August flood deaths", source: "Nepal government", date: "Background: August 2026" },
  { headline: "Paraguay ex-first lady charged in bank scandal", source: "Prosecutors", date: "2 December 2026" },
  { headline: "Army reschedules Fort Hood execution", source: "U.S. Army", date: "2 December 2026" },
];

// ------------------------------------------------------------------- canvas

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 3);

type RGB = [number, number, number];
const PAPER: RGB = [246, 241, 231];
const CARD: RGB = [255, 253, 246];
const INK: RGB = [25, 25, 25];
const MUTED: RGB = [90, 85, 72];
const RULE: RGB = [216, 208, 190];
const RED: RGB = [166, 38, 31];
const NAVY: RGB = [29, 58, 95];
const TEAL: RGB = [20, 102, 90];
const GOLD: RGB = [154, 107, 18];
const GREEN: RGB = [30, 107, 46];

const SECTION_COLOR: Record<string, RGB> = {
  WORLD: NAVY,
  ASIA: TEAL,
  "BUSINESS & TECH": GOLD,
  SPORT: GREEN,
};

function setPx(x: number, y: number, c: RGB) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB) {
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) setPx(xx, yy, c);
}

function fillCircle(cx: number, cy: number, r: number, c: RGB) {
  for (let yy = cy - r; yy <= cy + r; yy++)
    for (let xx = cx - r; xx <= cx + r; xx++)
      if ((xx - cx) * (xx - cx) + (yy - cy) * (yy - cy) <= r * r) setPx(xx, yy, c);
}

function hline(x: number, y: number, w: number, c: RGB, t = 1) {
  fillRect(x, y, w, t, c);
}

// --------------------------------------------------------------------- font
// 5x7 bitmap font, one string per row ('#' = ink).

const FONT: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", ".#.#.", "..#..", "..#..", "..#..", ".#.#.", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  a: [".....", ".....", ".###.", "....#", ".####", "#...#", ".####"],
  b: ["#....", "#....", "####.", "#...#", "#...#", "#...#", "####."],
  c: [".....", ".....", ".####", "#....", "#....", "#....", ".####"],
  d: ["....#", "....#", ".####", "#...#", "#...#", "#...#", ".####"],
  e: [".....", ".....", ".###.", "#...#", "#####", "#....", ".####"],
  f: ["..##.", ".#...", "####.", ".#...", ".#...", ".#...", ".#..."],
  g: [".....", ".####", "#...#", "#...#", ".####", "....#", ".###."],
  h: ["#....", "#....", "####.", "#...#", "#...#", "#...#", "#...#"],
  i: ["..#..", ".....", ".##..", "..#..", "..#..", "..#..", ".###."],
  j: ["...#.", ".....", "..##.", "...#.", "...#.", "...#.", ".##.."],
  k: ["#....", "#....", "#..#.", "#.#..", "##...", "#.#..", "#..#."],
  l: [".##..", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  m: [".....", ".....", "##.#.", "#.#.#", "#.#.#", "#.#.#", "#.#.#"],
  n: [".....", ".....", "####.", "#...#", "#...#", "#...#", "#...#"],
  o: [".....", ".....", ".###.", "#...#", "#...#", "#...#", ".###."],
  p: [".....", ".....", "####.", "#...#", "#...#", "####.", "#...."],
  q: [".....", ".....", ".####", "#...#", "#...#", ".####", "....#"],
  r: [".....", ".....", "#.##.", "##...", "#....", "#....", "#...."],
  s: [".....", ".....", ".####", "#....", ".###.", "....#", "####."],
  t: [".#...", ".#...", "####.", ".#...", ".#...", ".#...", "..##."],
  u: [".....", ".....", "#...#", "#...#", "#...#", "#..##", ".##.#"],
  v: [".....", ".....", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  w: [".....", ".....", "#...#", "#.#.#", "#.#.#", "#.#.#", ".#.#."],
  x: [".....", ".....", "#...#", ".#.#.", "..#..", ".#.#.", "#...#"],
  y: [".....", ".....", "#...#", "#...#", "#...#", ".####", "....#"],
  z: [".....", ".....", "#####", "...#.", "..#..", ".#...", "#####"],
  "0": [".###.", "#..##", "#.#.#", "##..#", "#...#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "..##.", ".#...", "#....", "#####"],
  "3": ["#####", "...#.", "..#..", "...#.", "....#", "#...#", ".###."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", "..#..", "..#..", "..#.."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  ",": [".....", ".....", ".....", ".....", ".##..", ".##..", ".#..."],
  ":": [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."],
  ";": [".....", ".##..", ".##..", ".....", ".##..", ".##..", ".#..."],
  "'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."],
  '"': [".#.#.", ".#.#.", ".....", ".....", ".....", ".....", "....."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  "/": ["....#", "....#", "...#.", "..#..", ".#...", "#....", "#...."],
  "(": ["...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#."],
  ")": [".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#..."],
  "%": ["##..#", "##.#.", "....#", "...#.", "..#..", ".#...", "#..##"],
  $: ["..#..", ".####", "#.#..", ".###.", "..#.#", "####.", "..#.."],
  "&": [".##..", "#..#.", "#.#..", ".#...", "#.#.#", "#..#.", ".##.#"],
  "+": [".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
  "?": [".###.", "#...#", "....#", "..##.", "..#..", ".....", "..#.."],
  "·": [".....", ".....", ".....", ".##..", ".##..", ".....", "....."],
  "•": [".....", ".....", ".###.", ".###.", ".###.", ".....", "....."],
  "×": [".....", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "....."],
  ">": ["#....", ".#...", "..#..", "...#.", "..#..", ".#...", "#...."],
  "<": ["....#", "...#.", "..#..", ".#...", "..#..", "...#.", "....#"],
  "=": [".....", ".....", "#####", ".....", "#####", ".....", "....."],
  "#": [".#.#.", ".#.#.", "#####", ".#.#.", "#####", ".#.#.", ".#.#."],
  "@": [".###.", "#...#", "#.###", "#.#.#", "#.###", "#....", ".####"],
  _: [".....", ".....", ".....", ".....", ".....", ".....", "#####"],
  "*": [".....", ".#.#.", "..#..", "#####", "..#..", ".#.#.", "....."],
};

const ADV = 6; // glyph advance in font units (5 px glyph + 1 px space)

function textWidth(s: string, scale: number): number {
  return s.length * ADV * scale - scale;
}

function drawText(x: number, y: number, s: string, scale: number, c: RGB, bold = false) {
  let cx = x;
  for (const ch of s) {
    const g = FONT[ch] ?? FONT["?"];
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if (g[r][col] === "#") {
          fillRect(cx + col * scale, y + r * scale, scale, scale, c);
          if (bold) fillRect(cx + col * scale + 1, y + r * scale, scale, scale, c);
        }
      }
    }
    cx += ADV * scale;
  }
}

function wrap(s: string, maxChars: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (cur === "") cur = w;
    else if (cur.length + 1 + w.length <= maxChars) cur += " " + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

// -------------------------------------------------------------------- scene
// A small flat illustration for the lead story: dawn over the strait, a
// cargo ship, a drone, and the rescue boat. Drawn with rects and circles.

function drawScene(x: number, y: number, w: number, h: number) {
  const skyTop: RGB = [247, 214, 160];
  const skyBot: RGB = [238, 166, 110];
  const seaTop: RGB = [44, 92, 128];
  const seaBot: RGB = [24, 58, 92];
  const horizon = y + Math.floor(h * 0.52);
  for (let yy = y; yy < horizon; yy++) {
    const t = (yy - y) / Math.max(1, horizon - y);
    fillRect(x, yy, w, 1, [
      Math.round(skyTop[0] + (skyBot[0] - skyTop[0]) * t),
      Math.round(skyTop[1] + (skyBot[1] - skyTop[1]) * t),
      Math.round(skyTop[2] + (skyBot[2] - skyTop[2]) * t),
    ]);
  }
  for (let yy = horizon; yy < y + h; yy++) {
    const t = (yy - horizon) / Math.max(1, y + h - horizon);
    fillRect(x, yy, w, 1, [
      Math.round(seaTop[0] + (seaBot[0] - seaTop[0]) * t),
      Math.round(seaTop[1] + (seaBot[1] - seaTop[1]) * t),
      Math.round(seaTop[2] + (seaBot[2] - seaTop[2]) * t),
    ]);
  }
  // sun
  fillCircle(x + Math.floor(w * 0.72), y + Math.floor(h * 0.3), 17, [250, 226, 150]);
  // distant headland
  fillRect(x, horizon - 10, Math.floor(w * 0.34), 10, [120, 96, 84]);
  fillRect(x, horizon - 16, Math.floor(w * 0.2), 6, [120, 96, 84]);
  // cargo ship silhouette
  const sx = x + Math.floor(w * 0.42), sy = horizon - 4;
  fillRect(sx, sy, 120, 10, [30, 30, 34]);
  fillRect(sx + 8, sy + 10, 104, 6, [30, 30, 34]);
  fillRect(sx + 92, sy - 16, 18, 16, [30, 30, 34]);
  fillRect(sx + 16, sy - 10, 26, 10, [168, 62, 48]);
  fillRect(sx + 46, sy - 10, 26, 10, [52, 96, 140]);
  // waves
  for (let i = 0; i < 26; i++) {
    const wx = x + 8 + ((i * 37) % (w - 40));
    const wy = horizon + 8 + ((i * 23) % (h - (horizon - y) - 16));
    hline(wx, wy, 14, [120, 170, 205], 2);
  }
  // drone (quadcopter) top-left
  const dx = x + 34, dy = y + 22;
  fillRect(dx, dy, 16, 5, [30, 30, 34]);
  fillRect(dx - 10, dy - 3, 12, 2, [30, 30, 34]);
  fillRect(dx + 14, dy - 3, 12, 2, [30, 30, 34]);
  fillCircle(dx - 4, dy - 4, 2, [30, 30, 34]);
  fillCircle(dx + 20, dy - 4, 2, [30, 30, 34]);
  // small rescue boat bottom-right
  const bx = x + Math.floor(w * 0.66), by = y + h - 26;
  fillRect(bx, by, 44, 7, [240, 240, 235]);
  fillRect(bx + 4, by + 7, 36, 4, [240, 240, 235]);
  fillRect(bx + 16, by - 7, 12, 7, [200, 60, 50]);
  // frame
  hline(x, y, w, INK, 2); hline(x, y + h - 2, w, INK, 2);
  fillRect(x, y, 2, h, INK); fillRect(x + w - 2, y, 2, h, INK);
}

// ------------------------------------------------------------------- layout

function render() {
  fillRect(0, 0, W, H, PAPER);
  const M = 16; // page margin
  const innerW = W - 2 * M;

  // masthead
  let y = 10;
  drawText(M, y, "THE WORLD TODAY", 6, INK, true);
  const dateStr = "Sunday · " + DATE;
  drawText(W - M - textWidth(dateStr, 2), y + 2, dateStr, 2, INK, true);
  const sub = "World news in one page";
  drawText(W - M - textWidth(sub, 2), y + 22, sub, 2, MUTED);
  y += 44;
  hline(M, y, innerW, INK, 3);
  hline(M, y + 5, innerW, INK, 1);
  y += 11;

  // lead block
  const leadTop = y;
  const sceneW = 300, sceneH = 116;
  const textW = innerW - sceneW - 14;
  drawText(M, y, LEAD.kicker, 2, RED, true);
  y += 19;
  const headLines = wrap(LEAD.headline, 28);
  for (const ln of headLines.slice(0, 2)) {
    drawText(M, y, ln, 4, INK, true);
    y += 31;
  }
  const deckLines = wrap(LEAD.deck, 54);
  for (const ln of deckLines.slice(0, 2)) {
    drawText(M, y, ln, 2, MUTED);
    y += 16;
  }
  drawText(M, y, LEAD.source + " · " + DATE, 2, NAVY, true);
  y += 17;
  drawScene(W - M - sceneW, leadTop, sceneW, sceneH);
  const cap = "Dawn over the Strait of Hormuz, 6 December 2026.";
  drawText(W - M - sceneW, leadTop + sceneH + 3, cap, 1, MUTED);
  y = Math.max(y, leadTop + sceneH + 13);
  hline(M, y, innerW, INK, 2);
  y += 7;

  // story grid: 3 columns x 9 rows
  const cols = 3, rows = 9;
  const gap = 8;
  const cardW = Math.floor((innerW - gap * (cols - 1)) / cols);
  const cardH = 78;
  const gridTop = y;
  for (let i = 0; i < STORIES.length && i < cols * rows; i++) {
    const s = STORIES[i];
    const cx = M + (i % cols) * (cardW + gap);
    const cy = gridTop + Math.floor(i / cols) * (cardH + 3);
    fillRect(cx, cy, cardW, cardH, CARD);
    hline(cx, cy, cardW, SECTION_COLOR[s.section] ?? INK, 3);
    drawText(cx + 8, cy + 5, s.section, 1, SECTION_COLOR[s.section] ?? INK, true);
    const lines = wrap(s.headline, 25).slice(0, 2);
    let ly = cy + 14;
    for (const ln of lines) {
      drawText(cx + 8, ly, ln, 2, INK, true);
      ly += 15;
    }
    drawText(cx + 8, cy + 46, s.source, 2, MUTED);
    drawText(cx + 8, cy + 61, DATE, 2, MUTED);
  }
  y = gridTop + rows * (cardH + 3) + 2;

  // background strip
  hline(M, y, innerW, INK, 2);
  y += 6;
  drawText(M, y, "BACKGROUND - EARLIER, CLEARLY DATED", 2, MUTED, true);
  y += 20;
  const bgW = Math.floor((innerW - gap * 2) / 3);
  for (let i = 0; i < BACKGROUND.length; i++) {
    const b = BACKGROUND[i];
    const cx = M + i * (bgW + gap);
    const lines = wrap(b.headline, 25).slice(0, 2);
    let ly = y;
    for (const ln of lines) {
      drawText(cx, ly, ln, 2, INK);
      ly += 15;
    }
    drawText(cx, y + 32, b.source + " · " + b.date, 1, MUTED);
  }
  y += 46;
  hline(M, y, innerW, RULE, 1);
  y += 5;
  const foot =
    "Every story names its source. Compiled from reports published by " + DATE + " (UTC).";
  drawText(M, y, foot, 1, MUTED);
}

// ---------------------------------------------------------------------- PNG

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function encodePNG(): Uint8Array {
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W);
  dv.setUint32(4, H);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  const raw = new Uint8Array(H * (1 + W * 3));
  for (let yy = 0; yy < H; yy++) {
    raw[yy * (1 + W * 3)] = 0; // filter: none
    raw.set(px.subarray(yy * W * 3, (yy + 1) * W * 3), yy * (1 + W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  const parts = [sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", new Uint8Array(0))];
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

// ---------------------------------------------------------------------- run

render();
const png = encodePNG();
const outPath = process.argv[2] ?? "/output/entry.png";
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, png);
console.log(`wrote ${outPath}: ${W}x${H}, ${png.length} bytes, ${STORIES.length + 1} stories dated ${DATE} + ${BACKGROUND.length} background`);
