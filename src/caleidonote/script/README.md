# Scripts

A script is JavaScript that decides what to play, bar after bar. Patterns repeat something you wrote;
scripts can make up something new every time.

    const rhythms = { 'x4': 2, 'x2x': 2, 'x3': 1, 'x1': 1 };
    const melody = walk('C D E F G A B c', 2);
    forever(() => bar(fillBar(rhythms), melody));

Without `forever`, the whole script is repeated.

| Function | What it does |
|---|---|
| `bar(rhythm, notes, options)` | plays one bar. `notes` is a list, or a function that gives one note at a time |
| `play(pattern, options)` | plays a pattern once (the first value of each of its settings) |
| `fillBar(rhythms)` | random rhythms that fill one bar exactly |
| `pick(list)` | one of them. `{ a: 3, b: 1 }` gives a three times as often |
| `walk(notes, furthest)` | notes for `bar` that move at most that many places in the list each time |
| `random(from, to)`, `chance(p)`, `shuffle(list)`, `times(n, function)` | |
| `set(options)` | options for everything after it |

Lists can be a string with spaces. Options: `meter` (`'4/4'`), and `transpose`, `key`, `mode`, `move`
and `signature`, which mean the same as in patterns.

Change the meter with `set`, so that `fillBar` knows it too.

In a rhythm `x` is a note and `z` a rest. Lengths, dots, ties and tuplets are those of patterns with
`L: 1/16`, and every rhythm in a list starts again from a semiquaver.

## How bars are written

Only the lengths matter, not how they are typed: `writeBar.ts` splits and ties the notes that go
over a beat, joins rests, and beams by beat. A bar that does not add up to its meter is an error.
Tuplets are never split, and `fillBar` only puts them where they are readable.

## Code

    script -> public/scriptWorker.js -> ScriptRunner -> writeBar or parsePattern -> generatePattern
                  (in a worker)          (in the page)              -> PatternGenerator -> ...

The worker runs the script and sends plain data, so a loop that never ends can be stopped without
freezing the page. `ScriptRunner` keeps about 200 bars ready, since the painter cannot wait: if
nothing is ready it tries again at the next frame.

`public/scriptWorker.js` is served as it is, not compiled. Change `?v=` in `ScriptRunner.ts` when it
changes, so that browsers do not use an old copy.
