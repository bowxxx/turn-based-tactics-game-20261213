// Battle state and turn flow: missions, initiative order, the animation
// queue every action runs through, and win/lose detection. Rendering reads
// this state; input and the enemy AI both drive it through the same
// execute* functions, so a warden and a husk obey identical rules.

import { CLASSES, ENEMIES, MISSIONS, ROSTER, BOARD_X, BOARD_Y, TILE } from "./config.js";
import { seedRandom } from "./random.js";
import { reachableTiles, pathTo, terrainAt, crossTiles, lineTiles, unitAt } from "./pathfind.js";
import { resolveStrike, describeStrike, healUnit } from "./combat.js";
import * as sfx from "./audio.js";

export const tileCenter = (x, y) => ({
  px: BOARD_X + x * TILE + TILE / 2,
  py: BOARD_Y + y * TILE + TILE / 2,
});

let uid = 0;
function makeUnit(name, cls, side, x, y, growth) {
  const base = side === "player" ? CLASSES[cls] : ENEMIES[cls];
  const c = tileCenter(x, y);
  const u = {
    id: "u" + (++uid), name, cls, side, x, y,
    px: c.px, py: c.py, hp: base.hp, maxHp: base.hp,
    atk: base.atk, def: base.def, move: base.move, range: base.range,
    spd: base.spd, ability: base.ability, flies: !!base.flies,
    boss: !!base.boss, cd: 0, guarded: false, stunned: false,
    alive: true, moved: false, acted: false, kills: 0,
    xp: 0, level: 1, flash: 0, deathT: 0, lunge: 0, lungeDir: { x: 1, y: 0 },
    bob: (uid * 1.37) % 6.28,
  };
  if (growth) {
    u.level = growth.level; u.xp = growth.xp;
    u.maxHp += (growth.level - 1) * 4;
    u.hp = u.maxHp;
    u.atk += growth.level - 1;
    u.def += Math.floor((growth.level - 1) / 2);
  }
  return u;
}

export function newGame() {
  return {
    mode: "title", missionIdx: 0, map: MISSIONS[0].map, units: [],
    round: 1, order: [], turnIdx: 0, phase: "select",
    cursor: { x: 1, y: 4 }, hover: null, reach: null,
    log: [], queue: [], floaters: [], particles: [], projectiles: [],
    banner: null, bannerT: 0, shake: 0, time: 0, help: false,
    muted: false, stats: { dealt: 0, taken: 0, kills: 0 },
    campaign: loadCampaign(), result: null, undo: null,
    forecastFor: null, message: "",
  };
}

function loadCampaign() {
  const fresh = { unlocked: 1, cleared: [], growth: {} };
  for (const r of ROSTER) fresh.growth[r.id] = { level: 1, xp: 0 };
  try {
    const raw = localStorage.getItem("ninth-bell-campaign");
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved && saved.growth) return { ...fresh, ...saved };
    }
  } catch { /* file:// or private mode: play in-memory */ }
  return fresh;
}

export function saveCampaign(game) {
  try { localStorage.setItem("ninth-bell-campaign", JSON.stringify(game.campaign)); }
  catch { /* in-memory only */ }
}

export function startMission(game, idx, seed = 1) {
  seedRandom(seed * 7919 + idx * 104729);
  const mission = MISSIONS[idx];
  game.missionIdx = idx;
  game.map = mission.map;
  game.units = [];
  ROSTER.forEach((r, i) => {
    const [x, y] = mission.players[i];
    const u = makeUnit(r.name, r.cls, "player", x, y, game.campaign.growth[r.id]);
    u.rosterId = r.id;
    game.units.push(u);
  });
  for (const [cls, x, y] of mission.enemies) {
    game.units.push(makeUnit(ENEMIES[cls].name, cls, "enemy", x, y));
  }
  game.mode = "battle";
  game.round = 1;
  game.log = [];
  game.queue = [];
  game.floaters = [];
  game.particles = [];
  game.projectiles = [];
  game.stats = { dealt: 0, taken: 0, kills: 0 };
  game.result = null;
  game.undo = null;
  logLine(game, `${mission.title} — ${mission.objective}.`);
  buildOrder(game);
  beginTurn(game);
  showBanner(game, mission.title.toUpperCase(), mission.objective);
}

