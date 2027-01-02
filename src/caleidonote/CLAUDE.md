# Caleidonote

A React/TypeScript canvas app that shows an endless, right-to-left scrolling score. A small lick
is repeated over and over, transposed to different keys, for practice. The lick and how it moves are
typed as text; see `pattern/README.md` for the notation. The same text can have settings for practising
and code: see `piece.ts`. It can also play the notes, the
chords and a metronome.

## Running

It is a Create React App project (react-scripts 3.4, React 16, TypeScript 3.9, Material UI 3).
It started as a page of the `homepage` site. Run from the repo root:

- `npm start` runs it locally
- `npm test` tests the notation, note layout, timing and saved patterns; the canvas and drawing have none
- `npx tsc --noEmit -p .` type-checks
- `npm run deploy` publishes to GitHub Pages

Checked on Node 11.12. react-scripts 3 uses webpack 4, which fails on Node 17+ unless
`NODE_OPTIONS=--openssl-legacy-provider` is set.

## Data flow

    pattern/ (text -> notes)          parsePattern, then generatePattern: endless repetitions
          |
    PatternGenerator -> NoteCreator   lays out one repetition at a time as Symbols, left to right
          |
       Fetcher                        small buffer between generator and painter
          |
      PainterNote                     queue of on-screen Symbols; draws new, drops old
          |
       Scroller                       canvas, requestAnimationFrame loop, zoom, resize

Data is pulled: when Scroller has blank space on the right it calls `painter.paint()`, which
fetches one more Symbol. Generators are lazy `function*`s, so infinite loops are fine.

Time is in crotchets. PatternGenerator also gives the x of each beat (`takeBeats`), and `Timeline` turns the
time into a position: the left end of a note on the beat gets to the play mark exactly on time, and the speed changes smoothly in between,
since notes are not spaced in proportion to their length. Scroller moves the time on by the BPM, and gives the
clicks, notes (`takeNotes`) and chords (`takeChords`) to `Sound` ahead, by more
than the time that the device takes to make them heard (`latency`).

## Files

| File | Role |
|---|---|
| `App.tsx` | Text box, controls and state; builds a new painter when a text is played. Whatever is typed waits for Replay, settings too: `pinned` has the ones of the text that is playing (`isTextNew`). Play, Replay and practice mode: `play`, `replay`, `onTogglePlay` |
| `piece.ts` | Splits the text into settings, music and code |
| `practiceSettings.ts`, `Pin.tsx` | Settings that can be in the text, like `tempo: 120`. `App.settings()` has what counts: the user's own, then the ones of the text, then what was changed for now |
| `Cheatsheet.tsx`, `syntaxExamples.ts` | Syntax panel, and its contents |
| `CodeEditor.tsx`, `Highlighted.tsx`, `highlight.ts` | The text box, with syntax colours. New functions for the code go in `script/names.ts` too |
| `theme.ts`, `App.css` | Colours: the score is drawn with the ones in `theme.ts` |
| `exercise.ts`, `ExercisePanel.tsx` | `exercise({ rhythm: 3, ... })` in the code: music from a few difficulty numbers, with sliders that change them in the text. Levels are lists in `exercise.ts`, which also has the code of it, sent to the worker |
| `insertSnippet.ts` | Where a clicked example goes in the pattern text |
| `library.ts` | Exercises with a fixed id, and groups of them in order, in `localStorage`; the built-in ones; drafts of what was not saved; search |
| `LibraryBar.tsx`, `LibraryPanel.tsx`, `NameForm.tsx` | What is open, previous and next, and saving, at the top of the page; the panel with the groups and the search |
| `share.ts`, `ShareForm.tsx`, `ImportDialog.tsx` | Groups in a link (all of the data is after `#share=`) or a file; what comes from others is checked, shown and only then added, without changing anything that is there |
| `savedPatterns.ts` | The built-in exercises (the first of `examples` is the default), and what was saved before there were groups |
| `Generator.tsx` | `Generator` interface, which feeds Symbols to the painter |
| `PatternGenerator.tsx` | Implements it for a parsed pattern, or anything that gives `Repetition`s: beams, ties, tuplets, spacing |
| `script/`, `public/scriptWorker.js` | The code, in JavaScript, that chooses or makes up music. See `script/README.md` |
| `NoteCreator.tsx` | Music-to-Symbol builder: length, transpose, groups, ties, tuplets, chords, rests |
| `NoteGroup.tsx` | Collects notes between start/end for beams, ties and tuplets |
| `Fetcher.tsx` | Look-ahead buffer between generator and painter |
| `Painter.tsx`, `PainterNote.tsx` | Painter interface and its implementation |
| `Scroller.tsx` | Animation and canvas. Notes have a canvas of their own, on top of the one with staff, bars and chords, so they can be hidden |
| `clefs.ts` | Treble and bass clef. In bass clef all of the music goes two octaves lower, both on the staff and in the sound |
| `Clef.tsx` | The clef and current key signature, fixed on top of the sliding canvas. Scroller tells it every frame which signature is passing |
| `spacing.ts` | Length of a note, and room given to it |
| `Timeline.ts` | From time to position in the score, beat by beat |
| `jazz.ts` | Swing, accents and note lengths of a jazz player, applied to the notes just before they sound. Swing depends on the notes per second: it evens out as they get faster |
| `voices.ts` | The sounds to choose from, and the instruments. For transposing ones the score stays as it is and only the sound moves; one reads the bass clef |
| `voicing.ts` | The notes played for a chord name |
| `OptionsPanel.tsx` | Options that are set once in a while. What is used while playing goes in the bar in `App.tsx` instead |
| `wrongNote.ts` | Where a wrong note goes on the staff. `PainterNote.markWrong` chooses its sign, and `Note` draws it |
| `Scroller.goBack` | While paused the score can be dragged back: `keptBehind` is how much of what went out of sight is kept, and `Painter.keepsAll` keeps all of a round |
| `addBars.ts` | Bar lines, in 4/4, for music that has none of its own |
| `PracticeBar.tsx` | Playing along: its own row, always visible. In practice mode (`practice: on`) Play starts a round. It turns on the microphone, unless the user does not want it, and waits for it (`App.waitForMicrophone`) |
| `Sound.ts` | The metronome and the notes, with Web Audio |
| `pitch.ts`, `NoteTracker.ts`, `Microphone.ts`, `HearingPanel.tsx` | What the microphone hears: the pitch of a piece of sound, from there to notes, and the panel that shows them. One note at a time, nothing is sent or kept. Breath and rumble are filtered out, and the limit for silence follows the noise of the room (`Room`). With the microphone on the metronome is `Sound.tick`, above what it listens to |
| `Judge.ts` | Compares what is played with the score. Scroller gives it the notes just before their time, HearingPanel what is heard; it finds which one is which, and Scroller marks the notes. Any octave is right. In a round (`Timeline.round`, `Scroller.followRound`) there is a count-in, some bars, and a result |
| `Queue.tsx` | Fixed-size ring buffer; does not check for overflow |
| `pattern/` | Text notation for patterns: parser and note generator, no drawing. See `pattern/README.md` |
| `PaintElements/glyphs.ts` | Outlines of the music symbols, from the font Bravura (OFL licence, in `public/`). `drawGlyph` in `DrawUtils.tsx` draws them |
| `PaintElements/` | Drawable `Symbol`s: Note, Rest, Bar, Signature, TimeSignature, Chord, Beam, BeamUnderBeam, Tie, NPlet, Staff |

