# Code

Everything is one text: settings and music, and below a line of dashes, if it is needed, code (see `piece.ts`).
Without code the music is repeated. The code is JavaScript that decides what to play instead, bar after bar: it
can choose from the music above, or make up something new every time.

    tempo: 120
    key: chromatic shuffle
    one = "C" C2DEG c8 |
    two = "C" c2cBG E8 |
    ---
    play(pick([one, two]));

Music with a name goes on until the next name, and starts again from the length of `L:`. `music` is all of it.
`key`, `mode`, `move` and `transpose` above the code move everything it plays, `bar` too. They take their
next value every time the code starts again, or what is in `forever` does. An option in the code replaces the
value above. `signature` holds for everything too. The code can also be all there is, see below.

Wherever notes are needed, as in `bar` and `walk`, music gives its notes, without their lengths. Where chords are
needed, as in `chords` and `line`, it gives its chords. So both can be written above:

    scale = C D E F G A B c
    changes = "Dm7" | "G7" | "Cmaj7" |
    ---
    const melody = walk(scale);
    const solo = line(changes);

Without any music:

    ---
    const rhythms = { 'x4': 2, 'x2x': 2, 'x3': 1, 'x1': 1 };
    const melody = walk('C D E F G A B c', 2);
    forever(() => bar(fillBar(rhythms), melody));

Without `forever`, all of the code is repeated.

| Function | What it does |
|---|---|
| `bar(rhythm, notes, options)` | plays one bar. `notes` is a list, or a function that gives one note at a time |
| `play(pattern, options)` | plays a pattern once (the first value of each of its settings) |
| `fillBar(rhythms)` | random rhythms that fill one bar exactly |
| `pick(list)` | one of them. `{ a: 3, b: 1 }` gives a three times as often |
| `notesOf(music)` | its notes, as a list: to `shuffle`, `.reverse()`... |
| `walk(notes, furthest)` | notes for `bar` that move at most that many places in the list each time |
| `random(from, to)`, `chance(p)`, `shuffle(list)`, `times(n, function)` | |
| `exercise({ rhythm: 3, notes: 2, keys: 1, range: 1 })` | music made from a few numbers, 1 to 5, in the keys of its level, four bars in each. Also `beats` (2 to 6) and `signature: false`. The app shows sliders for the first one: see `exercise.ts` |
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

    code -> public/scriptWorker.js -> ScriptRunner -> writeBar or parsePattern -> generatePattern
                  (in a worker)          (in the page)              -> PatternGenerator -> ...

Scripts can come from other people, so before one is loaded the worker removes the network and the browser's storage (`lock`).
`import()` cannot be removed, so the app also asks before adding shared exercises with code.

The worker runs the script and sends plain data, so a loop that never ends can be stopped without
freezing the page. `ScriptRunner` keeps about 200 bars ready, since the painter cannot wait: if
nothing is ready it tries again at the next frame.

The worker numbers its items by `pass`, how many times the code started again, and `createReader` moves the
settings above the code with it. The music gets to the code as constants (`declareMusic`), in front of its first line.

`public/scriptWorker.js` is served as it is, not compiled. Change `?v=` in `ScriptRunner.ts` when it
changes, so that browsers do not use an old copy.