export function activeUnit(game) {
  const id = game.order[game.turnIdx];
  return game.units.find((u) => u.id === id) || null;
}

// Initiative: fastest first, wardens win ties. The order bar shows this.
export function buildOrder(game) {
  game.order = game.units.filter((u) => u.alive)
    .sort((a, b) => b.spd - a.spd || (a.side === b.side ? 0 : a.side === "player" ? -1 : 1))
    .map((u) => u.id);
  game.turnIdx = 0;
}

export function logLine(game, text, kind = "") {
  game.log.unshift({ text, kind });
  if (game.log.length > 40) game.log.length = 40;
}

export function showBanner(game, title, sub = "") {
  game.banner = { title, sub };
  game.bannerT = 0;
}

export function addFloater(game, x, y, text, color) {
  const c = tileCenter(x, y);
  game.floaters.push({ px: c.px, py: c.py - 34, text, color, t: 0 });
}

export function burst(game, x, y, color, n = 14, speed = 90) {
  const c = tileCenter(x, y);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (i % 3) * 0.4;
    game.particles.push({
      px: c.px, py: c.py, vx: Math.cos(a) * speed * (0.5 + (i % 5) / 6),
      vy: Math.sin(a) * speed * 0.6 - 30, t: 0, life: 0.55 + (i % 4) * 0.12,
      color, size: 2 + (i % 3),
    });
  }
}

// --- animation queue -------------------------------------------------------
// Each step: {dur, start(), update(t01), end()}. Input locks while the
// queue runs, so a turn always resolves cleanly before the next begins.
export function pushStep(game, dur, start, update, end) {
  game.queue.push({ dur, t: 0, start, update, end, started: false });
}
export function busy(game) { return game.queue.length > 0; }

export function updateGame(game, dt) {
  game.time += dt;
  if (game.banner) {
    game.bannerT += dt;
    if (game.bannerT > 2.1) game.banner = null;
  }
  game.shake = Math.max(0, game.shake - dt * 26);
  for (const f of game.floaters) { f.t += dt; f.py -= dt * 34; }
  game.floaters = game.floaters.filter((f) => f.t < 1.25);
  for (const p of game.particles) {
    p.t += dt; p.px += p.vx * dt; p.py += p.vy * dt; p.vy += 260 * dt;
  }
  game.particles = game.particles.filter((p) => p.t < p.life);
  for (const u of game.units) {
    u.flash = Math.max(0, u.flash - dt * 3.2);
    u.lunge = Math.max(0, u.lunge - dt * 4.5);
    if (!u.alive) u.deathT = Math.min(1, u.deathT + dt * 1.6);
  }
  const step = game.queue[0];
  if (step) {
    if (!step.started) { step.started = true; step.start?.(); }
    step.t += dt;
    step.update?.(Math.min(1, step.t / step.dur));
    if (step.t >= step.dur) {
      game.queue.shift();
      step.end?.();
    }
  }
}

// --- turn flow -------------------------------------------------------------
function beginTurn(game) {
  const unit = activeUnit(game);
  if (!unit) return;
  unit.moved = false;
  unit.acted = false;
  unit.guarded = false; // Shieldwall lasts until the guarded unit's turn
  if (unit.cd > 0) unit.cd--;
  game.undo = null;
  game.phase = "select";
  game.cursor = { x: unit.x, y: unit.y };
  refreshReach(game);
  const terr = terrainAt(game, unit.x, unit.y);
  if (terr.shrine && unit.alive && unit.hp < unit.maxHp) {
    const healed = healUnit(unit, 5);
    if (healed > 0) {
      addFloater(game, unit.x, unit.y, `+${healed}`, "#7ee8a2");
      logLine(game, `${unit.name} mends ${healed} HP at the shrine.`, "good");
      sfx.heal(game);
    }
  }
  if (unit.stunned) {
    unit.stunned = false;
    logLine(game, `${unit.name} is stunned and loses the turn.`, "bad");
    addFloater(game, unit.x, unit.y, "STUNNED", "#c9a7ff");
    pushStep(game, 0.7, null, null, () => endUnitTurn(game));
    return;
  }
  if (unit.side === "enemy") {
    game.phase = "enemy";
    pushStep(game, 0.45, null, null, () => game.onEnemyTurn?.(unit));
  }
}

