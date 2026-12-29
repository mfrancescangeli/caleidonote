import { Tuplet } from './pattern/types';

// All in staff spaces
const semiquaver = 3;
const narrowest = 2.4;
// a note twice as long gets this much more room. In printed music it is less, but here the score slides
// in time, and would have to change speed a lot; with 2 it never would, but long notes would take the whole screen
const growth = 1.7;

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

// In crotchets
export function duration(denominator: number, dots: number, tuplet: Tuplet | null = null): number
{
    return 4 / denominator * (2 - Math.pow(2, -dots)) * (tuplet ? tupletRatio(tuplet.size) : 1);
}

// Distance from a note or rest to the next one
export function noteSpacing(denominator: number, dots: number, tuplet: Tuplet | null = null): number
{
    return Math.max(narrowest, semiquaver * Math.pow(growth, Math.log2(4 * duration(denominator, dots, tuplet))));
}
