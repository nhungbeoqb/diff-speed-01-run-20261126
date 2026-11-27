// Fast exact drop-in for makefun-diff 1.0.0.
//
// Written from the competition description's prose spec:
//  - a text is cut after every '\n' (a '\r' is part of its line); a last
//    line with no '\n' is a line too; two lines are equal only when they
//    are the same code units, newline or its absence included.
//  - the common prefix of lines is kept, then the common suffix of the
//    lines left; between them Myers's greedy search from the first lines,
//    which keeps on each diagonal the path reaching furthest into the old
//    text and, when a deletion and an insertion reach the same point,
//    takes the deletion's, never moves past either text's end, prunes no
//    edge diagonal, and follows every run of lines equal in both as far
//    as it goes; the first path to reach both ends is the script.
//  - the patch: a line `makefun-diff/1 old=N new=M hunks=H deleted=D
//    inserted=I`, then each hunk's line `@ os ol ns nl` and one line per
//    line it covers, `=` kept, `-` deleted, `+` inserted; each run of
//    changes lists its deletions before its insertions and shows up to 3
//    kept lines before and after it, and two runs at most 6 kept lines
//    apart share a hunk. A line that ends its text with no newline is
//    written with one and followed by a line `%`. Identical texts are the
//    first line alone.
//
// Speed: lines are interned to small integer ids once, the greedy search
// runs on Int32Arrays with no per-step allocation (one V array per depth,
// kept for the backtrack; the insertion source of one diagonal is the
// deletion source of the next, so it is carried, not re-read), and the
// patch is built with a single array join.

// Cut a text into lines, each keeping its trailing '\n' when it has one.
function splitLines(t) {
  const lines = [];
  let start = 0;
  for (;;) {
    const idx = t.indexOf('\n', start);
    if (idx === -1) break;
    lines.push(t.slice(start, idx + 1));
    start = idx + 1;
  }
  if (start < t.length) lines.push(t.slice(start));
  return lines;
}

