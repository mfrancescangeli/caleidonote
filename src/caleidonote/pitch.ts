// Finds the note in a short piece of sound, played by one instrument at a time. It looks for how long the wave takes
// to repeat itself, with the McLeod method: P. McLeod, G. Wyvill, "A smarter way to find pitch" (2005).

// frequency: in Hz. clarity: how well the wave repeats itself, up to 1. Noise and chords are not clear
export type Pitch = { frequency: number, clarity: number };

const middleC = 261.6256;

// The wave also repeats itself after two or more periods, and there it can be a little clearer by chance.
// The first time that is nearly as clear as the best one is the right one
const nearlyBest = 0.88;

// In semitones above middle C, with decimals
export const toneOf = (frequency: number): number => 12 * Math.log2(frequency / middleC);
export const frequencyOf = (tone: number): number => middleC * Math.pow(2, tone / 12);

export function loudness(samples: Float32Array): number
{
    let sum = 0;
    for (let i = 0; i < samples.length; ++i)
    {
        sum += samples[i] * samples[i];
    }
    return Math.sqrt(sum / samples.length);
}

// Half of the samples, to be quicker
export function halve(samples: Float32Array): Float32Array
{
    const half = new Float32Array(Math.floor(samples.length / 2));
    for (let i = 0; i < half.length; ++i)
    {
        half[i] = (samples[2*i] + samples[2*i + 1]) / 2;
    }
    return half;
}

// How alike the sound and itself later are: 1 if they are the same, -1 if opposite. lag: in samples
function likeness(samples: Float32Array, mean: number, lag: number): number
{
    let product = 0;
    let power = 0;
    for (let i = 0; i + lag < samples.length; ++i)
    {
        const a = samples[i] - mean;
        const b = samples[i + lag] - mean;
        product += a * b;
        power += a * a + b * b;
    }
    return power > 0 ? 2 * product / power : 0;
}

type Top = { lag: number, height: number };

// Between samples: the top of the parabola through three of them, the second one at lag
function topOf(before: number, middle: number, after: number, lag: number): Top
{
    const bend = before - 2 * middle + after;
    const shift = bend < 0 ? (before - after) / (2 * bend) : 0;
    return { lag: lag + shift, height: middle - (before - after) * shift / 4 };
}

// The top of each hill, after the first one that is at 0
function hills(alike: Float32Array): Top[]
{
    const tops: Top[] = [];
    const last = alike.length - 1;
    let lag = 1;
    while (lag < last && alike[lag] > 0)
    {
        ++lag;
    }
    let isNew = true;
    for (; lag < last; ++lag)
    {
        if (alike[lag] <= 0)
        {
            isNew = true;
        }
        else if (alike[lag] > alike[lag - 1] && alike[lag] >= alike[lag + 1])
        {
            const top = topOf(alike[lag - 1], alike[lag], alike[lag + 1], lag);
            if (isNew)
            {
                tops.push(top);
                isNew = false;
            }
            else if (top.height > tops[tops.length - 1].height)
            {
                tops[tops.length - 1] = top;
            }
        }
    }
    return tops;
}

// lowest, highest: in Hz. There must be at least two periods of the lowest one. null if nothing repeats
export function findPitch(samples: Float32Array, sampleRate: number, lowest: number, highest: number): Pitch | null
{
    const mean = samples.reduce((sum, sample) => sum + sample, 0) / samples.length;

    // it looks everywhere with half of the samples, which is four times as quick, and then with all of them around there
    const half = halve(samples);
    const longest = Math.min(Math.ceil(sampleRate / 2 / lowest) + 1, Math.floor(half.length / 2));
    const alike = new Float32Array(longest + 1);
    for (let lag = 0; lag <= longest; ++lag)
    {
        alike[lag] = likeness(half, mean, lag);
    }
    const tops = hills(alike);
    if (tops.length === 0)
    {
        return null;
    }
    const best = Math.max(...tops.map(({ height }) => height));
    const near = Math.round(2 * (tops.find(({ height }) => height >= best * nearlyBest) as Top).lag);

    const around = [-3, -2, -1, 0, 1, 2, 3].map(shift => likeness(samples, mean, near + shift));
    let i = 1;
    for (let j = 2; j < around.length - 1; ++j)
    {
        i = around[j] > around[i] ? j : i;
    }
    const { lag, height } = topOf(around[i - 1], around[i], around[i + 1], near + i - 3);
    const frequency = sampleRate / lag;
    return frequency > highest ? null : { frequency, clarity: Math.min(1, height) };
}
