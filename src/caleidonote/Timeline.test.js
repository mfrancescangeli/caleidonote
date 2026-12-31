import PainterNote from './PainterNote';
import PatternGenerator from './PatternGenerator';
import Note from './PaintElements/Note';
import Timeline from './Timeline';
import { swings } from './jazz';
import { parsePattern } from './pattern/parsePattern';
import { repetitions } from './script/runForTests';

const generator = text => new PatternGenerator(parsePattern(text).pattern, () => 0);
const scriptGenerator = code =>
{
    const ready = repetitions(code);
    return new PatternGenerator(() => ready.shift());
};
// enough symbols to have at least this many beats
function beatsOf(g, count)
{
    const beats = [];
    while (beats.length < count)
    {
        g.fetchSymbol();
        beats.push(...g.takeBeats());
    }
    return beats.slice(0, count);
}
const show = beats => beats.map(b => Math.round(b.time * 1000) / 1000 + (b.accent ? '!' : '')).join(' ');

describe('beats', () =>
{
    it('go on without bar lines, whatever the length of the lick', () =>
    {
        expect(show(beatsOf(generator('CDEG'), 4))).toBe('0 1 2 3');
        expect(show(beatsOf(generator('CDE'), 4))).toBe('0 1 2 3');
        expect(show(beatsOf(generator('C16'), 5))).toBe('0 1 2 3 4');
    });

    it('are counted again from each bar line', () =>
    {
        expect(show(beatsOf(generator('C4D4E4 | F4G2'), 6))).toBe('0! 1 2 3! 4 5');
        expect(show(beatsOf(generator('C4D4E4 | F4G2 |'), 7))).toBe('0! 1 2 3! 4 4.5! 5.5');
    });

    it('follow the meter of scripts', () =>
    {
        const beats = (meter, count) => show(beatsOf(scriptGenerator(`set({ meter: '${meter}' }); bar(fillBar('x1'))`), count));
        expect(beats('3/4', 5)).toBe('0! 1 2 3! 4');
        expect(beats('6/8', 4)).toBe('0! 1.5 3! 4.5');
        expect(beats('7/8', 4)).toBe('0! 1 2 3.5!');
    });

    it('are where their notes are, also with triplets, rests and ties', () =>
    {
        const g = generator('"Dm7" (3C2zE (3z2_AB ^C4- | ^C4 (3D2zE F2 |');
        const symbols = Array.from({ length: 60 }, () => g.fetchSymbol().s);
        const xs = symbols.filter(s => !(s.bb.w === 0 && s.bb.h === 0)).map(s => s.centerX);
        g.takeBeats().slice(0, 12).forEach(({ x }) => expect(Math.min(...xs.map(n => Math.abs(n - x)))).toBeLessThan(0.01));
    });

    it('go from left to right in any music', () =>
    {
        const beats = beatsOf(scriptGenerator("const l = line(() => randomChord());"
            + "forever(() => bar(fillBar({ x2x: 3, x3: 2, x6: 1, x16: 1, '(3x2zx': 1, z2: 1 }), l, { tie: chance(0.5), signature: pick('C B Db') }))"), 300);
        beats.slice(1).forEach((b, i) =>
        {
            expect(b.x).toBeGreaterThan(beats[i].x + 20);
            expect(b.time - beats[i].time).toBeCloseTo(1);
        });
    });
});

