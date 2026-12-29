import PainterNote from './PainterNote';
import PatternGenerator from './PatternGenerator';
import { parsePattern } from './pattern/parsePattern';
import { chordTypes } from './pattern/music';
import { swings } from './jazz';
import { voicing } from './voicing';

const painterOf = text => new PainterNote(new PatternGenerator(parsePattern(text).pattern, () => 0));
const play = (text, until, swing = swings[0]) => painterOf(text).chordsBetween(-Infinity, until - 0.01, swing);
const show = chords => chords.map(c => `${c.tones[0]}@${+c.time.toFixed(2)}+${+c.duration.toFixed(2)}`).join(' ');

it('has the right notes', () =>
{
    // C under E G B, and D under F A C
    expect(voicing({ root: 0, type: chordTypes.maj7 })).toEqual([-12, -5, -1, 4]);
    expect(voicing({ root: 14, type: chordTypes.m7 })).toEqual([-10, -7, -3, 0]);
});

it('keeps every chord in the same place', () =>
{
    Object.keys(chordTypes).forEach(name =>
    {
        for (let root = -12; root < 24; ++root)
        {
            const [bass, ...others] = voicing({ root, type: chordTypes[name] });
            expect(((bass - root) % 12 + 12) % 12).toBe(0);
            expect(bass).toBeGreaterThanOrEqual(-17);
            expect(bass).toBeLessThan(-5);
            expect(others.length).toBeGreaterThan(1);
            others.forEach(tone => { expect(tone).toBeGreaterThanOrEqual(-7); expect(tone).toBeLessThan(5); });
        }
    });
});

it('plays chords until the next one, and again in every bar', () =>
{
    expect(show(play('"Dm7" C4 D4 "G7" E4 F4 | "C" C8 C8 | D8 D8 |', 12))).toBe('-10@0+2 -17@2+2 -12@4+4 -12@8+4');
});

it('follows the key, and has no chords if none are written', () =>
{
    expect(show(play('key: C D\n"C" C4', 2))).toBe('-12@0+1 -10@1+1');
    expect(play('C4 D4 |', 8)).toEqual([]);
});

it('swings with the notes', () =>
{
    expect(show(play('"C" C2 "F" D2 E2 F2', 1.99, swings[3]))).toBe('-12@0+0.67 -7@0.67+1.33');
});

it('gives every chord once, frame after frame', () =>
{
    const painter = painterOf('"Dm7" C4 D4 "G7" E4 F4 | C8 C8 |');
    const found = [];
    let last = -Infinity;
    for (let time = painter.startAt(140); time < 80; time += 0.03)
    {
        painter.positionAt(time);
        found.push(...painter.chordsBetween(last, time + 0.2, swings[2]));
        last = time + 0.2;
    }
    // at 0, 2 and 4 of every 8
    expect(found.filter(c => c.time < 79.9).map(c => c.time)).toEqual([...Array(30)].map((_, i) => Math.floor(i / 3) * 8 + i % 3 * 2));
    expect(new Set(found.map(c => c.duration))).toEqual(new Set([2, 4]));
});

it('moves for a transposing instrument, and stays low', () =>
{
    const chords = semitones => painterOf('"C" C4').chordsBetween(-Infinity, 0.9, swings[0], semitones)[0].tones;
    // Bb D F, and Eb G Bb
    expect(chords(-2)).toEqual([-14, -7, 2]);
    expect(chords(-9)).toEqual([-9, -5, -2]);
});
