import { Tuplet } from './pattern/types';

// All in staff spaces
const semiquaver = 3;
const narrowest = 2.4;
// a note twice as long gets this much more room, not twice as much, as in printed music
const growth = 1.35;

// The real length of a tuplet note compared to the written one, as in ABC: 3 in the time of 2, and so on
function tupletRatio(size: number): number
{
    if (size === 2)
    {
        return 3/2;
    }
    if (size === 4 || size === 8)
    {
        return 3/4;
    }
    return Math.pow(2, Math.floor(Math.log2(size))) / size;
}

// Distance from a note or rest to the next one
export function noteSpacing(denominator: number, dots: number, tuplet: Tuplet | null = null): number
{
    const semiquavers = 16 / denominator * (2 - Math.pow(2, -dots)) * (tuplet ? tupletRatio(tuplet.size) : 1);
    return Math.max(narrowest, semiquaver * Math.pow(growth, Math.log2(semiquavers)));
}
