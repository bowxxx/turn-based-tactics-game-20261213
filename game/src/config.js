// NINTH BELL — static data: classes, terrain, missions, palette.
// The Ashen Vale keeps nine bells; eight have gone silent. You command the
// last wardens of the Ninth Bell against the husks that rang the others down.

export const COLS = 12;
export const ROWS = 9;
export const TILE = 60;
export const BOARD_X = 24;
export const BOARD_Y = 96;
export const PANEL_X = 768;

export const PALETTE = {
  ink: "#1d1a26",
  parchment: "#e8dcc0",
  parchmentDim: "#c9b992",
  gold: "#e0a83c",
  teal: "#2e8f86",
  tealBright: "#4fd1c0",
  rust: "#c14b32",
  rustBright: "#ff7a52",
  violet: "#8b6fd8",
  panel: "#262133",
  panelEdge: "#4a3f63",
  moveFill: "rgba(64,156,255,0.34)",
  moveEdge: "rgba(140,205,255,0.95)",
  attackFill: "rgba(255,84,60,0.34)",
  attackEdge: "rgba(255,150,120,0.95)",
  abilityFill: "rgba(168,120,255,0.36)",
  abilityEdge: "rgba(205,180,255,0.95)",
};

export const TERRAIN = {
  ".": { name: "Ashen plain", cost: 1, cover: 0, def: 0, pass: true,
         note: "Open ground. No cover." },
  F: { name: "Glasswood", cost: 2, cover: 20, def: 1, pass: true,
         note: "Cover: attackers suffer -20% hit, +1 DEF. Costs 2 to enter." },
  H: { name: "Bell-hill", cost: 2, cover: 0, def: 0, pass: true, high: true,
         note: "High ground: +15% hit and +2 damage when attacking from here. Costs 2." },
  R: { name: "Fallen ruins", cost: 2, cover: 20, def: 1, pass: true,
         note: "Cover: attackers suffer -20% hit, +1 DEF. Costs 2 to enter." },
  W: { name: "Blackwater", cost: 99, cover: 0, def: 0, pass: false,
         note: "Deep blackwater. No unit may enter; moths fly over it." },
  B: { name: "Ford stones", cost: 1, cover: 0, def: 0, pass: true,
         note: "Stepping stones across the blackwater." },
  S: { name: "Wayside shrine", cost: 1, cover: 10, def: 1, pass: true, shrine: true,
         note: "A warden who starts a turn here mends 5 HP. Light cover." },
  "#": { name: "Bell-tower wall", cost: 99, cover: 0, def: 0, pass: false, wall: true,
         note: "Solid stone. Blocks movement and ranged shots." },
};

