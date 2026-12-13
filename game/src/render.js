// Canvas rendering: the ash board and its terrain, distinct silhouettes for
// every class, move/attack/ability overlays that never hide the board, the
// initiative order bar, and the side panel with unit card, damage forecast,
// action buttons and battle log. Buttons are registered each frame for the
// input module to hit-test.

import {
  COLS, ROWS, TILE, BOARD_X, BOARD_Y, PANEL_X, PALETTE, TERRAIN,
  CLASSES, ENEMIES, MISSIONS, HELP_LINES,
} from "./config.js";
import { tileHash } from "./random.js";
import { terrainAt, rangeTiles, crossTiles, lineTiles, manhattan } from "./pathfind.js";
import { forecastAttack } from "./combat.js";
import { activeUnit, tileCenter } from "./state.js";

export const buttons = [];

const FONT = "'Trebuchet MS', 'Segoe UI', Verdana, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";

function text(ctx, str, x, y, size, color, align = "left", weight = "", font = FONT) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxWidth, size, color, lineHeight = size + 5) {
  ctx.font = `${size}px ${FONT}`;
  const words = str.split(" ");
  let line = "", yy = y;
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, yy, size, color);
      line = word; yy += lineHeight;
    } else line = trial;
  }
  if (line) { text(ctx, line, x, yy, size, color); yy += lineHeight; }
  return yy;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panelBox(ctx, x, y, w, h, fill = PALETTE.panel) {
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawButton(ctx, game, id, x, y, w, h, label, sub, enabled = true, hot = false) {
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = !enabled ? "#332c47" : hot ? "#7a4d16" : "#3d3358";
  ctx.fill();
  ctx.strokeStyle = hot ? PALETTE.gold : PALETTE.panelEdge;
  ctx.lineWidth = hot ? 2 : 1.2;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + (sub ? 21 : h / 2 + 5), 15,
    enabled ? "#fff4dd" : "#8d84a8", "center", "bold");
  if (sub) text(ctx, sub, x + w / 2, y + 38, 11.5, enabled ? PALETTE.parchmentDim : "#6f6690", "center");
  if (enabled) buttons.push({ id, x, y, w, h });
}

// --- terrain ---------------------------------------------------------------
const TILE_COLORS = {
  ".": ["#9a8a68", "#8d7d5e"], F: ["#4d6b4a", "#425e40"], H: ["#a3906a", "#96835f"],
  R: ["#8a7f74", "#7c7166"], W: ["#274b5c", "#1f3f4f"], B: ["#7d7466", "#6f6659"],
  S: ["#a89468", "#9a855c"], "#": ["#5c5468", "#504a5e"],
};

