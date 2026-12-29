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
| `chords('Dm7 G7 Cmaj7', semitones)` | chords by name, one for each bar. `'Dm7 G7 \| Cmaj7'` puts two in the first bar. `semitones` moves them |
| `chordsIn('F')` | the seven chords of a key, or of a minor one (`'Dm'`) |
| `scaleIn('F', 'C a')` | the notes of a key between two notes, for example for `walk` |
| `randomChord('maj7 m7 7')` | any root with one of these types |
| `line(chords, options)` | a melody on chords, to use as the notes of `bar` |
| `approach(note)` | a note a semitone below or above |

## Melodies on chords

    const solo = line(() => chords('Dm7 G7 Cmaj7 Cmaj7', random(-5, 6)));
    forever(() => bar(fillBar({ 'x2x': 4, 'x4': 1 }), solo));

Each bar takes the next chord of the line and writes its name. Notes on a beat, or held over one, are
notes of the chord; the last one before each of them often leads into it, by a semitone or a step, and the
others go there by the scale. The line knows the next chord, so it also leads into the next bar.

`range` (`'B, b'`), `approach` (0.8: how often a note leads into the next chord note) and `chromatic` (0.5: how
often by a semitone) are its options. To change key, move the chords and not the bar with `set`: the line
would not know, and lead into the wrong note.

The scale of a chord comes from its type (dorian for m7, mixolydian for 7...), except for `chordsIn`, where it
is the one of the key. Everything has `name`, `notes` and `scale`, for doing it by hand; `bar` takes a `chord`
option to write names.

## Lists and options

Lists can be a string with spaces. Options: `meter` (`'4/4'`), and `transpose`, `key`, `mode`, `move`
and `signature`, which mean the same as in patterns.

Change the meter with `set`, so that `fillBar` knows it too.

In a rhythm `x` is a note and `z` a rest. Lengths, dots, ties and tuplets are those of patterns with
`L: 1/16`, and every rhythm in a list starts again from a semiquaver.

A bar whose last note has a tie (`x4-`) holds it over the next bar, which must start with a note: `fillBar` takes
care of that, and `line` chooses a note that is in the next chord. The option `tie: true` of `bar` does the same
without changing the rhythm, so `tie: chance(0.4)` ties some of the bars. It does nothing after a rest.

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
