import ScriptRunner, { createReader } from './ScriptRunner';
import { beatsOf } from './writeBar';
import { pieceRepetitions, repetitions, run } from './runForTests';
import PatternGenerator from '../PatternGenerator';
import TimeSignature from '../PaintElements/TimeSignature';
import Bar from '../PaintElements/Bar';
import Tie from '../PaintElements/Tie';
import { codeExamples } from '../savedPatterns';
import { codeCheatsheet } from '../syntaxExamples';

// A bar as text: length in semiquavers, r for rests, - for ties, and spaces between beams or beats
const show = items => items.filter(i => i.kind !== 'bar').map(i =>
    (i.kind === 'rest' ? 'r' : '') + 16 / i.denominator * (i.dots ? 1.5 : 1) + (i.tied ? '-' : '')).join(' ');
const bar = (rhythm, meter = '4/4') => show(repetitions(`set({ meter: '${meter}' }); bar('${rhythm}')`)[0].items);

describe('writing bars', () =>
{
    it('knows the beats of each meter', () =>
    {
        const beats = (count, unit) => beatsOf({ count, unit }).map(b => b / 4).join(' ');
        expect([beats(4, 4), beats(3, 4), beats(2, 2), beats(6, 8), beats(12, 8), beats(5, 8), beats(7, 8), beats(9, 16)])
            .toEqual(['4 4 4 4', '4 4 4', '4 4 4 4', '6 6', '6 6 6 6', '6 4', '4 4 6', '3 3 3']);
    });

    [
        // simple ones stay as they are
        ['x4 x2x x1xxx x3x1', '4/4', '4 2 2 1 1 1 1 3 1'],
        ['x16', '4/4', '16'],
        ['x8 x4 x4', '4/4', '8 4 4'],
        ['x6x2x8', '4/4', '6 2 8'],
        ['x1x2x1 x4 x8', '4/4', '1 2 1 4 8'],
        ['x12', '3/4', '12'],
        // over the beats
        ['x2x4x4x4x2', '4/4', '2 2- 2 2- 2 2- 2 2'],
        ['x3 x3 x3 x3 x4', '4/4', '3 1- 2 2- 1 3 4'],
        ['x5 x5 x6', '4/4', '4- 1 3- 2 2- 4'],
        ['x4 x6 x2 x4', '4/4', '4 4- 2 2 4'],
        ['x10 x6', '4/4', '8- 2 2- 4'],
        // threes
        ['x2xx x6', '6/8', '2 2 2 6'],
        ['x4x4x4', '6/8', '4 2- 2 4'],
        ['x12', '6/8', '12'],
        ['x8 x4', '6/8', '6- 2 4'],
        ['x4x4x2', '5/8', '4 2- 2 2'],
        // rests
        ['z16', '4/4', 'r16'],
        ['z1x3 z2z2 x4 z4', '4/4', 'r1 3 r4 4 r4'],
        ['x1z3 x1z2x1 z8', '4/4', '1 r1 r2 1 r1 r1 1 r8'],
        ['x4 z8 x4', '4/4', '4 r4 r4 4'],
        ['x2z4 z6', '6/8', '2 r2 r2 r6'],
        // tied by hand
        ['x4-x1x3 x8', '4/4', '4- 1 3 8'],
        ['(3x2xx-x4 x8', '4/4', '2 2 2- 4 8'],
        // rests in triplets
        ['(3x2zx x4 (3z4xx', '4/4', '2 r2 2 4 r4 4 4'],
        ['z4 (3zzx z2 x8', '4/4', 'r4 r1 r1 1 r2 8'],
    ].forEach(([rhythm, meter, expected]) =>
        it(`${rhythm} in ${meter}`, () => expect(bar(rhythm, meter)).toBe(expected)));

    it('beams by beat, and keeps tuplets together', () =>
    {
        const beams = rhythm => repetitions(`bar('${rhythm}')`)[0].items.filter(i => i.kind === 'note').map(i => i.beam);
        expect(beams('x2x x2x x1xxx (3x2xx')).toEqual([1, 1, 2, 2, 3, 3, 3, 3, 4, 4, 4]);
        expect(beams('x2x4x2 x8')).toEqual([1, 1, 2, 2, 3]);
    });

    it('never loses or adds time', () =>
    {
        const total = items => items.filter(i => i.kind !== 'bar')
            .reduce((sum, i) => sum + 64 / i.denominator * (i.dots ? 1.5 : 1) * (i.tuplet ? 2/3 : 1), 0);
        ['4/4', '3/4', '2/2', '5/4', '6/8', '7/8', '5/8', '9/8', '5/16'].forEach(meter =>
        {
            const [count, unit] = meter.split('/').map(Number);
            repetitions(`set({ meter: '${meter}' });
                bar(fillBar(['x1', 'x2', 'x3', 'x5', 'x7', 'z1', 'z3', 'x/x', '(3x2xx', '(3x1xx', '(3x2zx', 'x2-', '(3z2zx-']))`)
                .forEach(({ items }) => expect(total(items)).toBeCloseTo(count * 64 / unit));
        });
    });
});

