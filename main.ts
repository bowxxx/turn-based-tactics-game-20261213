// Ninth Bell hand-in program (Node 22, standard library only).
// Copies this repository's game/ and screenshots/ to the output directory
// (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere) and writes
// dossier.json there with the vendored make.fun library, so the dossier
// the judge reads is exactly the one the gate rebuilds. Deterministic:
// the same repository always produces the same bytes.

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's own caps, so a local run refuses exactly what the scorer refuses.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Fail hard before writing anything the gate would refuse: the game entry
// point and the screenshots directory must be present in the repository.
for (const required of [join(here, 'game', 'index.html'), join(here, 'screenshots')]) {
  if (!existsSync(required)) {
    console.error('Ninth Bell: missing required path', required);
    process.exit(1);
  }
}

// The gate takes 3 or 4 screenshots; refuse a hand-in outside that range
// here, where the message can still name the fix.
const shots = readdirSync(join(out, 'screenshots'))
  .filter((name) => /\.(png|jpe?g)$/i.test(name));
if (shots.length < 3 || shots.length > 4) {
  console.error(`Ninth Bell: expected 3 or 4 screenshots, found ${shots.length}`);
  process.exit(1);
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('Ninth Bell: game/, screenshots/ and dossier.json written to', out);
} catch (err) {
  if (err instanceof DossierError) {
    console.error('Ninth Bell: dossier refused:', err.message);
    process.exit(1);
  }
  throw err;
}
