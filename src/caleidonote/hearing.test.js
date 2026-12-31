import { findPitch, frequencyOf, halve, loudness, toneOf } from './pitch';
import NoteTracker, { Room } from './NoteTracker';

const rate = 48000;
const size = 2048;
// the first one is the fundamental
const pure = [1];
const reed = [1, 0.8, 0.7, 0.5, 0.4, 0.3, 0.2];
const weakFundamental = [0.15, 1, 0.7, 0.5, 0.3];

const hum = (tone, partials, length = size, sampleRate = rate) => Float32Array.from({ length }, (_, i) =>
    partials.reduce((sum, level, n) => sum + 0.1 * level * Math.sin(2 * Math.PI * (n + 1) * frequencyOf(tone) * i / sampleRate + n), 0));
// the same every time
function noise(length, level)
{
    let seed = 1;
    return Float32Array.from({ length }, () =>
    {
        seed = seed * 16807 % 2147483647;
        return (seed / 2147483647 * 2 - 1) * level;
    });
}
const add = (a, b) => a.map((sample, i) => sample + b[i]);
const find = samples => findPitch(samples, rate, frequencyOf(-22), frequencyOf(38));

describe('pitch', () =>
{
    it('is found for every note, with any sound', () =>
    {
        [pure, reed, weakFundamental].forEach(partials =>
        {
            for (let tone = -21; tone <= 36; ++tone)
            {
                const { frequency, clarity } = find(hum(tone, partials));
                expect(Math.abs(toneOf(frequency) - tone)).toBeLessThan(0.1);
                expect(clarity).toBeGreaterThan(0.95);
            }
        });
    });

    it('is found for the notes of a bass', () =>
    {
        for (let tone = -33; tone <= 0; ++tone)
        {
            const { frequency } = findPitch(halve(hum(tone, reed, 4096)), rate / 2, frequencyOf(-34), frequencyOf(38));
            expect(Math.abs(toneOf(frequency) - tone)).toBeLessThan(0.1);
        }
    });

    it('tells how far from the note it is', () =>
    {
        expect(toneOf(find(hum(9.3, reed)).frequency)).toBeCloseTo(9.3, 1);
    });

    it('is found with some noise around', () =>
    {
        const { frequency, clarity } = find(add(hum(7, reed), noise(size, 0.05)));
        expect(toneOf(frequency)).toBeCloseTo(7, 1);
        expect(clarity).toBeGreaterThan(0.9);
    });

    it('is not clear in noise, chords and silence', () =>
    {
        const clarity = samples => (find(samples) || { clarity: 0 }).clarity;
        expect(clarity(noise(size, 0.2))).toBeLessThan(0.6);
        expect(clarity([0, 3, 7, 10].map(tone => hum(tone, reed)).reduce(add))).toBeLessThan(0.9);
        expect(clarity(new Float32Array(size))).toBe(0);
    });
});

describe('notes', () =>
{
    // readings: [tone, loudness, how many frames]
    const hear = readings =>
    {
        const tracker = new NoteTracker();
        const found = [];
        let time = 0;
        readings.forEach(([tone, level, frames]) =>
        {
            for (let i = 0; i < frames; ++i)
            {
                const note = tracker.hear({ tone, loudness: level }, time += 1/60);
                note && found.push(note.tone);
            }
        });
        return { found, tracker };
    };

    it('start and end', () =>
    {
        const { found, tracker } = hear([[null, 0.001, 10], [4.1, 0.1, 20], [7.05, 0.1, 20]]);
        expect(found).toEqual([4, 7]);
        expect(tracker.current.tone).toBe(7);
        expect(hear([[4, 0.1, 20], [null, 0.001, 10]]).tracker.current).toBe(null);
    });

    it('do not change with vibrato, short mistakes and gaps', () =>
    {
        expect(hear([[4, 0.1, 10], [4.55, 0.1, 5], [3.5, 0.1, 5], [16, 0.1, 2], [4, 0.1, 5], [null, 0.1, 3], [4, 0.1, 5]]).found).toEqual([4]);
    });

    it('can be repeated', () =>
    {
        expect(hear([[4, 0.1, 10], [4, 0.04, 3], [4, 0.1, 10]]).found).toEqual([4, 4]);
        expect(hear([[4, 0.1, 10], [null, 0.001, 8], [4, 0.1, 10]]).found).toEqual([4, 4]);
    });

    it('can grow and fade without being repeated', () =>
    {
        const swell = Array.from({ length: 60 }, (_, i) => [4, 0.01 + 0.2 * Math.sin(Math.PI * i / 60), 1]);
        expect(hear(swell).found).toEqual([4]);
    });

    it('are not made of the noise of the room', () =>
    {
        expect(hear([[4, 0, 60]]).found).toEqual([]);
    });
});

describe('the room', () =>
{
    // [loudness, isClear, how many times], and the last answer of each
    const listen = sounds =>
    {
        const room = new Room();
        return sounds.map(([loudness, isClear, times]) => Array.from({ length: times }, () => room.isSound(loudness, isClear)).pop());
    };

    it('does not hide quiet notes', () =>
    {
        expect(listen([[0.0003, false, 50], [0.0012, true, 200], [0.0003, false, 50]])).toEqual([false, true, false]);
    });

    it('can be noisy, or hum', () =>
    {
        expect(listen([[0.005, false, 50], [0.02, true, 50]])).toEqual([false, true]);
        expect(listen([[0.003, true, 100], [0.01, true, 50], [0.003, true, 100]])).toEqual([false, true, false]);
    });

    it('is known again after starting in the middle of a note, or a silence', () =>
    {
        expect(listen([[0, false, 30], [0.05, true, 50], [0.0005, false, 5], [0.05, true, 50]])).toEqual([false, false, false, true]);
    });

    it('can be hidden by the microphone', () =>
    {
        expect(listen([[0, false, 100], [0.01, false, 2], [0.02, true, 30], [0, false, 20], [0.005, true, 20]])).toEqual([false, true, true, false, true]);
    });

    it('can become noisier', () =>
    {
        expect(listen([[0.0005, false, 50], [0.004, false, 20], [0.004, false, 1500], [0.02, true, 10]])).toEqual([false, true, false, true]);
    });
});

it('hears a quick line as it is played', () =>
{
    // semiquavers at 120, each with its attack and decay
    const line = [0, 2, 4, 5, 7, 9, 11, 12, 11, 7, 4, 4, 0, -3, 1, 2];
    const length = rate / 8;
    const sound = new Float32Array(length * line.length);
    line.forEach((tone, n) => hum(tone, reed, length).forEach((sample, i) =>
    {
        sound[n * length + i] = sample * Math.min(1, i / 500) * Math.exp(-i / 4000) + (i < 300 ? Math.sin(i * i) * 0.03 : 0);
    }));
    const tracker = new NoteTracker();
    const found = [];
    for (let end = size; end <= sound.length; end += rate / 60)
    {
        const samples = sound.slice(end - size, end);
        const pitch = find(samples);
        const note = tracker.hear({ tone: pitch && pitch.clarity >= 0.7 ? toneOf(pitch.frequency) : null, loudness: loudness(samples) }, end / rate);
        note && found.push(note.tone);
    }
    expect(found).toEqual(line);
});
