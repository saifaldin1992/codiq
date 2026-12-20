# Measured baselines

Measured on 2026-12-20 at commit `43f657a` by `node tools/baselines.mjs --write` (ق-363). A
snapshot, not a live count: compare a new measurement with it, and rewrite it with the same
command. Budgets and ratchets are the guards' business (`docs/GUARDS_AND_RATCHETS.md`); this
page only says where the numbers stood.

## What a visitor downloads (gzip, from the build)

|                                             |   bytes |          |
| ------------------------------------------- | ------: | -------- |
| Entry script                                | 133,065 | 129.9 KB |
| Entry stylesheet                            |  22,987 | 22.4 KB  |
| A store page's first load, beyond the entry |  80,995 | 79.1 KB  |

## How long the tests take

|                                                                                 | minutes |
| ------------------------------------------------------------------------------- | ------: |
| The fast set (`pnpm test:fast`), this machine                                   |     3.1 |
| Every guard's proof (`pnpm guard:proofs`), this machine                         |     0.5 |
| CI on main (`ded6e49`): ci / integration                                        |      31 |
| CI on main (`ded6e49`): ci / container image                                    |       2 |
| CI on main (`ded6e49`): ci / browser acceptance                                 |      23 |
| CI on main (`ded6e49`): ci / live healthcheck (environment probe, non-blocking) |       0 |

## How big the code is (non-blank lines)

|                                         |   lines |
| --------------------------------------- | ------: |
| Server (`phase1-backend/src`, `server`) |  81,153 |
| Client (`client/src`)                   |  89,005 |
| Shared (`shared`)                       |     380 |
| Tests (`phase1-backend/tests`)          | 100,571 |

Test files: 56 unit, 163 integration, 55 browser, 62 guards.

## The shape debt (`tools/shape-baseline.json`)

|                             | count |
| --------------------------- | ----: |
| Files over their size limit |    90 |
| Functions over 60 lines     |   421 |
| Lines over 100 characters   |   275 |