describe('scripts', () =>
{
    const text = ({ items }) => items.filter(i => i.kind === 'note').map(i => 'CDEFGAB'[(i.degree + 70) % 7] + (i.alt || '')).join('');

    it('take notes in order, or ask for them, and keep them over ties', () =>
    {
        expect(text(repetitions("bar('x4 x4 x4 x4', 'C D E')")[0])).toBe('CDEC');
        expect(text(repetitions("let n = 0; bar('x4 x4 x4 x4', () => 'CDEF'[n++])")[0])).toBe('CDEF');
        expect(text(repetitions("bar('x2x4x2 z4 x4', 'C D E F')")[0])).toBe('CDDEF');
    });

    it('repeat the whole script, or what is in forever', () =>
    {
        expect(repetitions("play('C'); play('D')").slice(0, 4).map(text)).toEqual(['C', 'D', 'C', 'D']);
        expect(repetitions("play('C'); let n = 0; forever(() => play('DEF'[n++ % 3]))").slice(0, 5).map(text))
            .toEqual(['C', 'D', 'E', 'F', 'D']);
    });

    it('use the options of patterns, for one thing or for the rest', () =>
    {
        expect(repetitions("set({ transpose: 2 }); play('C'); play('C', { transpose: 5 }); bar('x16', 'C', { signature: 'C' })")
            .slice(0, 3).map(r => [text(r), r.signature])).toEqual([['D', null], ['F', null], ['D', 2]]);
    });

    it('move by the steps asked for in walk', () =>
    {
        const { items } = run("const w = walk('C D E F G A B', 2); forever(() => bar('x4 x4 x4 x4', w))");
        const places = [].concat(...items.map(i => i.events.map(e => 'CDEFGAB'.indexOf(e.note))));
        places.slice(1).forEach((p, i) => expect([1, 2]).toContain(Math.abs(p - places[i])));
    });

    it('choose by weight', () =>
    {
        const { items } = run("forever(() => bar('x16', pick({ C: 9, D: 1, E: 0 })))");
        const notes = items.map(i => i.events[0].note);
        expect(notes).not.toContain('E');
        expect(notes.filter(n => n === 'C').length).toBeGreaterThan(70);
    });

    [
        ["bar('x4 x4 x4 x3')", '15 sixteenths long, but 4/4 needs 16'],
        ["bar(fillBar('x4'), 'C', { meter: '3/4' })", "use set({ meter: '3/4' }) before"],
        ["bar('x4 y4')", 'Unexpected "y"'],
        ["bar('x16', 'H')", 'Expected a note'],
        ["bar('x16', () => 3)", 'Expected a note'],
        ["bar(fillBar('x3'))", 'cannot fill a bar of 4/4'],
        ["bar('(3x2x')", '1 more note'],
        ["set({ metre: '3/4' })", 'Unknown option "metre"'],
        ["set({ meter: '3/5' })", 'Expected a meter'],
        ["play('C', 3)", 'between braces'],
        ['const a = 3;', 'Nothing was played'],
        ['forever(() => {})', 'Nothing was played'],
        ["forever(() => play('C')); play('D')", 'after forever'],
        ["while (true) play('C')", 'too much at once'],
        ["nope('C')", 'nope is not defined'],
        ["pick([])", 'needs a list'],
    ].forEach(([code, message]) =>
        it(`explains what is wrong in ${code}`, () => expect(run(code).error.message).toContain(message)));

    it('all the examples can be played', () =>
    {
        codeExamples.forEach(({ text }) => expect(pieceRepetitions(text).length).toBeGreaterThanOrEqual(100));
        codeCheatsheet.forEach(({ entries }) => entries.forEach(({ snippets }) => snippets.forEach(({ text: code, kind }) =>
        {
            if (kind === 'pattern')
            {
                pieceRepetitions(code);
                return;
            }
            // on their own, except the ones that only prepare something
            const all = /^(bar|play|times|forever)/.test(code) || code.includes('\n') ? code : `${code}\nplay('C')`;
            pieceRepetitions(`CDEG\n---\n${all}`);
        })));
    });

    it('are drawn with a time signature when it changes, and wait if nothing is ready', () =>
    {
        const ready = repetitions("bar('x4 x4 x4 x4'); bar('x16'); bar('x12', 'C', { meter: '3/4' })").slice(0, 3);
        const generator = new PatternGenerator(() => ready.shift());
        const symbols = [];
        for (let next = generator.fetchSymbol(); next; next = generator.fetchSymbol())
        {
            symbols.push(next.s);
        }
        const drawn = type => symbols.filter(s => s instanceof type);
        expect(drawn(TimeSignature).map(s => s.meter.count)).toEqual([4, 3]);
        expect(drawn(Bar).length).toBe(3);
        ready.push(...repetitions("bar('x16')").slice(0, 1));
        expect(generator.fetchSymbol()).toBeTruthy();
    });
});

