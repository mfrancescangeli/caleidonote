import { exerciseScript, levels, maxLevel, minBeats, readExercise, writeExercise } from './exercise';
import { exerciseExamples } from './savedPatterns';
import { parseNote } from './pattern/parsePattern';
import { toTone } from './pattern/music';
import { repetitions, run } from './script/runForTests';

const easiest = { rhythm: 1, notes: 1, keys: 1, range: 1, beats: 4, signature: true };
const hardest = { rhythm: 5, notes: 5, keys: 5, range: 5, beats: 4, signature: true };
const notesOf = items => [].concat(...items.map(i => i.events.filter(e => !e.rest).map(e => e.note)));

it('describes every level', () =>
    Object.values(levels).forEach(({ about }) => expect(about.length).toBe(maxLevel)));

it('is saved and read again, whatever is in the text', () =>
{
    exerciseExamples.forEach(({ text }) => expect(writeExercise(readExercise(text))).toBe(text));
    expect(readExercise(writeExercise({ ...hardest, beats: 3, signature: false }))).toEqual({ ...hardest, beats: 3, signature: false });
    expect(readExercise('')).toEqual(easiest);
    expect(readExercise('rhythm: 99\nnotes: 0\nbeats: 1\nkeys: x')).toEqual({ ...easiest, rhythm: 5, beats: minBeats });
});

it('starts with steps on the white keys, in one octave', () =>
{
    // each phrase starts anywhere
    const { items } = run(exerciseScript(easiest));
    const notes = notesOf(items.slice(0, 4)).map(parseNote);
    notes.forEach(({ degree, alt }) => expect(alt === 0 && degree >= 0 && degree <= 7).toBe(true));
    notes.slice(1).forEach(({ degree }, i) => expect(Math.abs(degree - notes[i].degree)).toBe(1));
});

it('stays in its range', () =>
{
    [[0, 12], [0, 17], [0, 21], [-3, 24], [-7, 28]].forEach(([low, high], i) => [2, 3, 5].forEach(notes =>
        notesOf(run(exerciseScript({ ...hardest, notes, range: i + 1 })).items).map(parseNote).map(toTone)
            .forEach(tone => expect(tone >= low && tone <= high).toBe(true))));
});

it('plays the notes of the signature that is shown', () =>
{
    const signatures = new Set();
    [1, 2, 3].forEach(notes => repetitions(exerciseScript({ ...hardest, notes })).forEach(({ items, signature }) =>
    {
        signatures.add(signature);
        // sharps are F C G..., flats B E A...
        const altered = (signature > 0 ? [3, 0, 4, 1, 5, 2, 6] : [6, 2, 5, 1, 4, 0, 3]).slice(0, Math.abs(signature));
        items.filter(i => i.kind === 'note').forEach(({ degree, alt }) =>
            expect(alt).toBe(altered.includes((degree + 70) % 7) ? Math.sign(signature) : 0));
    }));
    expect(Array.from(signatures).sort((a, b) => a - b)).toEqual([-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5]);
    expect(repetitions(exerciseScript({ ...hardest, signature: false }))[0].signature).toBe(null);
});