function drawTile(ctx, game, x, y) {
  const ch = game.map[y][x];
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  const colors = TILE_COLORS[ch] || TILE_COLORS["."];
  ctx.fillStyle = colors[(x + y) % 2];
  ctx.fillRect(px, py, TILE, TILE);
  // Deterministic ash speckles so the board reads as ground, not graph paper.
  ctx.fillStyle = "rgba(30,25,20,0.16)";
  for (let i = 0; i < 5; i++) {
    const sx = px + 6 + tileHash(x, y, i) * (TILE - 12);
    const sy = py + 6 + tileHash(x, y, i + 9) * (TILE - 12);
    ctx.fillRect(sx, sy, 3, 2);
  }
  const cx = px + TILE / 2, cy = py + TILE / 2;
  if (ch === "F") {
    // Glasswood: pale translucent pines.
    for (const [ox, oy, s] of [[-14, 8, 1], [10, 12, 0.8], [0, -6, 1.15]]) {
      ctx.fillStyle = "rgba(190,230,205,0.85)";
      ctx.beginPath();
      ctx.moveTo(cx + ox, cy + oy - 22 * s);
      ctx.lineTo(cx + ox - 11 * s, cy + oy + 8 * s);
      ctx.lineTo(cx + ox + 11 * s, cy + oy + 8 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(90,140,110,0.9)";
      ctx.beginPath();
      ctx.moveTo(cx + ox, cy + oy - 14 * s);
      ctx.lineTo(cx + ox - 8 * s, cy + oy + 8 * s);
      ctx.lineTo(cx + ox + 8 * s, cy + oy + 8 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#4a3826";
      ctx.fillRect(cx + ox - 2, cy + oy + 8 * s, 4, 6);
    }
  } else if (ch === "H") {
    ctx.strokeStyle = "rgba(70,55,35,0.55)";
    ctx.lineWidth = 2;
    for (const r of [10, 18, 26]) {
      ctx.beginPath();
      ctx.arc(cx, cy + 16, r, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    ctx.fillStyle = "#6b5636";
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy - 8); ctx.lineTo(cx + 6, cy - 8); ctx.lineTo(cx, cy - 20);
    ctx.closePath(); ctx.fill();
  } else if (ch === "R") {
    ctx.fillStyle = "#b3a695";
    ctx.fillRect(px + 8, py + 34, 16, 14);
    ctx.fillRect(px + 34, py + 12, 13, 30);
    ctx.fillStyle = "#c4b7a3";
    ctx.fillRect(px + 34, py + 12, 13, 6);
    ctx.fillRect(px + 8, py + 34, 16, 5);
    ctx.strokeStyle = "rgba(60,50,40,0.6)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px + 34.5, py + 12.5, 12, 29);
  } else if (ch === "W") {
    ctx.strokeStyle = "rgba(150,210,225,0.5)";
    ctx.lineWidth = 2;
    const wave = Math.sin(game.time * 1.6 + x * 1.3 + y * 2.1) * 3;
    for (const oy of [-12, 2, 16]) {
      ctx.beginPath();
      ctx.moveTo(px + 8, cy + oy);
      ctx.quadraticCurveTo(px + 22, cy + oy - 5 + wave, px + 36, cy + oy);
      ctx.quadraticCurveTo(px + 46, cy + oy + 4 - wave, px + TILE - 6, cy + oy);
      ctx.stroke();
    }
  } else if (ch === "B") {
    ctx.fillStyle = "#a99c86";
    for (const [ox, oy, r] of [[-16, -10, 11], [8, -14, 13], [-6, 8, 12], [16, 12, 10]]) {
      ctx.beginPath();
      ctx.ellipse(cx + ox, cy + oy, r, r * 0.62, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(60,50,40,0.45)";
      ctx.stroke();
    }
  } else if (ch === "S") {
    // Wayside shrine: little roofed bell.
    ctx.fillStyle = "#5c4632";
    ctx.fillRect(cx - 13, cy - 2, 4, 20);
    ctx.fillRect(cx + 9, cy - 2, 4, 20);
    ctx.fillStyle = "#7a3b2e";
    ctx.beginPath();
    ctx.moveTo(cx - 19, cy - 2); ctx.lineTo(cx + 19, cy - 2); ctx.lineTo(cx, cy - 20);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy + 12);
    ctx.quadraticCurveTo(cx - 8, cy - 2, cx, cy - 4);
    ctx.quadraticCurveTo(cx + 8, cy - 2, cx + 7, cy + 12);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy + 15, 3, 0, Math.PI * 2); ctx.fill();
  } else if (ch === "#") {
    ctx.fillStyle = "#6e6480";
    ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
    ctx.strokeStyle = "rgba(30,25,45,0.7)";
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    ctx.beginPath();
    ctx.moveTo(px + 3, py + 21); ctx.lineTo(px + TILE - 3, py + 21);
    ctx.moveTo(px + 3, py + 40); ctx.lineTo(px + TILE - 3, py + 40);
    ctx.moveTo(px + 30, py + 3); ctx.lineTo(px + 30, py + 21);
    ctx.moveTo(px + 18, py + 21); ctx.lineTo(px + 18, py + 40);
    ctx.moveTo(px + 42, py + 40); ctx.lineTo(px + 42, py + TILE - 3);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(35,28,20,0.28)";
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// --- units -----------------------------------------------------------------
// Each class has a silhouette you can name at a glance: tower shield, bow,
// swinging censer, long spear, hand-bell — and husk, moth, brute, cantor.
function drawUnitFigure(ctx, unit, cx, cy, scale = 1) {
  const player = unit.side === "player";
  const main = player ? "#2e8f86" : "#8c3a2b";
  const dark = player ? "#1d5a54" : "#5e271c";
  const accent = player ? "#e0a83c" : "#d8cfc0";
  const skin = player ? "#e8b98d" : "#b9ac96";
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  const bob = Math.sin(unit.bob) * 1.2;
  ctx.translate(0, bob);
  const cls = unit.cls;
  if (cls === "bellwarden") {
    ctx.fillStyle = dark; // cloak
    ctx.beginPath(); ctx.moveTo(-11, 18); ctx.lineTo(-7, -8); ctx.lineTo(7, -8); ctx.lineTo(11, 18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = main; // tower shield
    roundRect(ctx, -17, -12, 20, 30, 5); ctx.fill();
    ctx.strokeStyle = accent; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = accent; // bell emblem
    ctx.beginPath(); ctx.moveTo(-11, 8); ctx.quadraticCurveTo(-12, -4, -7, -6);
    ctx.quadraticCurveTo(-2, -4, -3, 8); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(-7, 11, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(6, -14, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#9aa3ad"; // helm
    ctx.beginPath(); ctx.arc(6, -15, 7.5, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(4.5, -23, 3, 6);
    ctx.strokeStyle = "#6e5636"; ctx.lineWidth = 3.5; // mace
    ctx.beginPath(); ctx.moveTo(11, 2); ctx.lineTo(18, -10); ctx.stroke();
    ctx.fillStyle = "#9aa3ad"; ctx.beginPath(); ctx.arc(19, -12, 4.5, 0, Math.PI * 2); ctx.fill();
  } else if (cls === "chimearcher") {
    ctx.fillStyle = main; // hooded cloak
    ctx.beginPath(); ctx.moveTo(-10, 18); ctx.lineTo(-6, -10); ctx.quadraticCurveTo(0, -22, 7, -12);
    ctx.lineTo(10, 18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(1, -13, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#7a5230"; ctx.lineWidth = 3; // bow
    ctx.beginPath(); ctx.arc(13, -2, 16, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = "#e8dcc0"; ctx.lineWidth = 1.2;
    const bx = 13 + Math.cos(1.25) * 16, by = Math.sin(1.25) * 16;
    ctx.beginPath(); ctx.moveTo(bx, -2 - by); ctx.lineTo(4, -2); ctx.lineTo(bx, -2 + by); ctx.stroke();
    ctx.fillStyle = accent; // chimes on the string
    for (const oy of [-9, 0, 9]) { ctx.beginPath(); ctx.arc(9, -2 + oy, 2.2, 0, Math.PI * 2); ctx.fill(); }
  } else if (cls === "censer") {
    ctx.fillStyle = "#e6ddc8"; // pale robe
    ctx.beginPath(); ctx.moveTo(-11, 18); ctx.lineTo(-6, -9); ctx.lineTo(6, -9); ctx.lineTo(11, 18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = main; ctx.fillRect(-11, 12, 22, 4);
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, -15, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = accent; ctx.fillRect(-7, -23, 14, 4); // circlet
    ctx.strokeStyle = "#8a8f98"; ctx.lineWidth = 1.6; // chain
    ctx.beginPath(); ctx.moveTo(7, -4); ctx.quadraticCurveTo(16, 2, 17, 9); ctx.stroke();
    ctx.fillStyle = "#c9973f"; // censer bowl
    ctx.beginPath(); ctx.arc(17, 13, 5.5, 0, Math.PI); ctx.fill();
    ctx.fillRect(11.5, 7, 11, 2.5);
    ctx.fillStyle = "rgba(200,220,215,0.75)"; // smoke curls
    for (const [ox, oy, r] of [[15, 2, 3], [18, -4, 4], [14, -10, 3]]) {
      ctx.beginPath(); ctx.arc(ox, oy, r, 0, Math.PI * 2); ctx.fill();
    }
  } else if (cls === "ropespear") {
    ctx.fillStyle = main;
    ctx.beginPath(); ctx.moveTo(-9, 18); ctx.lineTo(-6, -9); ctx.lineTo(6, -9); ctx.lineTo(9, 18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#c14b32"; // scarf
    ctx.beginPath(); ctx.moveTo(-7, -10); ctx.lineTo(-19, -4); ctx.lineTo(-8, -2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, -15, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(0, -17, 6.8, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#7a5230"; ctx.lineWidth = 3; // long spear
    ctx.beginPath(); ctx.moveTo(-8, 14); ctx.lineTo(17, -20); ctx.stroke();
    ctx.fillStyle = "#cfd6de";
    ctx.beginPath(); ctx.moveTo(17, -20); ctx.lineTo(12, -17); ctx.lineTo(19, -13); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(232,220,192,0.8)"; ctx.lineWidth = 1.4; // rope
    ctx.beginPath(); ctx.moveTo(15, -16); ctx.quadraticCurveTo(2, -2, -6, 10); ctx.stroke();
  } else if (cls === "bellringer") {
    ctx.fillStyle = "#4a3f63"; // violet robe
    ctx.beginPath(); ctx.moveTo(-12, 18); ctx.lineTo(-7, -10); ctx.lineTo(7, -10); ctx.lineTo(12, 18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = accent; ctx.fillRect(-2, -10, 4, 28);
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, -16, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#332a4a"; // tall hat
    ctx.beginPath(); ctx.moveTo(-7, -19); ctx.lineTo(7, -19); ctx.lineTo(3, -31); ctx.lineTo(-3, -31); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#6e5636"; ctx.lineWidth = 3; // staff
    ctx.beginPath(); ctx.moveTo(12, 18); ctx.lineTo(12, -18); ctx.stroke();
    ctx.fillStyle = PALETTE.gold; // hand-bell
    ctx.beginPath(); ctx.moveTo(6, -12); ctx.quadraticCurveTo(5, -22, 12, -24);
    ctx.quadraticCurveTo(19, -22, 18, -12); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(12, -9, 2.6, 0, Math.PI * 2); ctx.fill();
  } else if (cls === "husk") {
    ctx.fillStyle = "#6b6257"; // hunched ash body
    ctx.beginPath(); ctx.moveTo(-11, 18); ctx.quadraticCurveTo(-13, -6, -2, -12);
    ctx.quadraticCurveTo(10, -14, 11, 2); ctx.lineTo(9, 18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#8d8271"; ctx.beginPath(); ctx.arc(4, -14, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#2b2620"; // hollow eyes
    ctx.beginPath(); ctx.arc(2, -14, 1.8, 0, Math.PI * 2); ctx.arc(7, -14, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#4c4438"; ctx.lineWidth = 3; // rust hook
    ctx.beginPath(); ctx.moveTo(10, 4); ctx.quadraticCurveTo(19, 0, 17, -11); ctx.stroke();
    ctx.fillStyle = "rgba(200,195,185,0.5)"; // ash shedding
    for (const [ox, oy] of [[-8, 6], [6, 12], [-3, -2]]) {
      ctx.beginPath(); ctx.arc(ox, oy, 2.4, 0, Math.PI * 2); ctx.fill();
    }
  } else if (cls === "moth") {
    ctx.fillStyle = "rgba(216,207,192,0.92)"; // wings
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * 14, -12, 14, 7, s * -0.55, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.ellipse(s * 11, 2, 10, 5.5, s * 0.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = "#5e4a3a";
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 16, -14, 3, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = "#7a6752"; // body
    ctx.beginPath(); ctx.ellipse(0, 0, 6, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#3a2f26"; ctx.beginPath(); ctx.arc(0, -13, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffcf6a";
    ctx.beginPath(); ctx.arc(-2, -13, 1.6, 0, Math.PI * 2); ctx.arc(2, -13, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#3a2f26"; ctx.lineWidth = 1.6; // antennae
    ctx.beginPath(); ctx.moveTo(-2, -17); ctx.quadraticCurveTo(-8, -24, -12, -23);
    ctx.moveTo(2, -17); ctx.quadraticCurveTo(8, -24, 12, -23); ctx.stroke();
  } else if (cls === "brute") {
    ctx.fillStyle = "#5e4632"; // massive frame
    ctx.beginPath(); ctx.moveTo(-16, 19); ctx.lineTo(-13, -12); ctx.lineTo(13, -12); ctx.lineTo(16, 19); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#7a5c40"; ctx.fillRect(-13, -12, 26, 9);
    ctx.fillStyle = "#a98a68"; ctx.beginPath(); ctx.arc(0, -17, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#2b2620";
    ctx.beginPath(); ctx.arc(-3, -17, 1.8, 0, Math.PI * 2); ctx.arc(3, -17, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#4c3826"; ctx.lineWidth = 5; // clapper club
    ctx.beginPath(); ctx.moveTo(13, 6); ctx.lineTo(22, -14); ctx.stroke();
    ctx.fillStyle = "#8a8f98"; ctx.beginPath(); ctx.arc(23, -17, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#6e747e"; ctx.beginPath(); ctx.arc(21, -19, 2.6, 0, Math.PI * 2); ctx.fill();
  } else if (cls === "cantor" || cls === "ninth") {
    const boss = cls === "ninth";
    ctx.fillStyle = boss ? "#3a2438" : "#46324a"; // tall choir robe
    ctx.beginPath(); ctx.moveTo(-12, 19); ctx.lineTo(-7, -14); ctx.lineTo(7, -14); ctx.lineTo(12, 19); ctx.closePath(); ctx.fill();
    ctx.fillStyle = boss ? PALETTE.gold : "#b9ac96";
    ctx.fillRect(-2, -14, 4, 33);
    ctx.fillStyle = "#e6ddc8"; // mask
    ctx.beginPath(); ctx.ellipse(0, -19, 6.5, 8.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#241d2e";
    ctx.beginPath(); ctx.ellipse(-2.6, -20, 1.7, 2.6, 0, 0, Math.PI * 2);
    ctx.ellipse(2.6, -20, 1.7, 2.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -13.5, 2.2, 3, 0, 0, Math.PI * 2); ctx.fill();
    if (boss) { // the stolen bell worn as a helm
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath(); ctx.moveTo(-11, -24); ctx.quadraticCurveTo(-12, -42, 0, -44);
      ctx.quadraticCurveTo(12, -42, 11, -24); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#9a741f"; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -21, 3.4, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = "#6e5636"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(12, 18); ctx.lineTo(12, -20); ctx.stroke();
      ctx.fillStyle = "#9aa3ad";
      ctx.beginPath(); ctx.moveTo(7, -14); ctx.quadraticCurveTo(6, -23, 12, -25);
      ctx.quadraticCurveTo(18, -23, 17, -14); ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

function drawUnit(ctx, game, unit) {
  const active = activeUnit(game);
  const isActive = active && active.id === unit.id && game.mode === "battle";
  const orderIdx = game.order.indexOf(unit.id);
  const done = game.mode === "battle" && orderIdx >= 0 && orderIdx < game.turnIdx;
  const lungePx = unit.lunge * 13;
  const cx = unit.px + unit.lungeDir.x * lungePx;
  const cy = unit.py + unit.lungeDir.y * lungePx * 0.6;
  ctx.save();
  if (!unit.alive) ctx.globalAlpha = Math.max(0, 0.85 - unit.deathT);
  else if (done) ctx.globalAlpha = 0.72;
  // Ground shadow + team ring.
  ctx.fillStyle = "rgba(20,16,12,0.35)";
  ctx.beginPath(); ctx.ellipse(cx, cy + 20, 19, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.side === "player" ? PALETTE.tealBright : PALETTE.rustBright;
  ctx.lineWidth = isActive ? 3.5 : 2.2;
  ctx.beginPath(); ctx.ellipse(cx, cy + 20, 20, 7, 0, 0, Math.PI * 2); ctx.stroke();
  if (isActive) {
    const pulse = 1 + Math.sin(game.time * 5) * 0.06;
    ctx.strokeStyle = "rgba(255,215,106,0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, cy + 20, 24 * pulse, 8.5 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
    // Bouncing marker arrow.
    const ay = cy - 52 + Math.sin(game.time * 5) * 3;
    ctx.fillStyle = "#ffd76a";
    ctx.beginPath();
    ctx.moveTo(cx - 7, ay); ctx.lineTo(cx + 7, ay); ctx.lineTo(cx, ay + 10);
    ctx.closePath(); ctx.fill();
  }
  const scale = unit.boss ? 1.28 : unit.cls === "brute" ? 1.14 : 1;
  const sink = unit.alive ? 0 : unit.deathT * 10;
  drawUnitFigure(ctx, unit, cx, cy + sink, scale);
  if (unit.flash > 0) {
    ctx.globalAlpha = unit.flash * 0.55;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(cx, cy - 4, 24, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (!unit.alive) return;
  // Name + HP bar.
  const w = 46, bx = cx - w / 2, by = cy - 46 * scale;
  ctx.fillStyle = "rgba(20,16,28,0.78)";
  roundRect(ctx, bx - 2, by - 13, w + 4, 22, 4); ctx.fill();
  text(ctx, unit.name, cx, by - 3, 10.5, "#fff4dd", "center", "bold");
  ctx.fillStyle = "#3a3348"; ctx.fillRect(bx, by + 1, w, 5);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? "#58c96b" : frac > 0.25 ? "#e0a83c" : "#e04c3c";
  ctx.fillRect(bx, by + 1, w * frac, 5);
  text(ctx, `${unit.hp}`, cx + w / 2 + 9, by + 6, 10, "#fff4dd", "left", "bold");
  if (unit.guarded) text(ctx, "🛡", cx - w / 2 - 4, by + 6, 11, "#4fd1c0", "right");
  if (unit.stunned) {
    for (let i = 0; i < 3; i++) {
      const a = game.time * 3 + i * 2.1;
      text(ctx, "✦", cx + Math.cos(a) * 14, cy - 34 + Math.sin(a) * 4, 12, "#c9a7ff", "center");
    }
  }
}

function tileOverlay(ctx, x, y, fill, edge) {
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  ctx.fillStyle = fill;
  ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
}

function drawOverlays(ctx, game) {
  const unit = activeUnit(game);
  if (!unit || game.mode !== "battle") return;
  const playerTurn = unit.side === "player" && !game.queue.length;
  if (playerTurn && game.phase === "select" && !unit.moved && game.reach) {
    for (const k of game.reach.dist.keys()) {
      const [x, y] = k.split(",").map(Number);
      if (x === unit.x && y === unit.y) continue;
      tileOverlay(ctx, x, y, PALETTE.moveFill, "rgba(140,205,255,0.55)");
    }
  }
  if (playerTurn && game.phase === "attack") {
    for (const t of rangeTiles(unit.x, unit.y, unit.range[0], unit.range[1])) {
      tileOverlay(ctx, t.x, t.y, PALETTE.attackFill, "rgba(255,150,120,0.5)");
    }
  }
  if (playerTurn && game.phase === "ability") {
    const ab = unit.ability;
    if (ab.range) {
      for (const t of rangeTiles(unit.x, unit.y, ab.range[0], ab.range[1])) {
        tileOverlay(ctx, t.x, t.y,
          ab.kind === "heal" ? "rgba(90,220,140,0.3)" : PALETTE.abilityFill,
          ab.kind === "heal" ? "rgba(140,255,180,0.6)" : "rgba(205,180,255,0.55)");
      }
    }
    if (ab.kind === "line") {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        for (let i = 1; i <= ab.range[1]; i++) {
          const x = unit.x + dx * i, y = unit.y + dy * i;
          if (x < 0 || y < 0 || x >= COLS || y >= ROWS) break;
          tileOverlay(ctx, x, y, PALETTE.abilityFill, "rgba(205,180,255,0.55)");
        }
      }
    }
  }
  // Ability blast preview under the cursor.
  if (playerTurn && game.previewTiles) {
    for (const t of game.previewTiles) {
      tileOverlay(ctx, t.x, t.y, "rgba(255,190,80,0.45)", "#ffd76a");
    }
  }
  if (game.abilityTiles) {
    for (const t of game.abilityTiles) {
      tileOverlay(ctx, t.x, t.y, "rgba(255,220,140,0.55)", "#fff0c0");
    }
  }
  // Attackable enemies get a pulsing target ring in select/attack phases.
  if (playerTurn && !unit.acted && (game.phase === "select" || game.phase === "attack")) {
    for (const foe of game.units) {
      if (!foe.alive || foe.side === unit.side) continue;
      const d = manhattan(unit.x, unit.y, foe.x, foe.y);
      if (d < unit.range[0] || d > unit.range[1]) continue;
      const c = tileCenter(foe.x, foe.y);
      ctx.strokeStyle = `rgba(255,90,60,${0.65 + Math.sin(game.time * 6) * 0.3})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(c.px, c.py - 4, 26, 0, Math.PI * 2); ctx.stroke();
      text(ctx, "⚔", c.px + 20, c.py - 26, 15, "#ff9a7a", "center", "bold");
    }
  }
  // Planned route to the hovered/cursor tile.
  if (playerTurn && game.phase === "select" && !unit.moved && game.reach) {
    const target = game.hover || game.cursor;
    if (target && game.reach.dist.has(target.x + "," + target.y) &&
        !(target.x === unit.x && target.y === unit.y)) {
      const path = [];
      let k = target.x + "," + target.y;
      while (k && k !== unit.x + "," + unit.y) {
        const [x, y] = k.split(",").map(Number);
        path.unshift({ x, y });
        k = game.reach.parent.get(k);
      }
      ctx.fillStyle = "#ffffff";
      for (const p of path) {
        const c = tileCenter(p.x, p.y);
        ctx.beginPath(); ctx.arc(c.px, c.py, 4.5, 0, Math.PI * 2); ctx.fill();
      }
      const cost = game.reach.dist.get(target.x + "," + target.y);
      const c = tileCenter(target.x, target.y);
      ctx.fillStyle = "rgba(20,16,28,0.85)";
      roundRect(ctx, c.px - 24, c.py + 14, 48, 18, 5); ctx.fill();
      text(ctx, `move ${cost}`, c.px, c.py + 27, 11.5, "#cfe8ff", "center", "bold");
    }
  }
  // Cursor.
  if (playerTurn) {
    const c = game.hover || game.cursor;
    if (c) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.4;
      ctx.strokeRect(BOARD_X + c.x * TILE + 1.5, BOARD_Y + c.y * TILE + 1.5, TILE - 3, TILE - 3);
    }
  }
}

function drawBoard(ctx, game) {
  // Frame.
  roundRect(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 12);
  ctx.fillStyle = "#3a2f26";
  ctx.fill();
  ctx.strokeStyle = "#6e5636";
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTile(ctx, game, x, y);
  }
  drawOverlays(ctx, game);
  const sorted = [...game.units].sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnit(ctx, game, unit);
  // Projectiles: arrows arc, bells ring outward, dirges crawl.
  for (const p of game.projectiles) {
    const t = Math.min(1, p.t);
    const px = p.x0 + (p.x1 - p.x0) * t;
    const py = p.y0 + (p.y1 - p.y0) * t - Math.sin(t * Math.PI) * 42;
    if (p.cls === "chimearcher") {
      const ang = Math.atan2(p.y1 - p.y0, p.x1 - p.x0);
      ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
      ctx.strokeStyle = "#e8dcc0"; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(9, 0); ctx.stroke();
      ctx.fillStyle = "#ffd76a";
      ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(7, -3.5); ctx.lineTo(7, 3.5); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else {
      ctx.strokeStyle = p.side === "player" ? "#ffd76a" : "#c9a7ff";
      ctx.lineWidth = 2.5;
      for (const r of [6, 12, 18]) {
        ctx.globalAlpha = 0.85 - r / 30;
        ctx.beginPath(); ctx.arc(px, py, r * (0.5 + t), 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }
  for (const p of game.particles) {
    ctx.globalAlpha = 1 - p.t / p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.px, p.py, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of game.floaters) {
    ctx.globalAlpha = Math.min(1, 1.6 - f.t);
    text(ctx, f.text, f.px + 1, f.py + 1, 19, "rgba(0,0,0,0.65)", "center", "bold");
    text(ctx, f.text, f.px, f.py, 19, f.color, "center", "bold");
  }
  ctx.globalAlpha = 1;
}

function drawTopBar(ctx, game) {
  ctx.fillStyle = "#1d1a26";
  ctx.fillRect(0, 0, 1280, 84);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(0, 82, 1280, 2);
  text(ctx, "🔔 NINTH BELL", 24, 36, 27, "#ffd76a", "left", "bold", SERIF);
  const mission = MISSIONS[game.missionIdx];
  text(ctx, game.mode === "title" ? "Wardens of the Ashen Vale" : mission.title,
    24, 62, 15, PALETTE.parchmentDim);
  if (game.mode === "battle" || game.mode === "victory" || game.mode === "defeat") {
    const enemiesLeft = game.units.filter((u) => u.side === "enemy" && u.alive).length;
    text(ctx, `Round ${game.round}`, 302, 34, 17, "#fff4dd", "left", "bold");
    text(ctx, `${enemiesLeft} foes left`, 302, 58, 13.5, PALETTE.parchmentDim);
    // Initiative order chips.
    text(ctx, "TURN ORDER →", 302, 78, 10.5, PALETTE.parchmentDim, "left", "bold");
    const chipW = 56, startX = 438;
    game.order.forEach((id, i) => {
      const unit = game.units.find((u) => u.id === id);
      if (!unit) return;
      const x = startX + i * (chipW + 4);
      if (x + chipW > 1256) return;
      const isActive = i === game.turnIdx && game.mode === "battle";
      roundRect(ctx, x, 8, chipW, 66, 8);
      ctx.fillStyle = !unit.alive ? "#2a2536"
        : isActive ? "#7a4d16"
        : unit.side === "player" ? "#234e4a" : "#5e2b20";
      ctx.fill();
      ctx.strokeStyle = isActive ? "#ffd76a" : PALETTE.panelEdge;
      ctx.lineWidth = isActive ? 2.4 : 1.2;
      ctx.stroke();
      ctx.save();
      if (!unit.alive) ctx.globalAlpha = 0.35;
      else if (i < game.turnIdx) ctx.globalAlpha = 0.6;
      const ghost = { ...unit, bob: 0, px: 0, py: 0 };
      drawUnitFigure(ctx, ghost, x + chipW / 2, 34, 0.72);
      ctx.restore();
      text(ctx, unit.name.split(" ").pop(), x + chipW / 2, 68, 10.5,
        unit.alive ? "#fff4dd" : "#6f6690", "center", "bold");
      if (unit.stunned && unit.alive) text(ctx, "✦", x + chipW - 9, 20, 13, "#c9a7ff", "center");
    });
  } else {
    text(ctx, "A turn-based tactics game of bells, ash and flanking",
      420, 40, 17, PALETTE.parchment);
    text(ctx, "3 missions · 5 wardens · initiative turns · terrain & abilities",
      420, 64, 14, PALETTE.parchmentDim);
  }
}

function classOf(unit) {
  return unit.side === "player" ? CLASSES[unit.cls] : ENEMIES[unit.cls];
}

function drawUnitCard(ctx, game, unit, x, y, w) {
  const cls = classOf(unit);
  text(ctx, `${unit.name}${unit.side === "player" ? ` · Lv ${unit.level}` : ""}`,
    x, y + 19, 20, "#fff4dd", "left", "bold", SERIF);
  text(ctx, cls.name + (unit.boss ? " — BOSS" : ""), x, y + 39, 13.5,
    unit.side === "player" ? PALETTE.tealBright : PALETTE.rustBright, "left", "bold");
  text(ctx, cls.weapon, x + w, y + 39, 12.5, PALETTE.parchmentDim, "right");
  // HP bar.
  ctx.fillStyle = "#3a3348";
  roundRect(ctx, x, y + 47, w, 15, 5); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? "#58c96b" : frac > 0.25 ? "#e0a83c" : "#e04c3c";
  if (frac > 0) { roundRect(ctx, x, y + 47, w * frac, 15, 5); ctx.fill(); }
  text(ctx, `HP ${unit.hp} / ${unit.maxHp}`, x + w / 2, y + 59, 12, "#14101e", "center", "bold");
  const terr = terrainAt(game, unit.x, unit.y);
  const range = unit.range[0] === unit.range[1]
    ? unit.range[0] : `${unit.range[0]}-${unit.range[1]}`;
  text(ctx,
    `ATK ${unit.atk} · DEF ${unit.def}${unit.guarded ? "+3" : ""} · MOVE ${unit.move} · RANGE ${range} · SPD ${unit.spd}`,
    x, y + 82, 14.5, "#fff4dd", "left", "bold");
  text(ctx, `Standing: ${terr.name}`, x + w, y + 82, 12.5, PALETTE.gold, "right", "bold");
  return y + 90;
}

function drawForecast(ctx, game, x, y, w) {
  const f = game.forecastFor;
  if (!f) return y;
  const { attacker, target } = f;
  const fc = forecastAttack(game, attacker, target);
  panelBox(ctx, x, y, w, 118, "#33261f");
  text(ctx, `⚔ ${attacker.name} → ${target.name}`, x + 14, y + 24, 16, "#ffd76a", "left", "bold");
  text(ctx, `${fc.hit}% hit`, x + 14, y + 52, 24, "#ffffff", "left", "bold");
  text(ctx, `${fc.damage} dmg${fc.lethal ? " — LETHAL" : ""}`, x + 130, y + 52, 24,
    fc.lethal ? "#ff7a52" : "#ffffff", "left", "bold");
  text(ctx, `crit ${fc.critChance}% → ${fc.critDamage}`, x + w - 14, y + 52, 14,
    PALETTE.parchmentDim, "right");
  let yy = y + 74;
  if (fc.reasons.length) {
    text(ctx, fc.reasons.join(" · "), x + 14, yy, 13, "#bfe3d8");
    yy += 19;
  }
  if (fc.counter) {
    text(ctx, fc.counter.lethal
      ? "No counter — the target falls."
      : `Counter: ${fc.counter.hit}% for ${fc.counter.damage} dmg.`,
      x + 14, yy, 13.5, "#ffb35c", "left", "bold");
  } else {
    text(ctx, "No counterattack from this range.", x + 14, yy, 13.5, "#bfe3d8");
  }
  return y + 128;
}

function drawPanel(ctx, game) {
  const x = PANEL_X, w = 1256 - PANEL_X;
  panelBox(ctx, x, BOARD_Y - 8, w, ROWS * TILE + 16);
  const ix = x + 18, iw = w - 36;
  const unit = activeUnit(game);
  let y = BOARD_Y + 6;
  if (unit && game.mode === "battle") {
    const whose = unit.side === "player" ? "YOUR MOVE" : "ENEMY MOVE";
    text(ctx, whose, ix, y + 14, 13,
      unit.side === "player" ? PALETTE.tealBright : PALETTE.rustBright, "left", "bold");
    text(ctx, unit.moved && unit.acted ? "done"
      : unit.moved ? "moved · may act" : unit.acted ? "acted · may move" : "move + act",
      ix + iw, y + 14, 13, PALETTE.parchmentDim, "right");
    y = drawUnitCard(ctx, game, unit, ix, y + 18, iw);
    // Ability line.
    const ab = unit.ability;
    if (ab.kind !== "none") {
      const ready = unit.cd === 0 && !unit.acted;
      text(ctx, `✦ ${ab.name}${unit.cd > 0 ? ` (ready in ${unit.cd})` : ""}`,
        ix, y + 16, 15, ready ? "#c9a7ff" : "#8d84a8", "left", "bold");
      y = wrap(ctx, ab.text, ix, y + 36, iw, 13, PALETTE.parchmentDim, 17) + 2;
    }
    y = drawForecast(ctx, game, ix, y + 4, iw);
    // Hovered tile / unit intel when no forecast is up.
    if (!game.forecastFor) {
      const hoverUnit = game.hoverUnit;
      if (hoverUnit && hoverUnit.id !== unit.id) {
        y = drawUnitCard(ctx, game, hoverUnit, ix, y + 4, iw);
        y = wrap(ctx, classOf(hoverUnit).blurb, ix, y + 16, iw, 13, PALETTE.parchmentDim, 17);
      } else if (game.hover) {
        const terr = terrainAt(game, game.hover.x, game.hover.y);
        text(ctx, terr.name, ix, y + 20, 15, PALETTE.gold, "left", "bold");
        y = wrap(ctx, terr.note, ix, y + 40, iw, 13.5, PALETTE.parchment, 18);
        y = wrap(ctx, classOf(unit).blurb, ix, y + 8, iw, 13, PALETTE.parchmentDim, 17);
      }
    }
    // Action buttons.
    const by = BOARD_Y + ROWS * TILE - 118;
    const bw = (iw - 10) / 2;
    const playerTurn = unit.side === "player" && !game.queue.length;
    drawButton(ctx, game, "attack", ix, by, bw, 46, "⚔ Attack [1]",
      unit.acted ? "already acted" : `range ${unit.range[0]}-${unit.range[1]}`,
      playerTurn && !unit.acted, game.phase === "attack");
    drawButton(ctx, game, "ability", ix + bw + 10, by, bw, 46,
      `✦ ${ab.kind === "none" ? "Ability" : ab.name} [2]`,
      ab.kind === "none" ? "none" : unit.cd > 0 ? `cooldown ${unit.cd}` : "ready",
      playerTurn && !unit.acted && ab.kind !== "none" && unit.cd === 0,
      game.phase === "ability");
    drawButton(ctx, game, "wait", ix, by + 54, bw, 46, "⏳ Wait [3]", "end this unit",
      playerTurn, false);
    drawButton(ctx, game, "undo", ix + bw + 10, by + 54, bw, 46, "↩ Undo move [U]",
      game.undo ? "take it back" : "nothing to undo",
      playerTurn && !!game.undo && !unit.acted, false);
    if (game.message) {
      text(ctx, game.message, ix + iw / 2, by + 118, 13, "#ffb35c", "center", "bold");
    }
    // Battle log in its reserved band above the buttons.
    const logTop = by - 118;
    text(ctx, "BATTLE LOG", ix, logTop, 11, PALETTE.parchmentDim, "left", "bold");
    let ly = logTop + 18;
    for (const entry of game.log.slice(0, 5)) {
      if (ly > by - 10) break;
      const color = entry.kind === "good" ? "#7ee8a2"
        : entry.kind === "bad" ? "#ff9a7a"
        : entry.kind === "dim" ? "#9a92b5" : PALETTE.parchment;
      ly = wrap(ctx, entry.text, ix, ly, iw, 12.5, color, 16);
    }
  }
}

function drawBottomBar(ctx, game) {
  const y = BOARD_Y + ROWS * TILE + 24;
  const mission = MISSIONS[game.missionIdx];
  text(ctx, `Objective: ${mission.objective}`, BOARD_X, y + 16, 15, PALETTE.gold, "left", "bold");
  text(ctx, "Click blue tile to move · click red enemy to attack · WASD/arrows + Enter · 1 attack · 2 ability · 3 wait · U undo · H help · M mute",
    BOARD_X, y + 42, 13.5, PALETTE.parchmentDim);
}

function drawBanner(ctx, game) {
  if (!game.banner) return;
  const t = game.bannerT;
  const alpha = t < 0.25 ? t / 0.25 : t > 1.7 ? Math.max(0, (2.1 - t) / 0.4) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(20,16,28,0.72)";
  ctx.fillRect(0, 300, 1280, 118);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(0, 300, 1280, 2);
  ctx.fillRect(0, 416, 1280, 2);
  text(ctx, game.banner.title, 640, 356, 44, "#ffd76a", "center", "bold", SERIF);
  if (game.banner.sub) text(ctx, game.banner.sub, 640, 390, 19, PALETTE.parchment, "center");
  ctx.restore();
}

function drawTitle(ctx, game) {
  // Ashen sky, silhouetted bell towers, drifting ash.
  const grad = ctx.createLinearGradient(0, 84, 0, 720);
  grad.addColorStop(0, "#3a3049");
  grad.addColorStop(0.55, "#6b4a3f");
  grad.addColorStop(1, "#2b2118");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 84, 1280, 636);
  ctx.fillStyle = "rgba(255,180,90,0.85)";
  ctx.beginPath(); ctx.arc(1060, 210, 52, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(43,33,40,0.9)";
  for (const [x, h, w] of [[60, 300, 90], [190, 210, 70], [1010, 330, 100], [1160, 240, 80]]) {
    ctx.fillRect(x, 720 - h, w, h);
    ctx.beginPath();
    ctx.moveTo(x - 8, 720 - h); ctx.lineTo(x + w + 8, 720 - h); ctx.lineTo(x + w / 2, 720 - h - 56);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,200,110,0.9)";
    ctx.fillRect(x + w / 2 - 9, 720 - h + 34, 18, 26);
    ctx.fillStyle = "rgba(43,33,40,0.9)";
  }
  ctx.fillStyle = "rgba(240,230,210,0.55)";
  for (let i = 0; i < 70; i++) {
    const ax = (tileHash(i, 3) * 1280 + game.time * (8 + (i % 5) * 3)) % 1280;
    const ay = 100 + ((tileHash(i, 7) * 600 + game.time * 14) % 600);
    ctx.fillRect(ax, ay, 2.4, 2.4);
  }
  text(ctx, "Eight bells have gone silent.", 640, 168, 24, PALETTE.parchment, "center", "", SERIF);
  text(ctx, "The ninth is yours to defend.", 640, 202, 24, PALETTE.parchment, "center", "", SERIF);
  // Mission cards.
  MISSIONS.forEach((mission, i) => {
    const x = 190 + i * 310, y = 248, w = 290, h = 218;
    const unlocked = i < game.campaign.unlocked;
    const cleared = game.campaign.cleared.includes(mission.id);
    panelBox(ctx, x, y, w, h, unlocked ? "rgba(38,33,51,0.94)" : "rgba(38,33,51,0.55)");
    text(ctx, mission.title, x + 20, y + 40, 21, unlocked ? "#ffd76a" : "#8d84a8", "left", "bold", SERIF);
    if (cleared) text(ctx, "✓ CLEARED", x + w - 20, y + 40, 13, "#7ee8a2", "right", "bold");
    let yy = wrap(ctx, mission.brief, x + 20, y + 70, w - 40, 14.5,
      unlocked ? PALETTE.parchment : "#8d84a8", 20);
    text(ctx, `⚔ ${mission.enemies.length} enemies · 12×9 map`, x + 20, yy + 10, 13.5, PALETTE.parchmentDim);
    drawButton(ctx, game, "mission" + i, x + 20, y + h - 62, w - 40, 44,
      unlocked ? (cleared ? "▶ Play again" : "▶ Begin mission") : "🔒 Locked",
      null, unlocked, false);
  });
  // Roster strip.
  text(ctx, "YOUR WARDENS", 640, 512, 13, PALETTE.parchmentDim, "center", "bold");
  const roster = [
    ["Mira", "bellwarden"], ["Tovin", "ropespear"], ["Sella", "chimearcher"],
    ["Odde", "censer"], ["Brand", "bellringer"],
  ];
  roster.forEach(([name, cls], i) => {
    const x = 250 + i * 160;
    const growth = game.campaign.growth[["mira", "tovin", "sella", "odde", "brand"][i]];
    const ghost = { name, cls, side: "player", bob: i, alive: true };
    drawUnitFigure(ctx, ghost, x, 562, 1.05);
    text(ctx, name, x, 606, 15, "#fff4dd", "center", "bold");
    text(ctx, `${CLASSES[cls].name} · Lv ${growth.level}`, x, 626, 12, PALETTE.parchmentDim, "center");
  });
  drawButton(ctx, game, "help", 520, 648, 240, 44, "How to play [H]", null, true, false);
  text(ctx, game.muted ? "Sound off [M]" : "Sound on [M]", 1232, 676, 13, PALETTE.parchmentDim, "right");
}

function drawEnd(ctx, game) {
  drawBoard(ctx, game);
  ctx.fillStyle = "rgba(16,12,24,0.62)";
  ctx.fillRect(0, 84, 1280, 636);
  const victory = game.mode === "victory";
  const x = 340, y = 190, w = 600, h = 360;
  panelBox(ctx, x, y, w, h, "rgba(38,33,51,0.97)");
  text(ctx, victory ? "🔔 THE BELL RINGS CLEAR" : "🌫 THE VALE FALLS SILENT",
    640, y + 64, 34, victory ? "#ffd76a" : "#ff9a7a", "center", "bold", SERIF);
  const r = game.result || { rounds: game.round, dealt: 0, taken: 0, kills: 0, survivors: [] };
  const lines = [
    `Mission: ${MISSIONS[game.missionIdx].title}`,
    `Rounds fought: ${r.rounds}    Enemies felled: ${r.kills}`,
    `Damage dealt: ${r.dealt}    Damage taken: ${r.taken}`,
    victory
      ? `Wardens standing: ${r.survivors.join(", ") || "none"}`
      : "The husks ring the ninth bell down. Try again, warden.",
  ];
  lines.forEach((line, i) =>
    text(ctx, line, 640, y + 116 + i * 34, 18, PALETTE.parchment, "center"));
  if (victory && game.missionIdx < MISSIONS.length - 1) {
    drawButton(ctx, game, "next", x + 60, y + h - 76, 220, 50, "▶ Next mission", null, true, true);
  } else if (!victory) {
    drawButton(ctx, game, "retry", x + 60, y + h - 76, 220, 50, "↻ Retry mission", null, true, true);
  } else {
    text(ctx, "Every bell in the Vale rings again. The campaign is yours.",
      640, y + h - 96, 16, "#7ee8a2", "center", "bold");
  }
  drawButton(ctx, game, "title", x + w - 280, y + h - 76, 220, 50, "Mission select", null, true, false);
}

function drawHelp(ctx, game) {
  ctx.fillStyle = "rgba(14,11,22,0.78)";
  ctx.fillRect(0, 0, 1280, 720);
  const x = 240, y = 70, w = 800, h = 580;
  panelBox(ctx, x, y, w, h, "rgba(38,33,51,0.98)");
  text(ctx, "HOW TO PLAY — NINTH BELL", 640, y + 48, 27, "#ffd76a", "center", "bold", SERIF);
  let yy = y + 86;
  for (const [head, body] of HELP_LINES) {
    text(ctx, head, x + 36, yy, 16, PALETTE.tealBright, "left", "bold");
    yy = wrap(ctx, body, x + 170, yy, w - 206, 15, PALETTE.parchment, 20) + 12;
  }
  drawButton(ctx, game, "closeHelp", 520, y + h - 66, 240, 46, "Close [H / Esc]", null, true, true);
}

export function render(ctx, game) {
  buttons.length = 0;
  ctx.save();
  if (game.shake > 0) {
    ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
  }
  ctx.fillStyle = "#241f31";
  ctx.fillRect(-12, -12, 1304, 744);
  drawTopBar(ctx, game);
  if (game.mode === "title") {
    drawTitle(ctx, game);
  } else if (game.mode === "victory" || game.mode === "defeat") {
    drawEnd(ctx, game);
  } else {
    drawBoard(ctx, game);
    drawPanel(ctx, game);
    drawBottomBar(ctx, game);
  }
  drawBanner(ctx, game);
  ctx.restore();
  if (game.help) drawHelp(ctx, game);
}

export { crossTiles, lineTiles };