describe('ties over the bar line', () =>
{
    const notes = items => items.filter(i => i.kind === 'note').map(i => 'CDEFGAB'[i.degree % 7] + (i.tied ? '-' : '')).join(' ');
    const bars = (code, n) => repetitions(code).slice(0, n).map(r => notes(r.items));

    it('hold the last note, and do not take another one from the list', () =>
    {
        expect(bars("bar('x8 x8-', 'C D'); bar('x4 x12', 'E F')", 3)).toEqual(['C D-', 'D E', 'C D-']);
        expect(bars("bar('x8 x8', 'C D', { tie: true }); bar('x8 z8', 'E', { tie: true })", 3)).toEqual(['C D-', 'D', 'C D-']);
        expect(bars("bar('x16-', 'C')", 3)).toEqual(['C-', 'C-', 'C-']);
    });

    it('let fillBar start with a note, and tie to one', () =>
    {
        const { items, error } = run("forever(() => bar(fillBar('x4 z4 x2- z2x (3z2xx-'), 'C D E', { tie: chance(0.5) }))");
        expect(error).toBe(undefined);
        const events = [].concat(...items.map(i => i.events));
        expect(events.filter(e => e.tied).length).toBeGreaterThan(50);
        events.slice(1).forEach((e, i) => events[i].tied && expect([e.rest, e.note]).toEqual([false, events[i].note]));
    });

    [
        ["bar('x16-'); bar('z4 x12')", 'cannot start with a rest'],
        ["bar('x16-'); play('C')", 'must lead to another bar'],
        ["bar('x16-'); bar('x16', 'C', { transpose: 2 })", 'needs the same transpose'],
        ["bar('x4- z12')", 'not to a rest'],
    ].forEach(([code, message]) =>
        it(`explains what is wrong in ${code}`, () => expect(run(code).error.message).toContain(message)));

    const symbolsOf = (code, count) =>
    {
        const ready = repetitions(code);
        const generator = new PatternGenerator(() => ready.shift());
        return { generator, symbols: Array.from({ length: count }, () => generator.fetchSymbol().s) };
    };
    const left = s => s.centerX + s.bb.left();

    it('are drawn from one bar to the next, in order from left to right', () =>
    {
        const { symbols } = symbolsOf("forever(() => bar(fillBar('x2x x4 (3x2zx x3x1'), line(() => randomChord()), { tie: chance(0.7) }))", 700);
        symbols.slice(1).forEach((s, i) => expect(left(s)).toBeGreaterThanOrEqual(left(symbols[i])));
        const crossing = symbols.filter(s => s instanceof Tie && symbols.some(b => b instanceof Bar
            && b.centerX > s.centerX && b.centerX < s.centerX + s.dX));
        expect(crossing.length).toBeGreaterThan(10);
    });

    it('also if every bar has one', () =>
    {
        const { symbols } = symbolsOf("bar('x16-', 'C')", 100);
        expect(symbols.filter(s => s instanceof Tie).length).toBeGreaterThan(30);
    });

    it('stay between their notes when the canvas is reset', () =>
    {
        const code = "bar('x4 x4 x4 x4-', 'C D E F')";
        for (let before = 1; before < 14; ++before)
        {
            const still = symbolsOf(code, 40).symbols.slice(before).map(s => s.centerX - 500);
            const { generator, symbols } = symbolsOf(code, before);
            // as the painter does with what it already has
            symbols.forEach(s => { s.centerX -= 500; });
            generator.applyOffset(-500);
            still.forEach(x => expect(generator.fetchSymbol().s.centerX).toBeCloseTo(x));
        }
    });
});

