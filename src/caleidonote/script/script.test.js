import fs from 'fs';
import path from 'path';
import ScriptRunner, { toRepetition } from './ScriptRunner';
import { beatsOf } from './writeBar';
import PatternGenerator from '../PatternGenerator';
import TimeSignature from '../PaintElements/TimeSignature';
import Bar from '../PaintElements/Bar';
import { scriptExamples } from '../savedPatterns';
import { chordTypes, toTone } from '../pattern/music';
import { parseNote } from '../pattern/parsePattern';
import { scriptCheatsheet } from '../syntaxExamples';

const workerSource = fs.readFileSync(path.join(__dirname, '../../../public/scriptWorker.js'), 'utf8');

// The worker without a thread of its own: gives the answer to one request
function run(code)
{
    const sent = [];
    const scope = { postMessage: message => sent.push(message) };
    scope.importScripts = () =>
    {
        const names = Object.keys(scope);
        scope.userScript = () => new Function(...names, code)(...names.map(name => scope[name]));
    };
    new Function('self', workerSource)(scope);
    scope.onmessage({ data: { type: 'start', url: 'blob:script' } });
    return sent.pop();
}
const repetitions = code =>
{
    const { items, error } = run(code);
    expect(error).toBe(undefined);
    return items.map(toRepetition);
};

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
                bar(fillBar(['x1', 'x2', 'x3', 'x5', 'x7', 'z1', 'z3', 'x/x', '(3x2xx', '(3x1xx']))`)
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
        scriptExamples.forEach(({ text: code }) => expect(repetitions(code).length).toBeGreaterThanOrEqual(100));
        scriptCheatsheet.forEach(({ entries }) => entries.forEach(({ snippets }) => snippets.forEach(({ text: code }) =>
        {
            // on their own, except the ones that only prepare something
            const all = /^(bar|play|times|forever)/.test(code) || code.includes('\n') ? code : `${code}\nplay('C')`;
            repetitions(all);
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

describe('harmony', () =>
{
    const tone = note => toTone(parseNote(note));
    // what an expression gives, seen through the notes of a bar
    const value = code => run(`const v = (${code}); bar('x16', 'C', { transpose: JSON.stringify(v) })`).items[0].options.transpose;
    const result = code => JSON.parse(value(code));

    it('knows the same chords as patterns, with their notes', () =>
    {
        Object.keys(chordTypes).forEach(type => expect(result(`chords('C${type}')[0]`).name).toBe('C' + type));
        const notes = name => result(`chords('${name}')[0].notes`).join(' ');
        expect([notes('Dm7'), notes('Bb7'), notes('F#m7b5'), notes('Ebmaj7'), notes('Gsus4'), notes('C+7'), notes('A6')])
            .toEqual(['D F A c', '_B d f _a', '^F A c e', '_E G _B d', 'G c d', 'C E ^G _B', 'A ^c e ^f']);
    });

    it('moves chords with readable names', () =>
    {
        const names = by => result(`chords('Dm7 G7 Cmaj7', ${by}).map(c => c.name)`).join(' ');
        expect([names(0), names(1), names(3), names(-1), names(6), names(9)]).toEqual([
            'Dm7 G7 Cmaj7', 'Ebm7 Ab7 Dbmaj7', 'Fm7 Bb7 Ebmaj7', 'C#m7 F#7 Bmaj7', 'Abm7 Db7 Gbmaj7', 'Bm7 E7 Amaj7']);
    });

    it('gives the chords of a key, with its notes', () =>
    {
        const names = (key, size) => result(`chordsIn('${key}', ${size}).map(c => c.name)`).join(' ');
        expect(names('F', 4)).toBe('Fmaj7 Gm7 Am7 Bbmaj7 C7 Dm7 Em7b5');
        expect(names('Am', 4)).toBe('Am7 Bm7b5 Cmaj7 Dm7 Em7 Fmaj7 G7');
        expect(names('G', 3)).toBe('G Am Bm C D Em F#dim');
        result("chordsIn('D')").forEach(chord => expect(chord.scale.map(n => tone(n) % 12).sort((a, b) => a - b))
            .toEqual([1, 2, 4, 6, 7, 9, 11]));
    });

    it('approaches by a semitone, with a readable name', () =>
    {
        const around = note => Array.from(new Set(result(`times(40, () => approach('${note}'))`))).sort().join(' ');
        expect([around('E'), around('F'), around('G'), around('^F'), around('_E'), around('c')])
            .toEqual(['F ^D', 'E _G', '^F _A', 'F G', 'D E', 'B _d']);
    });

    // The notes of a line with where they are, and the chord there
    function play(code, count = 100)
    {
        const { items, error } = run(code);
        expect(error).toBe(undefined);
        return items.slice(0, count).map(({ events, chords, meter }) =>
        {
            const starts = [0];
            beatsOf(meter).forEach(beat => starts.push(starts[starts.length - 1] + beat));
            let at = 0;
            const notes = [];
            events.forEach((event, i) =>
            {
                const ticks = event.tuplet ? event.ticks * 2/3 : event.ticks;
                if (!event.rest && !(i > 0 && events[i - 1].tied))
                {
                    const beat = starts.find(s => s > at - 0.01 && s < at + ticks - 0.01);
                    const place = beat === undefined ? at : beat;
                    notes.push({ note: event.note, tone: tone(event.note), onBeat: beat !== undefined,
                        chord: chords.filter(c => c.at <= place).pop().name });
                }
                at += ticks;
            });
            return notes;
        });
    }
    const chordTones = name => result(`chords('${name}')[0].notes`).map(n => tone(n) % 12);

    it('plays chord notes on the beats and over them, in any meter', () =>
    {
        const known = {};
        ['4/4', '3/4', '6/8', '7/8', '5/8'].forEach(meter =>
        {
            const bars = play(`set({ meter: '${meter}' }); const l = line('Dm7 G7 | Cmaj7 | F#m7b5 B7');
                forever(() => bar(fillBar({ x1: 3, x2: 4, x3: 2, x5: 1, z1: 1, '(3x2xx': 1 }), l))`, 40);
            [].concat(...bars).filter(n => n.onBeat).forEach(({ tone: t, chord }) =>
            {
                known[chord] = known[chord] || chordTones(chord);
                expect(known[chord]).toContain((t + 120) % 12);
            });
        });
    });

    it('leads into chord notes by a step, also over the bar line', () =>
    {
        const bars = play("const l = line(() => randomChord(), { approach: 1, chromatic: 1 }); forever(() => bar('x2x x2x x2x x2x', l))");
        const notes = [].concat(...bars);
        notes.slice(0, -1).forEach((n, i) => n.onBeat || expect(Math.abs(notes[i + 1].tone - n.tone)).toBe(1));
        const steps = [].concat(...play("const l = line(chordsIn('C'), { approach: 1, chromatic: 0 }); forever(() => bar('x2x x2x x2x x2x', l))"));
        steps.slice(0, -1).forEach((n, i) => n.onBeat || expect([1, 2]).toContain(Math.abs(steps[i + 1].tone - n.tone)));
        expect(steps.every(n => !/[_^]/.test(n.note))).toBe(true);
    });

    it('stays in its range, without big leaps or repeated notes on the beats', () =>
    {
        const notes = [].concat(...play("const l = line(() => randomChord(), { range: \"C c'\" }); forever(() => bar(fillBar('x4 x2x xxxx'), l))"));
        notes.forEach(n => expect(n.tone >= 0 && n.tone <= 24).toBe(true));
        notes.slice(1).forEach((n, i) => expect(Math.abs(n.tone - notes[i].tone)).toBeLessThanOrEqual(12));
    });

    it('writes chord names where they change, over a note', () =>
    {
        const written = code => repetitions(code)[0].items.map(i => i.kind === 'chord' ? 'CDEFGAB'[i.degree % 7]
            : i.kind === 'note' ? 16 / i.denominator * (i.dots ? 1.5 : 1) + (i.tied ? '-' : '') : i.kind[0]).join(' ');
        expect(written("bar('x4 x4 x4 x4', 'D', { chord: 'Dm7 G7' })")).toBe('D 4 4 G 4 4 b');
        expect(written("bar('x16', line('Dm7 G7 | C'))")).toBe('D 8- G 8 b');
        expect(written("bar('z4 x12', line('Dm7'))")).toBe('D r 12 b');
    });

    [
        ["chords('Hm')", 'Unknown chord "Hm"'],
        ["line('Dm7', { rnage: 'C c' })", 'Unknown option "rnage"'],
        ["line('Dm7', { range: 'C G' })", 'at least an octave'],
        ['line(3)', 'line needs chords'],
        ["randomChord('foo')", 'Unknown type of chord "foo"'],
        ["chordsIn('H')", 'Expected a key'],
        ["bar('x16', line('C D E F G | C'))", '5 chords do not fit'],
        ["bar('x16', line(() => 3))", 'Expected a chord'],
    ].forEach(([code, message]) =>
        it(`explains what is wrong in ${code}`, () => expect(run(code).error.message).toContain(message)));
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
        const runner = new ScriptRunner('', onReady, onError, () => worker);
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
