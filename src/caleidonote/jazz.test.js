import PainterNote from './PainterNote';
import PatternGenerator from './PatternGenerator';
import { parsePattern } from './pattern/parsePattern';
import { repetitions } from './script/runForTests';
import { swings } from './jazz';

const hard = swings[3];
const patternOf = text => new PatternGenerator(parsePattern(text).pattern, () => 0);
function scriptOf(code)
{
    const ready = repetitions(code);
    return new PatternGenerator(() => ready.shift());
}
function play(music, until, swing = hard)
{
    const painter = new PainterNote(typeof music === 'string' ? patternOf(music) : music);
    // positionAt would forget the beats before
    painter.beatAt(until + 1);
    return painter.notesBetween(-Infinity, until - 0.01, swing);
}
const times = (...args) => play(...args).map(n => +n.time.toFixed(2)).join(' ');

it('swings quavers, more or less', () =>
{
    expect(times('C2D2E2F2', 2)).toBe('0 0.67 1 1.67');
    expect(times('C2D2E2F2', 2, swings[1])).toBe('0 0.56 1 1.56');
    expect(times('C2D2E2F2', 2, swings[0])).toBe('0 0.5 1 1.5');
});

it('swings semiquavers where there are some, and quavers in the other beats', () =>
{
    expect(times('CDEF G2A2 C2D1E1', 3)).toBe('0 0.33 0.5 0.83 1 1.67 2 2.5 2.83');
});

it('leaves triplets and compound time as they are', () =>
{
    expect(times('(3C2D2E2 (3C1D1E1F2', 1.99)).toBe('0 0.33 0.67 1 1.17 1.33 1.5');
    expect(times(scriptOf("set({ meter: '6/8' }); forever(() => bar('x2 x2 x2 x2 x2 x2', 'C D E F G A'))"), 3)).toBe('0 0.5 1 1.5 2 2.5');
});

it('swings syncopated and tied notes, and the ends of notes', () =>
{
    expect(times('C2D4E2- | E4 z2 F2 |', 4)).toBe('0 0.67 1.67 3.67');
    const [c, d] = play('C2D2E2F2', 2, { ...hard, accents: 1e-9 });
    expect(c.duration).toBeLessThanOrEqual(0.67);
    expect(d.duration).toBeLessThanOrEqual(0.34);
});

it('plays exactly what is written without swing', () =>
{
    play('C2D2E4z2F2', 30, swings[0]).forEach(n =>
    {
        expect(n.loudness).toBe(1);
        expect([0.5, 1]).toContain(n.duration);
    });
});

it('accents notes off the beat, but not always the same', () =>
{
    const notes = play('C2D2E2F2G2F2E2D2', 400);
    const isOff = n => n.time % 1 > 0.5;
    const mean = list => list.reduce((sum, n) => sum + n.loudness, 0) / list.length;
    const off = notes.filter(isOff);
    expect(off.length).toBe(400);
    expect(mean(off)).toBeGreaterThan(mean(notes.filter(n => !isOff(n))) + 0.15);
    const loud = off.filter(n => n.loudness > 1.1).length / off.length;
    expect(loud).toBeGreaterThan(0.3);
    expect(loud).toBeLessThan(0.75);
    notes.forEach(n =>
    {
        expect(n.loudness).toBeGreaterThan(0.3);
        expect(n.loudness).toBeLessThan(1.8);
        expect(n.duration).toBeGreaterThan(0.1);
    });
});

it('does not look for more music for beats that are past and forgotten', () =>
{
    const painter = new PainterNote(new PatternGenerator(parsePattern('C2D2').pattern, () => 0));
    painter.positionAt(50);
    expect(painter.notesBetween(-Infinity, 10, hard).length).toBeGreaterThan(0);
});

it('is legato, and only the last note before a rest can be short', () =>
{
    // in crotchets: 0 0.67 1 2 (off the beat, before a rest) 2.67, rest
    const notes = play('C2D2 E4 F2G2 z4 A4 z4 c8 z4', 1000);
    const lengths = notes.map((n, i) => ({ place: i % 7, length: n.duration, legato: n.legato }));
    const at = place => lengths.filter(n => n.place === place);
    [2/3, 1/3, 1, 2/3].forEach((length, place) => at(place).forEach(n =>
    {
        expect(n.length).toBeCloseTo(length);
        expect(n.legato).toBe(true);
    }));
    // long notes are held
    at(6).forEach(n => expect(n.length).toBeCloseTo(2));
    [[4, 1/3], [5, 1]].forEach(([place, full]) =>
    {
        const short = at(place).filter(n => n.length < full * 0.75).length / at(place).length;
        expect(short).toBeGreaterThan(0.1);
        expect(short).toBeLessThan(0.9);
    });
});