// Player classes. range is [min, max] in Manhattan tiles.
export const CLASSES = {
  bellwarden: {
    name: "Bellwarden", hp: 32, atk: 9, def: 4, move: 4, range: [1, 1], spd: 5,
    weapon: "Tower shield & mace",
    ability: { id: "shieldwall", name: "Shieldwall", cd: 3, kind: "self",
      text: "Guard: you and adjacent allies gain +3 DEF until your next turn." },
    blurb: "The wall the Vale stands behind. Slow, near-unbreakable, and the reason the archers are still alive.",
  },
  chimearcher: {
    name: "Chime Archer", hp: 21, atk: 8, def: 1, move: 5, range: [2, 3], spd: 8,
    weapon: "Chime-string bow",
    ability: { id: "volley", name: "Chime Volley", cd: 3, kind: "aoe", range: [2, 4], radius: 1,
      text: "Rain chime-arrows on a cross of tiles at range 2-4. 70% damage, no counter." },
    blurb: "Every arrow is tuned to a different note. The husks hear the chord a heartbeat before it lands.",
  },
  censer: {
    name: "Censer", hp: 23, atk: 6, def: 2, move: 4, range: [1, 2], spd: 6,
    weapon: "Swinging censer",
    ability: { id: "mend", name: "Mend", cd: 2, kind: "heal", range: [1, 3], amount: 13,
      text: "Restore 13 HP to an ally at range 1-3. The smoke smells of rain on hot stone." },
    blurb: "Keeps the wardens breathing and the ash out of their lungs. Fragile; keep her behind the shield.",
  },
  ropespear: {
    name: "Ropespear", hp: 27, atk: 8, def: 2, move: 6, range: [1, 2], spd: 9,
    weapon: "Rope-spear",
    ability: { id: "lunge", name: "Piercing Lunge", cd: 3, kind: "line", range: [1, 3],
      text: "Hurl the spear through every enemy in a straight line up to 3 tiles. 80% damage." },
    blurb: "Fastest feet in the Vale. The spear comes back on its rope; the husks it passed through do not get up.",
  },
  bellringer: {
    name: "Bellringer", hp: 19, atk: 10, def: 0, move: 4, range: [2, 3], spd: 7,
    weapon: "Hand-bell of the Ninth",
    ability: { id: "toll", name: "Deafening Toll", cd: 4, kind: "aoe", range: [2, 3], radius: 1, stun: true,
      text: "Toll at range 2-3: 60% damage in a cross, and survivors are Stunned (skip next turn)." },
    blurb: "One true note, rung exactly once per fight. Anything still standing afterwards wishes it were not.",
  },
};

export const ENEMIES = {
  husk: {
    name: "Ash Husk", hp: 20, atk: 8, def: 1, move: 4, range: [1, 1], spd: 6,
    weapon: "Rust hook",
    ability: { id: "none", name: "—", cd: 99, kind: "none", text: "" },
    blurb: "A warden of a silenced bell, still walking its old patrol.",
  },
  moth: {
    name: "Grave Moth", hp: 15, atk: 7, def: 0, move: 6, range: [1, 1], spd: 10, flies: true,
    weapon: "Dust fangs",
    ability: { id: "none", name: "—", cd: 99, kind: "none", text: "" },
    blurb: "Wings full of bell-dust. Flies over water and walls; folds like paper when hit.",
  },
  brute: {
    name: "Clapper Brute", hp: 40, atk: 11, def: 3, move: 3, range: [1, 1], spd: 3,
    weapon: "Torn-out clapper",
    ability: { id: "slam", name: "Clapper Slam", cd: 3, kind: "aoeSelf", radius: 1,
      text: "Slam the ground: 70% damage to every adjacent warden." },
    blurb: "It carries the clapper of the Third Bell as a club. Do not stand in a bunch near it.",
  },
  cantor: {
    name: "Hollow Cantor", hp: 19, atk: 9, def: 1, move: 4, range: [2, 3], spd: 7,
    weapon: "Dirge, sung backwards",
    ability: { id: "dirge", name: "Dirge", cd: 3, kind: "aoe", range: [2, 3], radius: 1,
      text: "A backwards hymn: 60% damage in a cross at range 2-3." },
    blurb: "It sings the wardens' own songs in reverse, and the ash sings along.",
  },
  ninth: {
    name: "The Ninth Cantor", hp: 52, atk: 11, def: 3, move: 4, range: [1, 3], spd: 6, boss: true,
    weapon: "The stolen Ninth Bell",
    ability: { id: "finaltoll", name: "Final Toll", cd: 3, kind: "aoe", range: [1, 4], radius: 1, stun: true,
      text: "Rings the stolen bell: 70% damage in a cross at range 1-4, Stunning survivors." },
    blurb: "It wears the Ninth Bell as a helm and means to ring the Vale empty. End the song.",
  },
};

export const ROSTER = [
  { id: "mira", name: "Mira", cls: "bellwarden" },
  { id: "tovin", name: "Tovin", cls: "ropespear" },
  { id: "sella", name: "Sella", cls: "chimearcher" },
  { id: "odde", name: "Odde", cls: "censer" },
  { id: "brand", name: "Brand", cls: "bellringer" },
];