export function refreshReach(game) {
  const unit = activeUnit(game);
  game.reach = unit && !unit.moved ? reachableTiles(game, unit) : null;
}

export function endUnitTurn(game) {
  if (checkBattleEnd(game)) return;
  // Advance to the next living unit; a fresh round rebuilds initiative.
  for (let guard = 0; guard < 64; guard++) {
    game.turnIdx++;
    if (game.turnIdx >= game.order.length) {
      game.round++;
      buildOrder(game);
      showBanner(game, `ROUND ${game.round}`,
        game.units.some((u) => u.side === "enemy" && u.alive)
          ? `${game.units.filter((u) => u.side === "enemy" && u.alive).length} enemies remain`
          : "");
      logLine(game, `— Round ${game.round} —`);
    }
    const next = activeUnit(game);
    if (next && next.alive) { beginTurn(game); return; }
  }
}

export function checkBattleEnd(game) {
  if (game.mode !== "battle") return true;
  const players = game.units.filter((u) => u.side === "player" && u.alive);
  const enemies = game.units.filter((u) => u.side === "enemy" && u.alive);
  if (enemies.length === 0) {
    game.mode = "victory";
    game.result = { rounds: game.round, ...game.stats,
      survivors: players.map((u) => u.name) };
    const mission = MISSIONS[game.missionIdx];
    if (!game.campaign.cleared.includes(mission.id)) {
      game.campaign.cleared.push(mission.id);
    }
    game.campaign.unlocked = Math.max(game.campaign.unlocked,
      Math.min(MISSIONS.length, game.missionIdx + 2));
    for (const u of game.units.filter((v) => v.side === "player")) {
      gainXp(game, u, u.alive ? 30 : 10);
      const g = game.campaign.growth[u.rosterId];
      g.level = u.level; g.xp = u.xp;
    }
    saveCampaign(game);
    sfx.victory(game);
    logLine(game, "The bell rings clear. Victory!", "good");
    return true;
  }
  if (players.length === 0) {
    game.mode = "defeat";
    game.result = { rounds: game.round, ...game.stats, survivors: [] };
    sfx.defeat(game);
    logLine(game, "The last warden falls. The Vale goes silent.", "bad");
    return true;
  }
  return false;
}

export function gainXp(game, unit, amount) {
  if (unit.side !== "player") return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100;
    unit.level++;
    unit.maxHp += 4;
    unit.hp = Math.min(unit.maxHp, unit.hp + 4);
    unit.atk += 1;
    if (unit.level % 2 === 1) unit.def += 1;
    addFloater(game, unit.x, unit.y, `LEVEL ${unit.level}!`, "#ffd76a");
    logLine(game, `${unit.name} reaches level ${unit.level} (+4 HP, +1 ATK).`, "good");
  }
}

// --- actions (shared by player input and enemy AI) -------------------------
export function executeMove(game, unit, tx, ty, done) {
  const reach = reachableTiles(game, unit);
  const path = pathTo(reach, unit, tx, ty);
  if (!path || path.length === 0) { done?.(false); return; }
  game.undo = { unitId: unit.id, x: unit.x, y: unit.y };
  const from = { x: unit.x, y: unit.y };
  unit.x = tx; unit.y = ty;
  unit.moved = true;
  const points = [from, ...path].map((p) => tileCenter(p.x, p.y));
  const per = unit.flies ? 0.11 : 0.15;
  pushStep(game, per * path.length,
    () => sfx.step(game),
    (t) => {
      const seg = Math.min(path.length - 1, Math.floor(t * path.length));
      const local = t * path.length - seg;
      const a = points[seg], b = points[seg + 1];
      unit.px = a.px + (b.px - a.px) * local;
      unit.py = a.py + (b.py - a.py) * local - Math.sin(local * Math.PI) * 5;
    },
    () => {
      const c = tileCenter(tx, ty);
      unit.px = c.px; unit.py = c.py;
      refreshReach(game);
      done?.(true);
    });
}

