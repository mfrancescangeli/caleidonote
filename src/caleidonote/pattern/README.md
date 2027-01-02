# Pattern notation

A pattern is a lick plus settings that reshape it on every repetition.

    key: fourths
    move: 0..7 pingpong
    "auto" CDEG

The lick is always written as if in C major. Without settings it means exactly what it says.

## Lick (based on ABC)

| Write | Meaning |
|---|---|
| `C D E`, `c d e` | notes from middle C, and an octave higher. In bass clef, everything is two octaves lower |
| `C,` `c'` | an octave down, an octave up |
| `^F` `_B` | sharp, flat; for that note only, applied after the mode |
| `C2` `C/2` `C/` `C3/2` | length, multiplying `L:` (never the length before it) |
| `C4 D E C1` | a length holds for the notes and rests after it, until another one or `L:`; `1` goes back to `L:` itself |
| `C4` `C8` `C16` | semiminim (1/4), minim (1/2), semibreve, with the default `L:` |
| `L: 1/16` | the unit, and the first length, for the lines after it (1/16 if left out) |
| `z` | rest |
| `CD EF` | a space breaks the beam |
| `(3CDE` | tuplet of 3 notes or rests (2 to 9) |
| `C-C` | tie, to the same note |
| `\|` `\|\|` `\|]` | bar line: single, double, final. Only drawn: lengths are not checked |
| `"Am7"` | chord; follows `key` and `transpose`, but not `mode` or `move` |
| `"auto"` | chord built on the starting degree, from the current scale |
| `% text` | comment |
| `lick = CDEG` | a name, for the code: see `script/README.md` |

Unlike ABC, a note without a length takes the one before it.

Not supported: chords as stacked notes, repeats, bar lines inside tuplets.

## Settings

| Setting | Changes | Values |
|---|---|---|
| `key:` | the tonic | `C F# Bb`, with `,` or `'` for octaves; `chromatic` `fourths` `fifths` |
| `mode:` | the scale, on the same tonic | `lydian` `ionian`/`major` `mixolydian` `dorian` `aeolian`/`minor` `phrygian` `locrian` `harmonicminor` `melodicminor`, or `[1 2 b3 4 5 6 b7]` |
| `move:` | the starting degree, staying in the scale | numbers; 1 is one scale step up |
| `transpose:` | everything, in semitones | numbers, or `chromatic` `fourths` `fifths` |

`signature:` is not one of them: it changes nothing in the music, see Key signature below.

Numbers can be ranges: `0..7`, `7..0`, `0..12 by 2`.

End the list with an order: `pingpong` (there and back), `shuffle` (each once, then reshuffle)
or `random`. Without one, values play as written and repeat.

Lines work like nested loops: the last setting changes fastest. Settings joined with `&` on one
line change together, and the shorter one repeats to match the longer:

    transpose: 0..11 shuffle
    key: D G C & mode: dorian mixolydian ionian
    "auto" CDEG

## How to practise it

These lines, above the music, set the controls of the app. What is left out stays as the user has it. They are read
by `practiceSettings.ts` and not by the parser, and the pins next to the controls write them.

| Setting | Values |
|---|---|
| `tempo:` | 20 to 240 |
| `swing:` | `off` `light` `medium` `hard` |
| `metronome:` `play notes:` `play chords:` `chords only:` `practice:` | `on` `off` |
| `clicks:` | `every beat` `2 and 4` |
| `bars:` | to practise, after a countdown: `4` `8` `16` `32` |

## Bar lines

If the lick has no bar lines, the app writes one every four crotchets. A note that goes over one is
split and tied. With at least one `|`, only the ones in the lick are drawn.

## Spelling

A sharp or flat counts for its own note only. A natural sign is drawn by itself when the same note
was sharp or flat earlier in the bar.

A key you name keeps its name, unless its scale would need double sharps or flats, which cannot
be drawn. Otherwise the name with the fewest accidentals wins.

## Key signature

Without `signature:` none is drawn, and every sharp and flat is written next to its note.

    signature: Am
    transpose: 0..11 shuffle

`signature:` says which major or minor key the lick is written in (not the one it is moved to).
The signature then moves with the notes, through `key`, `mode` and `transpose`, and is drawn at the
start of a repetition when it changes; naturals cancel the last one when going to C major. The
current one stays next to the clef. Only notes outside
the key get a sign, which holds until the bar line or the next signature.

The notes are still typed with their own sharps and flats, whatever the signature: in
`signature: G`, `F` is F natural and `^F` is F sharp. The line only changes how notes are written,
including names: the key with the smallest signature wins, so G# major becomes Ab.

## Code

`parsePattern(text)` returns a `Pattern`, or an error with its line and column.
`generatePattern(pattern, random?)` is an endless generator of repetitions, with final pitches
that go straight into `NoteCreator` with its own transpose left at 0.
`suggest.ts` finds the "Did you mean" part of error messages.

To add an order, extend `Order` (`types.ts`), `Cycler` (`sequence.ts`) and `orders`
(`parsePattern.ts`). Named scales are in `music.ts`.