Unused leftovers: `*.js_`, `index.html`, `Ols`, `Slider.tsx`, `PaintElements/PaintElement.tsx`.

## Conventions

- **Pitch** is a diatonic degree (C=0 ... B=6, +7 per octave) plus `alt` (-1 flat, +1 sharp).
  `transpose` is in semitones. `NoteCreator.deg()` applies it and picks the spelling from
  `transposePreferredNote`. Pitch 0 is middle C on a treble staff.
  `Note.pitch` is the place on the staff instead: in another clef it is moved by `clef.steps`.
- **Duration** is `power`, a power of two: 0 whole, -2 quarter, -4 sixteenth. Use `nc.length(16)`.
- **Coordinates**: `context.space` (10) is the gap between staff lines. y=0 is the middle line.
  `centerX`/`centerY` are absolute; `bb` is relative to them.
- **Canvas reset**: the canvas slides left by CSS, then after about one screen width `reset()`
  shifts every Symbol and redraws. Anything that stores an x position must be shifted in
  `applyOffset`, including the NoteCreator cursor and the Fetcher buffer.
- **Beams** change their notes' stems when constructed, so notes must not be drawn before their
  beam exists. PatternGenerator guarantees it by laying out whole repetitions. `linkedToPrevious`
  is the Fetcher's older way of doing the same; PatternGenerator does not need it.
- **Order**: Symbols must reach the painter sorted by left edge, or they appear late on screen.
- NoteCreator's `generate*` and `end*` methods are generators: call them with `yield*`.
  A plain call silently does nothing.

## Known problems

1. Only single sharps and flats are drawn; the notation respells anything beyond that.
2. `NoteGroup` drops its earlier notes when a quarter note or longer interrupts it, leaving them
   without beam or flag. PatternGenerator closes the group first to avoid this.

## Extending

- **New notation**: see the end of `pattern/README.md`, and add it to `syntaxExamples.ts`. A test checks
  that every example there gives a valid pattern.
- **New drawable**: subclass `Symbol`, set `centerX`, `centerY` and `bb`, implement `draw`,
  then yield it from NoteCreator.
- **Changing pattern live**: pass Scroller a new painter; it restarts from the beginning.
