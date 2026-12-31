import Judge from './Judge';
import PainterNote from './PainterNote';
import PatternGenerator from './PatternGenerator';
import { swings } from './jazz';
import { nameOf } from './noteNames';
import { parsePattern } from './pattern/parsePattern';

const scale = [0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2];
const melody = count => Array.from({ length: count }, (_, i) => scale[i % scale.length]);
// the same every time
function randoms()
{
    let seed = 7;
    return () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

// each: seconds from one note to the next. play: from the index and tone of a note to the ones played instead, or none
function practise(tones, each, play, { lag = 0.1, uneven = 0, sounding = null, chord = () => '', ahead = 0.5 } = {})
{
    const judge = new Judge();
    const random = randoms();
    const expected = tones.map((tone, i) => ({ at: 1 + i * each, length: each, tone, transpose: 0, name: nameOf(tone), chord: chord(i), symbols: [] }));
    const played = [];
    expected.forEach(({ at, tone }, i) => [].concat(play(i, tone)).forEach((one, n) =>
        played.push({ at: at + lag + n * each / 3 + (random() - 0.5) * 2 * uneven, tone: one })));
    const results = [];
    let time = 0;
    while (results.length < tones.length && time < 1000)
    {
        time += 1/60;
        while (expected.length > 0 && expected[0].at <= time + ahead)
        {
            judge.expect(expected.shift());
        }
        // the page knows about a note a little later
        while (played.length > 0 && played[0].at <= time - 0.05)
        {
            judge.play(played.shift());
        }
        judge.hear([{ time, ...(sounding ? sounding(time) : { tone: null, loudness: 0 }) }]);
        results.push(...judge.decide(time));
    }
    return { judge, results: results.map(({ result }) => result), verdicts: results };
}
const all = (count, result) => Array(count).fill(result);

it('says that everything is right if it is', () =>
{
    [[0.6, 0.05], [0.25, 0.04], [0.125, 0.025]].forEach(([each, uneven]) => [0.02, 0.1, 0.25].forEach(lag =>
        expect(practise(melody(60), each, (i, tone) => tone, { lag, uneven }).results).toEqual(all(60, 'right'))));
});

it('does not look at the octave', () =>
{
    expect(practise(melody(14), 0.5, (i, tone) => tone - 12).results).toEqual(all(14, 'right'));
});

it('finds wrong and missed notes, and nothing else', () =>
{
    const wrong = [5, 17, 18, 40];
    const missed = [9, 26, 33];
    [0.6, 0.25, 0.15].forEach(each =>
    {
        const { results, verdicts } = practise(melody(56), each,
            (i, tone) => wrong.includes(i) ? tone + 1 : missed.includes(i) ? [] : tone, { uneven: 0.02 });
        expect(results).toEqual(melody(56).map((_, i) => wrong.includes(i) ? 'wrong' : missed.includes(i) ? 'missed' : 'right'));
        // 9 is an A
        expect([verdicts[5].note.name, verdicts[5].played]).toEqual(['A', 'B\u266d']);
    });
});

it('is not lost after some more notes than written', () =>
{
    const { results } = practise(melody(28), 0.5, (i, tone) => i === 6 || i === 15 ? [tone, tone + 3] : tone);
    expect(results).toEqual(all(28, 'right'));
});

it('takes a note that is corrected in time as right', () =>
{
    expect(practise(melody(14), 0.5, (i, tone) => i === 6 ? [tone - 1, tone] : tone).results).toEqual(all(14, 'right'));
});

it('says nothing while nobody is playing', () =>
{
    const { results, judge } = practise(melody(28), 0.5, (i, tone) => i < 14 ? [] : tone);
    expect(results).toEqual([...all(14, 'skipped'), ...all(14, 'right')]);
    expect(judge.counts).toEqual({ right: 14, wrong: 0, missed: 0, unsure: 0 });
    // the ones just after stopping are missed
    const stopped = practise(melody(28), 0.5, (i, tone) => i < 14 ? tone : []).results;
    expect(stopped[14]).toBe('missed');
    expect(stopped[27]).toBe('skipped');
});

it('is not sure if it could not hear well', () =>
{
    const unclear = time => ({ tone: null, loudness: time > 3.05 && time < 3.6 ? 0.1 : 0 });
    expect(practise(melody(10), 0.5, (i, tone) => i === 4 ? [] : tone, { sounding: unclear }).results[4]).toBe('unsure');
});

it('counts mistakes, and finds the chords that need work', () =>
{
    const { judge } = practise(melody(40), 0.5, (i, tone) => i % 8 === 5 || i % 8 === 6 ? tone + 1 : tone,
        { chord: i => i % 8 < 4 ? 'C' : 'F7' });
    expect(judge.counts).toEqual({ right: 30, wrong: 10, missed: 0, unsure: 0 });
    expect(judge.weakest(3)).toEqual([{ name: 'F7', right: 10, total: 20 }]);
    expect(judge.mistakes.length).toBe(5);
    judge.startAgain();
    expect(judge.counts.right).toBe(0);
    expect(judge.weakest(3)).toEqual([]);
});

it('forgets what has not come yet in a pause', () =>
{
    const judge = new Judge();
    const note = at => ({ at, length: 1, tone: 0, transpose: 0, name: 'C', chord: '', symbols: [] });
    judge.play({ at: 1, tone: 0 });
    judge.expect(note(1));
    judge.expect(note(1.4));
    judge.pause(1.1);
    expect(judge.decide(10).length).toBe(1);
});

it('expects what is written, with its names, chords and swing', () =>
{
    const painter = new PainterNote(new PatternGenerator(parsePattern('"Cm7" C2_E2 "F#7" ^F4- | ^F2 z2 "Bbmaj7" _B4 |').pattern, () => 0));
    painter.beatAt(8);
    const found = [];
    // frame after frame, each one is given once
    for (let time = -1; time < 3.9; time += 0.05)
    {
        found.push(...painter.expectedBetween(time, time + 0.05, swings[3], 0.5));
    }
    expect(found.map(({ name, chord }) => name + ' ' + chord)).toEqual(['C C\u22127', 'E\u266d C\u22127', 'F\u266f F\u266f7', 'B\u266d B\u266dmaj7']);
    expect(found[1].time).toBeCloseTo(2/3);
    // tied: one note, written twice
    expect(found.map(({ symbols }) => symbols.length)).toEqual([1, 1, 2, 1]);
    expect(found[2].duration).toBeCloseTo(1.5);
});

it('counts every note of a round, even if nobody is playing', () =>
{
    const judge = new Judge();
    judge.reset(true);
    judge.expect({ at: 1, length: 1, tone: 0, transpose: 0, name: 'C', chord: '', symbols: [] });
    expect(judge.isWaiting()).toBe(true);
    expect(judge.decide(3).map(({ result }) => result)).toEqual(['missed']);
    expect(judge.isWaiting()).toBe(false);
});
