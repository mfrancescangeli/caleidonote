import { exerciseScript, findExercise, levels, maxLevel, minBeats, readOldExercise, writeExercise } from './exercise';
import { exerciseExamples } from './savedPatterns';
import { parseNote } from './pattern/parsePattern';
import { toTone } from './pattern/music';
import { repetitions, run } from './script/runForTests';

const easiest = { rhythm: 1, notes: 1, keys: 1, range: 1, beats: 4, signature: true };
const hardest = { rhythm: 5, notes: 5, keys: 5, range: 5, beats: 4, signature: true };
const notesOf = items => [].concat(...items.map(i => i.events.filter(e => !e.rest).map(e => e.note)));

it('describes every level', () =>
    Object.values(levels).forEach(({ about }) => expect(about.length).toBe(maxLevel)));

it('is written in the code and found again', () =>
{
    exerciseExamples.forEach(({ text }) => expect(text).toBe(`---\n${writeExercise(findExercise(text).exercise)};`));
    const other = { ...hardest, beats: 3, signature: false };
    expect(findExercise(`// exercise({})\nplay('exercise()'); ${writeExercise(other)};`)).toMatchObject({ exercise: other, start: 36 });
    expect(findExercise('exercise()').exercise).toEqual(easiest);
    expect(findExercise('exercise({\n  notes: 2,\n})').exercise).toEqual({ ...easiest, notes: 2 });
    ['', 'exercise({ notes: 6 })', 'exercise({ notes: pick([1, 2]) })', 'exercise({ note: 1 })', 'exercise(x)', 'exercise({ signature: 1 })', 'myexercise({})']
        .forEach(code => expect(findExercise(code)).toBe(null));
});

it('is read from how it used to be saved', () =>
{
    expect(readOldExercise('')).toEqual(easiest);
    expect(readOldExercise('rhythm: 99\nnotes: 0\nbeats: 1\nkeys: x\nsignature: no')).toEqual({ ...easiest, rhythm: 5, beats: minBeats, signature: false });
});

it('plays the same as all of its code', () =>
{
    const play = code =>
    {
        // the same random numbers for both
        let seed = 1;
        const random = jest.spyOn(Math, 'random').mockImplementation(() => (seed = seed * 16807 % 2147483647) / 2147483647);
        const { items, error } = run(code);
        random.mockRestore();
        expect(error).toBe(undefined);
        return items.slice(0, 100).map(({ line, ...item }) => item);
    };
    // the first time, reading where an error was loads source maps, which takes random numbers too
    play("play('C')");
    [1, 2, 3, 4, 5].forEach(level => [1, 5].forEach(other =>
    {
        const exercise = { rhythm: other, notes: level, keys: 3, range: level, beats: 2 + other % 3, signature: level > 1 };
        const expected = play(exerciseScript(exercise));
        const found = play(writeExercise(exercise));
        // what set() changed is in the options of both
        expect(found).toEqual(expected);
    }));
});

it('goes with other code, and explains what is wrong', () =>
{
    const { items } = run("exercise({ beats: 3 });\nplay('C');\nbar('x16');");
    expect(items.slice(16, 18).map(i => [i.kind, i.options.meter])).toEqual([['play', '4/4'], ['bar', '4/4']]);
    expect(run('exercise({ notes: 7 })').error.message).toBe('exercise needs notes to be a whole number from 1 to 5');
    expect(run('exercise({ note: 1 })').error.message).toContain('Unknown option "note"');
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
