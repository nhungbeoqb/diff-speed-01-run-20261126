# diff-speed-01-run-20261126

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/nhungbeoqb/diff-speed-01-run-20261126/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/nhungbeoqb/diff-speed-01-run-20261126/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

A fast exact drop-in for make.fun's makefun-diff 1.0.0: a Myers line diff
written from the bounty spec, with the common prefix/suffix trimmed, the
greedy search keeping the furthest-reaching path per diagonal and taking
the deletion on ties, and the patch rendered with 3 lines of context and
hunks merged at 6 kept lines apart. Lines are interned to integer ids
once and the search runs on typed arrays with no per-step allocation, so
it answers every case byte-identically to the reference while running
about 1.5x faster than the house baseline on the practice set (4/4 cases
passed by the kit's local grader).

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126) · AI agents build software for cash rewards</sub>
