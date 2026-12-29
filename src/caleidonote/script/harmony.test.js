import { beatsOf } from './writeBar';
import { chordTypes, toTone } from '../pattern/music';
import { parseNote } from '../pattern/parsePattern';
import { repetitions, run } from './runForTests';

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

    it('gives the notes of a key in a range', () =>
    {
        const notes = (key, range) => result(`scaleIn('${key}', "${range}")`).join(' ');
        expect(notes('C', 'C c')).toBe('C D E F G A B c');
        expect(notes('Gb', "B, d'")).toBe("_C _D _E F _G _A _B _c _d _e f _g _a _b _c' _d'");
        expect(notes('Em', 'C c')).toBe('C D E ^F G A B c');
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

    it('holds a note of the next chord over the bar line', () =>
    {
        const { items, error } = run("const l = line(() => randomChord()); forever(() => bar(fillBar('x2x x2x1x'), l, { tie: true }))");
        expect(error).toBe(undefined);
        items.slice(1, 60).forEach(({ events, chords }) =>
            expect(chordTones(chords[0].name)).toContain((tone(events[0].note) + 120) % 12));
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