describe('the notes that are heard', () =>
{
    const notesOf = (g, until) =>
    {
        const painter = new PainterNote(g);
        painter.positionAt(until);
        return painter.notesBetween(-Infinity, until, swings[0]);
    };
    const show = notes => notes.map(n => `${n.tone}@${+n.time.toFixed(2)}+${+n.duration.toFixed(2)}`).join(' ');

    it('have the right pitch, time and length, and rests are silent', () =>
    {
        expect(show(notesOf(generator('C4 ^F2z2 (3_B,2z2c2 d8'), 4))).toBe('0@0+1 6@1+0.5 -2@2+0.33 12@2.67+0.33 14@3+2');
    });

    it('follow the key signature and the transposition, whatever signs are written', () =>
    {
        const g = generator('signature: G\ntranspose: 2\n^F4 ^F4 G4 ^c4 |');
        expect(notesOf(g, 3).map(n => n.tone)).toEqual([8, 8, 9, 15]);
    });

    it('are held when they are tied, also over the bar line', () =>
    {
        expect(show(notesOf(generator('C4-C2D2- | D4 E4 |'), 3))).toBe('0@0+1.5 2@1.5+1.5 4@3+1');
        const notes = notesOf(scriptGenerator("bar('x4 x4 x8-', 'C D E'); bar('x4 x12', 'F')"), 5);
        expect(show(notes)).toBe('0@0+1 2@1+1 4@2+3 5@5+3');
    });

    it('do not wait for the end of a note that never ends', () =>
    {
        const [note] = notesOf(scriptGenerator("bar('x16-', 'C')"), 2);
        expect(note.duration).toBeGreaterThanOrEqual(32);
        expect(note.duration).toBeLessThan(60);
    });

    it('are given once, and again only if they are asked for again', () =>
    {
        const painter = new PainterNote(generator('CDEG'));
        painter.positionAt(6);
        const times = (from, to) => painter.notesBetween(from, to, swings[0]).map(n => n.time);
        expect(times(4, 4.5)).toEqual([4.25, 4.5]);
        expect(times(4.5, 5)).toEqual([4.75, 5]);
        expect(times(4.6, 5)).toEqual([4.75, 5]);
    });
});

it('knows beats that are further than what moves the score', () =>
{
    const painter = new PainterNote(generator('C4 D4 E4 F4 |'));
    painter.positionAt(0);
    expect(painter.beatsBetween(-Infinity, 40).length).toBe(41);
});

describe('2 and 4', () =>
{
    const backbeats = (g, until) =>
    {
        const painter = new PainterNote(g);
        painter.beatAt(until);
        return painter.beatsBetween(-Infinity, until - 0.01).filter(b => b.backbeat).map(b => b.time);
    };

    it('are counted from the bar line, or from the beginning without any', () =>
    {
        expect(backbeats(generator('C4 D4 E4 F4 |'), 8)).toEqual([1, 3, 5, 7]);
        expect(backbeats(generator('CDEG'), 6)).toEqual([1, 3, 5]);
    });

    it('are all but the first beat in bars of three', () =>
    {
        expect(backbeats(generator('C4 D4 E4 |'), 6)).toEqual([1, 2, 4, 5]);
        expect(backbeats(scriptGenerator("set({ meter: '3/4' }); bar('x4 x4 x4', 'C D E'); bar('x12', 'C'); bar('x12', 'C')"), 6))
            .toEqual([1, 2, 4, 5]);
    });

    it('are the second beat in 6/8', () =>
    {
        expect(backbeats(scriptGenerator("set({ meter: '6/8' }); bar('x12', 'C'); bar('x12', 'C'); bar('x12', 'C')"), 6)).toEqual([1.5, 4.5]);
    });
});