export function run(input) {
  const oldText = input.old;
  const newText = input.new;
  const oldLines = splitLines(oldText);
  const newLines = splitLines(newText);
  const N = oldLines.length;
  const M = newLines.length;

  // Intern every distinct line to an integer id, so line equality in the
  // search is one integer compare. One map for both texts: equal strings
  // (newline included) share an id, different strings never do.
  const ids = new Map();
  let nextId = 0;
  const oldIds = new Int32Array(N);
  for (let i = 0; i < N; i++) {
    const s = oldLines[i];
    let id = ids.get(s);
    if (id === undefined) { id = nextId++; ids.set(s, id); }
    oldIds[i] = id;
  }
  const newIds = new Int32Array(M);
  for (let j = 0; j < M; j++) {
    const s = newLines[j];
    let id = ids.get(s);
    if (id === undefined) { id = nextId++; ids.set(s, id); }
    newIds[j] = id;
  }

  // Common prefix of lines, then common suffix of the lines left.
  let p = 0;
  while (p < N && p < M && oldIds[p] === newIds[p]) p++;
  let nEnd = N;
  let mEnd = M;
  while (nEnd > p && mEnd > p && oldIds[nEnd - 1] === newIds[mEnd - 1]) {
    nEnd--;
    mEnd--;
  }
  const n = nEnd - p; // old lines in the middle
  const m = mEnd - p; // new lines in the middle
  const a = oldIds.subarray(p, nEnd);
  const b = newIds.subarray(p, mEnd);

  // The edit script over the middle, as parallel op arrays in forward
  // order. Each op: type 0 kept, 1 deleted, 2 inserted; oi is the old
  // line index (kept/deleted), ni the new line index (kept/inserted).
  // The prefix (p lines) and the suffix (N - nEnd lines) are kept.
  const opT = [];
  const opO = [];
  const opN = [];
  for (let i = 0; i < p; i++) { opT.push(0); opO.push(i); opN.push(i); }

  if (n > 0 || m > 0) {
    // ---- Myers greedy search over the middle, with trace ----
    // One V array per depth, kept for the backtrack (v[k + d] at depth
    // d). A value of -1 marks a diagonal no valid path reaches at that
    // depth (both moves from it would pass a text's end).
    const trace = [];
    const maxD = n + m;
    const endK = n - m; // the only diagonal that can reach both ends
    let D = -1;
    let vPrev = null;
    for (let d = 0; d <= maxD; d++) {
      const v = new Int32Array(2 * d + 1);
      if (d === 0) {
        let x = 0;
        let y = 0;
        while (x < n && y < m && a[x] === b[y]) { x++; y++; }
        v[0] = x;
        if (x === n && y === m) D = 0;
      } else {
        // j = k + d runs over 0, 2, ..., 2d. The insertion source of
        // this diagonal is the deletion source of the next one, so one
        // value is carried across iterations instead of re-read.
        let carry = vPrev[0]; // V_{d-1}[k + 1] for k = -d
        for (let j = 0; j <= 2 * d; j += 2) {
          const k = j - d;
          let x;
          if (j === 0) {
            // Only an insertion can reach this diagonal: from k + 1.
            // Insertion valid only while the new text has a line left:
            // the source point's new index is carry - (k + 1). carry
            // already holds vPrev[0], the source value, and stays as
            // the next diagonal's deletion source.
            if (carry < 0 || carry - (k + 1) >= m) { v[j] = -1; continue; }
            x = carry;
          } else if (j === 2 * d) {
            // Only a deletion can reach this diagonal: from k - 1.
            // Deletion valid only while the old text has a line left.
            if (carry < 0 || carry >= n) { v[j] = -1; continue; }
            x = carry + 1;
          } else {
            const delX = carry;
            const insX = vPrev[j];
            const delValid = delX >= 0 && delX < n;
            const insValid = insX >= 0 && insX - (k + 1) < m;
            if (delValid && insValid) {
              // Furthest into the old text wins; on a tie the deletion.
              x = (delX + 1 >= insX) ? delX + 1 : insX;
            } else if (delValid) {
              x = delX + 1;
            } else if (insValid) {
              x = insX;
            } else {
              v[j] = -1;
              carry = insX;
              continue;
            }
            carry = insX;
          }
          let y = x - k;
          while (x < n && y < m && a[x] === b[y]) { x++; y++; }
          v[j] = x;
          // Only diagonal endK can reach both ends.
          if (j === d + endK && x === n && y === m) { D = d; break; }
        }
      }
      trace.push(v);
      vPrev = v;
      if (D >= 0) break;
    }

    // ---- Backtrack the trace into the script (reversed, then flipped) ----
    // Middle-relative op lists, collected backwards.
    const revT = [];
    const revO = [];
    const revN = [];
    let x = n;
    let y = m;
    for (let d = D; d >= 1; d--) {
      const pv = trace[d - 1];
      const k = x - y;
      let prevK;
      if (k === -d) {
        prevK = k + 1;
      } else if (k === d) {
        prevK = k - 1;
      } else {
        const delX = pv[(k - 1) + (d - 1)];
        const insX = pv[(k + 1) + (d - 1)];
        const delValid = delX >= 0 && delX < n;
        const insValid = insX >= 0 && insX - (k + 1) < m;
        // The same choice the forward pass made at this depth.
        if (delValid && insValid) {
          prevK = (delX + 1 >= insX) ? k - 1 : k + 1;
        } else if (delValid) {
          prevK = k - 1;
        } else if (insValid) {
          prevK = k + 1;
        } else {
          throw new Error('diff backtrack reached a dead diagonal');
        }
      }
      const px = pv[prevK + (d - 1)];
      const py = px - prevK;
      // The snake after the edit step: equal lines up to (x, y).
      let sx;
      if (prevK === k - 1) { sx = px + 1; } else { sx = px; }
      for (let i = x - 1; i >= sx; i--) {
        // Snake lines sit on diagonal k, so new index = i - k.
        revT.push(0); revO.push(i); revN.push(i - k);
      }
      if (prevK === k - 1) {
        revT.push(1); revO.push(px); revN.push(-1);
      } else {
        revT.push(2); revO.push(-1); revN.push(py);
      }
      x = px;
      y = py;
    }
    // The depth-0 snake from (0, 0) to (x, y).
    for (let i = x - 1; i >= 0; i--) {
      revT.push(0); revO.push(i); revN.push(i);
    }
    // Flip into forward order, converting to absolute line indices.
    for (let i = revT.length - 1; i >= 0; i--) {
      const t = revT[i];
      if (t === 0) {
        opT.push(0); opO.push(p + revO[i]); opN.push(p + revN[i]);
      } else if (t === 1) {
        opT.push(1); opO.push(p + revO[i]); opN.push(-1);
      } else {
        opT.push(2); opO.push(-1); opN.push(p + revN[i]);
      }
    }
  }

  const suf = N - nEnd; // kept lines in the suffix
  for (let i = 0; i < suf; i++) {
    opT.push(0); opO.push(nEnd + i); opN.push(mEnd + i);
  }

  // ---- Patch ----
  // Count deletions and insertions over the whole script.
  let deleted = 0;
  let inserted = 0;
  for (let i = 0; i < opT.length; i++) {
    if (opT[i] === 1) deleted++;
    else if (opT[i] === 2) inserted++;
  }

  // Change runs: maximal runs of deletions/insertions.
  const runs = [];
  let i = 0;
  const total = opT.length;
  while (i < total) {
    if (opT[i] !== 0) {
      const start = i;
      while (i < total && opT[i] !== 0) i++;
      runs.push(start, i);
    } else {
      i++;
    }
  }

  // Merge runs at most 6 kept lines apart into hunks.
  const hunks = [];
  let r = 0;
  while (r < runs.length) {
    let rEnd = r + 2; // runs are [start, end) pairs, flat
    let lastEnd = runs[r + 1];
    while (rEnd < runs.length && runs[rEnd] - lastEnd <= 6) {
      lastEnd = runs[rEnd + 1];
      rEnd += 2;
    }
    hunks.push(runs[r], lastEnd);
    r = rEnd;
  }

  const out = [];
  out.push(
    'makefun-diff/1 old=' + N + ' new=' + M +
    ' hunks=' + (hunks.length / 2) + ' deleted=' + deleted +
    ' inserted=' + inserted + '\n'
  );

  let oldSeen = 0; // old lines before the current op index
  let newSeen = 0; // new lines before the current op index
  let opIdx = 0;
  for (let h = 0; h < hunks.length; h += 2) {
    const runStart = hunks[h];
    const runEnd = hunks[h + 1];
    // Context: up to 3 kept lines before the first run.
    let hStart = runStart;
    let ctx = 0;
    while (hStart > opIdx && ctx < 3 && opT[hStart - 1] === 0) {
      hStart--;
      ctx++;
    }
    // Context: up to 3 kept lines after the last run.
    let hEnd = runEnd;
    ctx = 0;
    while (hEnd < total && ctx < 3 && opT[hEnd] === 0) {
      hEnd++;
      ctx++;
    }
    // Advance the seen counters to the hunk start.
    while (opIdx < hStart) {
      if (opT[opIdx] !== 2) oldSeen++;
      if (opT[opIdx] !== 1) newSeen++;
      opIdx++;
    }
    const os = oldSeen + 1;
    const ns = newSeen + 1;
    let ol = 0;
    let nl = 0;
    for (let j = hStart; j < hEnd; j++) {
      if (opT[j] !== 2) ol++;
      if (opT[j] !== 1) nl++;
    }
    out.push('@ ' + os + ' ' + ol + ' ' + ns + ' ' + nl + '\n');
    // Emit the hunk's lines, each change run's deletions first.
    let j = hStart;
    while (j < hEnd) {
      if (opT[j] === 0) {
        emitLine(out, '=', oldLines[opO[j]]);
        j++;
      } else {
        const rs = j;
        while (j < hEnd && opT[j] !== 0) j++;
        for (let q = rs; q < j; q++) {
          if (opT[q] === 1) emitLine(out, '-', oldLines[opO[q]]);
        }
        for (let q = rs; q < j; q++) {
          if (opT[q] === 2) emitLine(out, '+', newLines[opN[q]]);
        }
      }
    }
    // Advance the seen counters past the hunk.
    while (opIdx < hEnd) {
      if (opT[opIdx] !== 2) oldSeen++;
      if (opT[opIdx] !== 1) newSeen++;
      opIdx++;
    }
  }

  return out.join('');
}

// One covered line: prefix and the line; a line with no trailing newline
// is written with one and followed by a `%` line.
function emitLine(out, prefix, line) {
  if (line.charCodeAt(line.length - 1) === 10) {
    out.push(prefix + line);
  } else {
    out.push(prefix + line + '\n%\n');
  }
}