describe('the runner', () =>
{
    beforeEach(() =>
    {
        jest.useFakeTimers();
        URL.createObjectURL = () => 'blob:script';
        URL.revokeObjectURL = () => {};
    });
    afterEach(() => jest.useRealTimers());

    const music = run("play('C')").items;
    function start()
    {
        const worker = { postMessage: jest.fn(), terminate: jest.fn() };
        const onReady = jest.fn();
        const onError = jest.fn();
        const runner = new ScriptRunner('', onReady, onError, undefined, () => worker);
        worker.onmessage({ data: { type: 'ready' } });
        const send = error => worker.onmessage({ data: { type: 'music', items: music, error } });
        return { worker, onReady, onError, runner, send };
    }

    it('keeps music ready, asking for more when it gets low', () =>
    {
        const { worker, onReady, runner, send } = start();
        expect(runner.next()).toBe(undefined);
        send();
        send();
        expect(onReady).toHaveBeenCalledTimes(1);
        expect(worker.postMessage).toHaveBeenCalledTimes(2);
        expect(runner.next()).toBeTruthy();
        expect(worker.postMessage).toHaveBeenCalledTimes(3);
    });

    it('stops a script that never answers', () =>
    {
        const { worker, onReady, onError } = start();
        jest.advanceTimersByTime(5000);
        expect(onError.mock.calls[0][0].message).toContain('never ends');
        expect(worker.terminate).toHaveBeenCalled();
        expect(onReady).not.toHaveBeenCalled();
    });

    it('plays what was ready before a mistake that comes later', () =>
    {
        const { onError, runner, send } = start();
        send();
        send({ message: 'oops', line: 3 });
        expect(onError).toHaveBeenCalledWith({ message: 'oops', line: 3 });
        expect(runner.next()).toBeTruthy();
    });

    it('gives the line of a mistake in the syntax', () =>
    {
        const { worker, onError } = start();
        worker.onerror({
            preventDefault: () => {}, filename: 'blob:script', lineno: 3,
            message: "Uncaught SyntaxError: Failed to execute 'importScripts' on 'WorkerGlobalScope': missing )"
        });
        expect(onError).toHaveBeenCalledWith({ message: 'missing )', line: 3 });
    });

    it('does not start with a mistake', () =>
    {
        const { onReady, onError, send } = start();
        send({ message: 'oops', line: 3 });
        expect(onError).toHaveBeenCalledTimes(1);
        expect(onReady).not.toHaveBeenCalled();
    });
});