describe('the position', () =>
{
    const beats = [0, 100, 180, 400, 450, 500].map((x, time) => ({ time, x: x + 300, accent: false }));
    const timeline = () =>
    {
        const t = new Timeline();
        t.add(beats.map(b => ({ ...b })));
        return t;
    };

    it('is right at every beat, and never goes back', () =>
    {
        const t = timeline();
        let last = -Infinity;
        for (let time = t.startAt(140); time < 4; time += 0.01)
        {
            const x = t.positionAt(time);
            expect(x).toBeGreaterThan(last);
            last = x;
        }
        const again = timeline();
        beats.slice(0, 4).forEach(({ time, x }) => expect(again.positionAt(time)).toBeCloseTo(x));
    });

    it('changes speed without jumps', () =>
    {
        const t = timeline();
        const xs = Array.from({ length: 380 }, (_, i) => t.positionAt(i / 100));
        const speeds = xs.slice(1).map((x, i) => x - xs[i]);
        speeds.slice(1).forEach((s, i) => expect(Math.abs(s - speeds[i])).toBeLessThan(0.15));
    });

    it('starts with the first note on its way', () =>
    {
        const t = timeline();
        expect(t.startAt(140)).toBeCloseTo(-2);
        expect(t.positionAt(-2)).toBeCloseTo(140);
        expect(t.between(-Infinity, 1.5).map(b => b.time)).toEqual([0, 1]);
    });

    it('waits for more music', () =>
    {
        expect(new Timeline().startAt(140)).toBe(null);
        expect(timeline().positionAt(4.5)).toBe(null);
    });

    it('stays the same for the painter when the canvas is reset', () =>
    {
        const painters = [0, 1].map(() => new PainterNote(generator('CDEG A4 (3c2d2e2 | f16 |')));
        painters.forEach(p => p.positionAt(1.3));
        painters[0].applyOffset(-200);
        [1.3, 2, 2.5, 7, 20.2].forEach(time =>
            expect(painters[0].positionAt(time)).toBeCloseTo(painters[1].positionAt(time) - 200));
    });

    it('gives every beat once, frame after frame', () =>
    {
        const painter = new PainterNote(scriptGenerator("const l = line(() => randomChord());"
            + "forever(() => bar(fillBar({ x2x: 3, x8: 1, '(3x2zx': 1 }), l, { tie: chance(0.5) }))"));
        const beats = [];
        let last = -Infinity;
        for (let time = painter.startAt(140), frame = 0; time < 300; time += 131/60/60, ++frame)
        {
            expect(painter.positionAt(time)).not.toBe(null);
            const until = time + 0.1 * 131/60;
            beats.push(...painter.beatsBetween(last, until));
            last = until;
            if (frame % 500 === 499)
            {
                painter.applyOffset(-1000);
            }
        }
        beats.forEach((b, i) => expect([Math.round(b.time * 1e6) / 1e6, b.accent]).toEqual([i, i % 4 === 0]));
        expect(beats.length).toBeGreaterThanOrEqual(300);
    });

    it('is on the note that is played', () =>
    {
        const g = generator('C4 D2E2 F8');
        const notes = Array.from({ length: 12 }, () => g.fetchSymbol().s).filter(s => s instanceof Note);
        const painter = new PainterNote(generator('C4 D2E2 F8'));
        expect(painter.positionAt(0)).toBeCloseTo(notes[0].centerX);
        expect(painter.positionAt(1)).toBeCloseTo(notes[1].centerX);
        expect(painter.positionAt(2)).toBeCloseTo(notes[3].centerX);
    });
});

describe('a round', () =>
{
    const round = (text, bars) => new PainterNote(generator(text)).round(bars);

    it('has a bar of count-in, and ends after its bars', () =>
    {
        expect(round('C4 D4 E4 F4 | G4 A4 B4 c4 |', 4)).toEqual({ bars: [0, 4, 8, 12, 16], beat: 1, count: 4 });
        expect(round('C4 D4 E4 |', 2)).toEqual({ bars: [0, 3, 6], beat: 1, count: 3 });
        // too short to get ready
        expect(round('C4 D4 |', 2)).toEqual({ bars: [0, 2, 4], beat: 1, count: 4 });
    });

    it('is counted in 4 without bar lines', () =>
    {
        expect(round('C2D2E2', 2)).toEqual({ bars: [0, 4, 8], beat: 1, count: 4 });
    });

    it('can be long, and knows where it ends', () =>
    {
        const painter = new PainterNote(generator('CDEF GABc cBAG FEDC |'));
        const { bars } = painter.round(32);
        expect(bars.length).toBe(33);
        expect(bars[32]).toBe(128);
        expect(painter.xFrom(128)).toBeGreaterThan(painter.xFrom(127));
        // it has not forgotten the beginning
        expect(painter.positionAt(-4)).not.toBe(null);
        expect(painter.positionAt(0)).toBeCloseTo(painter.xFrom(0));
    });

    it('can be kept, to go back to it', () =>
    {
        const wayAhead = 100000;
        const kept = keepsAll =>
        {
            const painter = new PainterNote(generator('CDEF GABc |'));
            painter.round(8);
            const before = painter.elementList.size();
            const start = painter.firstX();
            painter.keepsAll = keepsAll;
            painter.unpaint(painter.xFrom(16));
            return { isWhole: painter.elementList.size() === before, isStart: painter.firstX() === start, painter };
        };
        expect(kept(true)).toMatchObject({ isWhole: true, isStart: true });
        expect(kept(false)).toMatchObject({ isWhole: false, isStart: false });
        // and forgotten when it is not needed any more
        const { painter } = kept(true);
        painter.keepsAll = false;
        painter.unpaint(wayAhead);
        expect(painter.firstX()).toBe(null);
    });

    it('is not ready if there is not enough music', () =>
    {
        const ready = repetitions("bar('x4 x4 x4 x4', 'C D E F')").slice(0, 3);
        const painter = new PainterNote(new PatternGenerator(() => ready.shift()));
        expect(painter.round(8)).toBe(null);
        expect(painter.round(2).bars).toEqual([0, 4, 8]);
    });
});