export function undoMove(game) {
  const unit = activeUnit(game);
  if (!unit || !game.undo || game.undo.unitId !== unit.id || unit.acted) return false;
  unit.x = game.undo.x; unit.y = game.undo.y;
  const c = tileCenter(unit.x, unit.y);
  unit.px = c.px; unit.py = c.py;
  unit.moved = false;
  game.undo = null;
  game.phase = "select";
  refreshReach(game);
  sfx.select(game);
  return true;
}

function strikeAnimation(game, ev, done) {
  const { attacker, target } = ev;
  const ranged = Math.abs(attacker.x - target.x) + Math.abs(attacker.y - target.y) > 1;
  attacker.lungeDir = {
    x: Math.sign(target.x - attacker.x), y: Math.sign(target.y - attacker.y),
  };
  pushStep(game, ranged ? 0.5 : 0.42,
    () => {
      attacker.lunge = 1;
      if (ranged) {
        sfx.shoot(game, attacker.cls);
        const a = tileCenter(attacker.x, attacker.y);
        const b = tileCenter(target.x, target.y);
        game.projectiles.push({ x0: a.px, y0: a.py - 16, x1: b.px, y1: b.py - 14,
          t: 0, cls: attacker.cls, side: attacker.side });
      } else sfx.swing(game);
    },
    (t) => {
      for (const p of game.projectiles) p.t = t;
    },
    () => {
      game.projectiles = [];
      if (ev.hit) {
        target.flash = 1;
        game.shake = ev.crit ? 7 : 3.5;
        sfx.hit(game, ev.crit);
        burst(game, target.x, target.y,
          target.side === "enemy" ? "#ffb35c" : "#ff7a6a", ev.crit ? 22 : 13);
        addFloater(game, target.x, target.y,
          ev.crit ? `${ev.damage}!` : `${ev.damage}`,
          ev.crit ? "#ffd76a" : "#ffffff");
        if (attacker.side === "player") game.stats.dealt += ev.damage;
        else game.stats.taken += ev.damage;
        if (ev.killed) {
          if (target.side === "enemy") game.stats.kills++;
          burst(game, target.x, target.y, "#e8dcc0", 26, 130);
          sfx.fall(game);
          if (attacker.side === "player") gainXp(game, attacker, 40);
        }
      } else {
        sfx.miss(game);
        addFloater(game, target.x, target.y, "MISS", "#b9c4d6");
      }
      logLine(game, describeStrike(ev), ev.hit ? "" : "dim");
      done?.();
    });
}

export function executeAttack(game, attacker, target, done) {
  attacker.acted = true;
  game.undo = null;
  const ev = resolveStrike(game, attacker, target);
  strikeAnimation(game, ev, () => {
    // Counterattack if the defender lived and can reach back.
    const d = Math.abs(attacker.x - target.x) + Math.abs(attacker.y - target.y);
    if (target.alive && attacker.alive &&
        d >= target.range[0] && d <= target.range[1]) {
      const back = resolveStrike(game, target, attacker,
        { scale: 0.6, noCounter: true, noFlank: true });
      pushStep(game, 0.22, null, null, () =>
        strikeAnimation(game, back, () => afterAction(game, attacker, done)));
    } else {
      afterAction(game, attacker, done);
    }
  });
}

function afterAction(game, unit, done) {
  if (checkBattleEnd(game)) { done?.(); return; }
  if (done) { done(); return; }
  // Player: if the warden can still move, hand control back; else next.
  if (unit.side === "player" && !unit.moved && unit.alive) {
    game.phase = "select";
    refreshReach(game);
  } else if (unit.side === "player") {
    pushStep(game, 0.3, null, null, () => endUnitTurn(game));
  }
}