it('leaves a gap between two equal notes', () =>
{
    expect(play('C2C2D2D2', 1.99).map(n => n.legato)).toEqual([false, true, false, true]);
});

it('gives every note once, frame after frame', () =>
{
    const painter = new PainterNote(new PatternGenerator(parsePattern('C2D2 (3E2F2G2 ABcd e4').pattern, () => 0));
    const found = [];
    let last = -Infinity;
    for (let time = painter.startAt(140); time < 80; time += 0.03)
    {
        painter.positionAt(time);
        found.push(...painter.notesBetween(last, time + 0.2, hard));
        last = time + 0.2;
    }
    // 10 notes every 5 crotchets
    expect(found.filter(n => n.time < 79.9).length).toBe(160);
    found.slice(1).forEach((n, i) => expect(n.time).toBeGreaterThan(found[i].time));
});

describe('the faster the notes, the less they swing', () =>
{
    const at = (text, until, bpm, swing = hard) =>
    {
        const painter = new PainterNote(patternOf(text));
        painter.beatAt(until + 1);
        return painter.notesBetween(-Infinity, until - 0.01, swing, bpm / 60).map(n => n.time);
    };
    const ratios = [40, 75, 120, 160, 200, 240].map(bpm => at('C2D2E2F2', 2, bpm)[1]);

    it('with the tempo', () =>
    {
        expect(ratios[0]).toBeCloseTo(2/3);
        expect(ratios[1]).toBeCloseTo(2/3);
        ratios.slice(2).forEach((ratio, i) => expect(ratio).toBeLessThan(ratios[i + 1] - 0.01));
        expect(ratios[5]).toBeGreaterThan(0.52);
        expect(ratios[5]).toBeLessThan(0.56);
    });

    it('evenly in a steady line, from its first note', () =>
    {
        const times = at('C2D2E2F2G2A2B2c2', 12, 160);
        times.filter((_, i) => i % 2 === 1).forEach((time, i) => expect(time - i).toBeCloseTo(ratios[3]));
    });

    it('with semiquavers', () =>
    {
        // as fast as quavers at 240
        expect(at('CDEF GABc', 2, 120)[1] * 2).toBeCloseTo(ratios[5]);
    });

    it('with how busy the phrase is', () =>
    {
        const second = text => at(text, 4, 120)[1];
        const calm = second('C2D2 E4 F4 G4');
        const steady = second('C2D2 E2F2 G2A2 B2c2');
        const busy = second('C2D2 E1FGA Bcde f4');
        expect(calm).toBeGreaterThan(steady + 0.01);
        expect(steady).toBeGreaterThan(busy + 0.01);
    });

    it('but not without swing', () =>
    {
        expect(at('C2D2E1FGA', 2, 200, swings[0])).toEqual([0, 0.5, 1, 1.25, 1.5, 1.75]);
    });

    it('and chords go with the notes', () =>
    {
        const painter = new PainterNote(patternOf('"C" C2 "F" D2 E2 F2'));
        painter.beatAt(3);
        const notes = painter.notesBetween(-Infinity, 1.99, hard, 3);
        const chords = painter.chordsBetween(-Infinity, 1.99, hard, 0, 3);
        expect(chords[1].time).toBeCloseTo(notes[1].time);
        expect(chords[1].time).toBeLessThan(0.62);
    });

    it('gives every note once while the speed changes', () =>
    {
        const painter = new PainterNote(patternOf('C2D2 E1FGA B2c2 (3d2c2B2 A4'));
        const found = [];
        let last = -Infinity;
        let frame = 0;
        for (let time = painter.startAt(140); time < 80; time += 0.02)
        {
            const beatsPerSecond = 2.3 + 1.7 * Math.sin(++frame / 3);
            painter.positionAt(time);
            found.push(...painter.notesBetween(last, time + 0.2, hard, beatsPerSecond));
            last = time + 0.2;
        }
        // 12 notes every 5 crotchets
        expect(found.filter(n => n.time < 79.9).length).toBe(192);
        found.slice(1).forEach((n, i) => expect(n.time).toBeGreaterThan(found[i].time));
    });
});