// Maps are 12x9. Legend in TERRAIN. Player starts west, enemies east.
export const MISSIONS = [
  {
    id: "ford", title: "I. The Ashen Ford",
    brief: "Husks hold the ford stones. Cross the blackwater and rout them before the mist closes.",
    objective: "Rout the enemy force",
    map: [
      "..FF....FF..",
      ".F...WW...F.",
      "....WW..R...",
      ".H..WW....H.",
      "....BB..FF..",
      ".R..WW......",
      "....WW..F...",
      "..F.WW....R.",
      "....WW..FF..",
    ],
    players: [[1, 2], [1, 4], [0, 5], [1, 6], [0, 3]],
    enemies: [
      ["husk", 8, 3], ["husk", 9, 5], ["moth", 7, 1],
      ["cantor", 10, 4], ["husk", 8, 6], ["moth", 9, 7],
    ],
  },
  {
    id: "shrine", title: "II. The Glasswood Shrine",
    brief: "The wayside shrine still mends whoever holds it. The brute wants it silenced; do not let it.",
    objective: "Rout the enemy force — hold the shrine",
    map: [
      ".FF....FF...",
      "..F..RR..F..",
      "....F....H..",
      ".H...SS...F.",
      "....FSS..R..",
      "..R......F..",
      ".F...HH.....",
      "....F....FF.",
      "..FF....R...",
    ],
    players: [[1, 3], [1, 5], [0, 4], [1, 6], [0, 2]],
    enemies: [
      ["husk", 8, 2], ["husk", 9, 6], ["brute", 9, 4], ["moth", 7, 0],
      ["cantor", 10, 3], ["moth", 8, 8], ["husk", 10, 5], ["cantor", 11, 6],
    ],
  },
  {
    id: "ninth", title: "III. The Ninth Bell",
    brief: "The Cantor wears the stolen bell in its own tower yard. Ring it back — or fall silent trying.",
    objective: "Defeat the Ninth Cantor and its choir",
    map: [
      "..FF.##.FF..",
      ".F...##...F.",
      "....H....H..",
      ".R....SS..R.",
      "....F....F..",
      ".H...RR...H.",
      "....F....F..",
      "..F..##..F..",
      ".....##.....",
    ],
    players: [[1, 4], [2, 3], [0, 5], [1, 6], [0, 2]],
    enemies: [
      ["husk", 8, 3], ["husk", 8, 5], ["cantor", 10, 2], ["cantor", 10, 6],
      ["brute", 9, 4], ["moth", 7, 1], ["moth", 7, 7], ["ninth", 10, 4],
    ],
  },
];

export const HELP_LINES = [
  ["Goal", "Rout the enemy force on each map. If every warden falls, the Vale falls silent."],
  ["Turn order", "Units act one at a time, fastest first — watch the order bar at the top. Each unit may move once and act once, in either order."],
  ["Move", "Click a blue tile (or move the cursor with WASD/arrows and press Enter). The dotted path shows the route and its cost; forest, hills and ruins cost 2."],
  ["Attack", "Click a red enemy, or press 1 then click. The forecast panel shows hit chance, damage and the counterattack before you commit — and why: cover, high ground, flanking."],
  ["Flanking", "Attack an enemy with another warden beside it: +15% hit, +2 damage. Positioning is the whole game."],
  ["Abilities", "Press 2 or click the ability button. Volleys and tolls hit a cross of tiles; Mend heals; Shieldwall guards; the Lunge pierces a line. Cooldowns tick down each round."],
  ["Terrain", "Glasswood and ruins: -20% to be hit, +1 DEF. Bell-hills: +15% hit, +2 damage from above. Shrines mend 5 HP. Blackwater stops everyone but moths; walls block shots."],
  ["Keys", "WASD/arrows cursor · Enter confirm · 1 attack · 2 ability · 3/E wait · U undo move · Esc cancel · H help · M mute."],
];