// Abilities. target is {x,y} for aimed kinds, a unit for heal, null for self.
export function executeAbility(game, unit, target, done) {
  const ab = unit.ability;
  unit.acted = true;
  unit.cd = ab.cd;
  game.undo = null;
  const finish = () => afterAction(game, unit, done);

  if (ab.kind === "self") { // Shieldwall
    pushStep(game, 0.55, () => sfx.bell(game, 1), null, () => {
      unit.guarded = true;
      let covered = 0;
      for (const ally of game.units) {
        if (ally.alive && ally.side === unit.side &&
            Math.abs(ally.x - unit.x) + Math.abs(ally.y - unit.y) <= 1) {
          ally.guarded = true;
          covered++;
          burst(game, ally.x, ally.y, "#4fd1c0", 8, 55);
          addFloater(game, ally.x, ally.y, "GUARDED", "#4fd1c0");
        }
      }
      logLine(game, `${unit.name} raises Shieldwall over ${covered} warden${covered === 1 ? "" : "s"} (+3 DEF).`, "good");
      finish();
    });
    return;
  }
  if (ab.kind === "heal") {
    pushStep(game, 0.55, () => sfx.heal(game), null, () => {
      const healed = healUnit(target, ab.amount);
      burst(game, target.x, target.y, "#7ee8a2", 16, 60);
      addFloater(game, target.x, target.y, `+${healed}`, "#7ee8a2");
      logLine(game, `${unit.name} mends ${target.name} for ${healed} HP.`, "good");
      gainXp(game, unit, 15);
      finish();
    });
    return;
  }
  // Aimed area / line abilities.
  let tiles = [];
  if (ab.kind === "aoe") tiles = crossTiles(target.x, target.y, ab.radius || 1);
  else if (ab.kind === "aoeSelf") tiles = crossTiles(unit.x, unit.y, ab.radius || 1);
  else if (ab.kind === "line") tiles = lineTiles(unit.x, unit.y, target.x, target.y, ab.range[1]);
  const scale = ab.id === "volley" ? 0.7 : ab.id === "lunge" ? 0.8
    : ab.id === "slam" ? 0.7 : 0.6;
  const victims = tiles
    .map((t) => unitAt(game, t.x, t.y))
    .filter((u) => u && u.side !== unit.side);
  game.abilityTiles = tiles;
  pushStep(game, 0.65,
    () => {
      if (ab.id === "toll" || ab.id === "finaltoll") { sfx.bell(game, 3); game.shake = 6; }
      else if (ab.id === "volley") sfx.volley(game);
      else if (ab.id === "slam") { sfx.slam(game); game.shake = 8; }
      else sfx.shoot(game, unit.cls);
      unit.lunge = 1;
      unit.lungeDir = { x: Math.sign((target?.x ?? unit.x) - unit.x),
                        y: Math.sign((target?.y ?? unit.y) - unit.y) };
    },
    null,
    () => {
      game.abilityTiles = null;
      if (victims.length === 0) {
        logLine(game, `${unit.name}'s ${ab.name} finds only ash.`, "dim");
      }
      for (const victim of victims) {
        const ev = resolveStrike(game, unit, victim,
          { scale, noCounter: true, noFlank: true });
        if (ev.hit) {
          victim.flash = 1;
          burst(game, victim.x, victim.y, "#c9a7ff", 14);
          addFloater(game, victim.x, victim.y, `${ev.damage}`, "#e6d4ff");
          if (unit.side === "player") game.stats.dealt += ev.damage;
          else game.stats.taken += ev.damage;
          if (ev.killed) {
            if (victim.side === "enemy") game.stats.kills++;
            if (unit.side === "player") gainXp(game, unit, 40);
          } else if (ab.stun) {
            victim.stunned = true;
            addFloater(game, victim.x, victim.y, "STUNNED", "#c9a7ff");
          }
        } else {
          addFloater(game, victim.x, victim.y, "MISS", "#b9c4d6");
        }
        logLine(game, `${ab.name}: ${describeStrike(ev)}`, ev.hit ? "" : "dim");
      }
      finish();
    });
}

export function executeWait(game, unit) {
  logLine(game, `${unit.name} waits, watching the ash.`, "dim");
  pushStep(game, 0.25, null, null, () => endUnitTurn(game));
}
