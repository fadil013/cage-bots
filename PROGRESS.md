# Cage Bots: progress

- [x] v1.0 code 1, 2026-12-27: game done, tested on the emulator, APK + AAB on the Desktop.
- [x] Tests: touch controls, pause, back button, saving after a force close, 7 screen sizes, all 5 rounds, offline.
- [ ] Try it on real phones (speed on weak phones is not measured yet).
- [ ] Real package name.

## 1.1 (code 2), 2026-12-28
- Flow: loading, main menu, robot selection, versus, 5 rounds, result.
- Five robots in `src/bots.js` / `BOTS` in `src/sim.js`: BLAZE, FROST, VOLT, RIPPER, TITAN. `PAIR` makes every match-up even; after any rule change run `node tune.mjs a b` for each pair, then `node even.mjs 400` and `node skill.mjs 60`.
- Speed: one material per robot, crowd in blocks, 4 quality tiers measured while loading (`setTier`), resolution can drop in a fight (`guard`). Draw calls 399 -> about 115 (49 on the lightest tier).
- Fixed: result screen stayed on top of the next match (was in 1.0), grey floor outside the cage, cage bars in front of the robots.
- Not tested on a real phone.
