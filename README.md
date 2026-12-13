# turn-based-tactics-game-20261213

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/bowxxx/turn-based-tactics-game-20261213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/bowxxx/turn-based-tactics-game-20261213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Entry for the make.fun bounty
["Make the best turn-based tactics game"](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

## NINTH BELL — Wardens of the Ashen Vale

Eight bells have gone silent. You command the five last wardens of the
Ninth Bell — a tower-shield Bellwarden, a rope-spear skirmisher, a
chime-string archer, a mending Censer and a Bellringer whose toll stuns —
against the husks, grave moths, clapper brutes and hollow cantors that
rang the other bells down, across three 12×9 maps that end.

- **Initiative turns** — units act one at a time, fastest first, shown in
  the turn-order bar; each may move and act in either order, with undo.
- **Positioning that matters** — blue move reach with route and cost,
  flanking (+15% hit, +2 damage), high ground, glasswood and ruin cover
  (-20% to be hit), shrines that mend, blackwater only moths cross.
- **A forecast that never lies** — hit chance, damage, crit and the
  counterattack before you commit, with the reasons named; the battle log
  explains every miss ("rolled 71 vs 65% — Glasswood cover").
- **Abilities that combine** — Shieldwall guard, Chime Volley cross,
  Mend, Piercing Lunge line, Deafening Toll stun; the enemy AI focuses
  the wounded, finishes the weak, takes cover and spends its own
  abilities on a crowd.
- **A campaign** — three missions, XP and levels carried between them,
  procedural WebAudio bells and bowstrings, no files, no network.

## Play it

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
python3 -m http.server --directory game 8080
# then visit http://localhost:8080
```

Controls: click a blue tile to move, click a red enemy to attack,
WASD/arrows + Enter for the cursor, 1 attack, 2 ability, 3/E wait,
U undo move, Tab cycle targets, H help, M mute.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with
the vendored `vendor/makefun-game.ts` library, unchanged from the kit.

## License

MIT — see [LICENSE](LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600).</sub>
