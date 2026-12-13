// Grid movement: Dijkstra over terrain costs, path reconstruction, ranges,
// line of sight for ranged shots, and area shapes for abilities.

import { COLS, ROWS, TERRAIN } from "./config.js";

export const key = (x, y) => x + "," + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function terrainAt(game, x, y) {
  return TERRAIN[game.map[y][x]] || TERRAIN["."];
}

export function unitAt(game, x, y) {
  return game.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

// Every tile the unit can reach this turn, with the cheapest cost and the
// parent tile, so the UI can draw the exact route before committing.
// Allies may be passed through; enemies block. Fliers ignore terrain cost
// and may cross water and walls, but may not stop on them.
export function reachableTiles(game, unit) {
  const dist = new Map();
  const parent = new Map();
  const start = key(unit.x, unit.y);
  dist.set(start, 0);
  const queue = [[0, unit.x, unit.y]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [cost, x, y] = queue.shift();
    if (cost > dist.get(key(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const terr = terrainAt(game, nx, ny);
      const occupant = unitAt(game, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // enemies block
      let step = terr.cost;
      if (unit.flies) step = 1;
      else if (!terr.pass) continue;
      const next = cost + step;
      if (next > unit.move) continue;
      const k = key(nx, ny);
      if (dist.has(k) && dist.get(k) <= next) continue;
      dist.set(k, next);
      parent.set(k, key(x, y));
      queue.push([next, nx, ny]);
    }
  }
  // A unit may not stop on an occupied tile, nor (for fliers) on water/wall.
  for (const k of [...dist.keys()]) {
    if (k === start) continue;
    const [x, y] = k.split(",").map(Number);
    if (unitAt(game, x, y)) dist.delete(k);
    else if (!terrainAt(game, x, y).pass) dist.delete(k);
  }
  return { dist, parent };
}

export function pathTo(reach, unit, tx, ty) {
  const path = [];
  let k = key(tx, ty);
  const start = key(unit.x, unit.y);
  if (!reach.dist.has(k)) return null;
  while (k !== start) {
    const [x, y] = k.split(",").map(Number);
    path.unshift({ x, y });
    k = reach.parent.get(k);
    if (!k) return null;
  }
  return path;
}

// Tiles an attack or ability can reach from a position, by Manhattan range.
export function rangeTiles(x, y, min, max) {
  const tiles = [];
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const d = manhattan(x, y, tx, ty);
      if (d >= min && d <= max) tiles.push({ x: tx, y: ty });
    }
  }
  return tiles;
}

// Ranged shots are blocked by bell-tower walls on the straight grid line
// between shooter and target (Bresenham). Melee never needs this.
export function hasLineOfSight(game, ax, ay, bx, by) {
  let x = ax, y = ay;
  const dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 64; guard++) {
    if (x === bx && y === by) return true;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if ((x !== bx || y !== by) && terrainAt(game, x, y).wall) return false;
  }
  return true;
}

export function canHitFrom(game, unit, fromX, fromY, target, range = unit.range) {
  const d = manhattan(fromX, fromY, target.x, target.y);
  if (d < range[0] || d > range[1]) return false;
  if (range[1] > 1 && !hasLineOfSight(game, fromX, fromY, target.x, target.y)) return false;
  return true;
}

// The cross of tiles an area ability strikes, clipped to the board.
export function crossTiles(x, y, radius = 1) {
  const tiles = [{ x, y }];
  for (let r = 1; r <= radius; r++) {
    tiles.push({ x: x + r, y }, { x: x - r, y }, { x, y: y + r }, { x, y: y - r });
  }
  return tiles.filter((t) => inBounds(t.x, t.y));
}

// Tiles a piercing line ability strikes from (x,y) toward (tx,ty).
export function lineTiles(x, y, tx, ty, length) {
  const dx = Math.sign(tx - x), dy = Math.sign(ty - y);
  if (dx === 0 && dy === 0) return [];
  if (dx !== 0 && dy !== 0) return []; // straight lines only
  const tiles = [];
  for (let i = 1; i <= length; i++) {
    const nx = x + dx * i, ny = y + dy * i;
    if (!inBounds(nx, ny)) break;
    tiles.push({ x: nx, y: ny });
  }
  return tiles;
}
