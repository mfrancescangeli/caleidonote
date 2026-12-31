import { Source } from './PatternGenerator';
import { NoteItem, PlayedItem, RestItem } from './pattern/types';
import { written } from './script/writeBar';
import { duration } from './spacing';

// In ticks, 16 for each crotchet: see writeBar
const ticksPerCrotchet = 16;
const barTicks = 4 * ticksPerCrotchet;
const tolerance = 0.01;

const isTimed = (item?: PlayedItem): item is NoteItem | RestItem => item !== undefined && (item.kind === 'note' || item.kind === 'rest');

// The notes that it takes for a length, the longest first
function parts(ticks: number): number[]
{
    const found: number[] = [];
    for (let left = ticks; left > 0; left -= found[found.length - 1])
    {
        let part = Math.min(left, barTicks);
        while (!written(part))
        {
            --part;
        }
        found.push(part);
    }
    return found;
}

// Music without any bar lines gets one every four crotchets. Notes that go over one are split and tied; tuplets cannot be,
// so a line that would be inside of one is left out. As soon as there is a written one, they are all left to who wrote it
export function addBars(source: Source): Source
{
    let hasOwn = false;
    // from the last bar line, or where it would be
    let at = 0;

    const barred = (items: PlayedItem[]): PlayedItem[] =>
    {
        const result: PlayedItem[] = [];
        const addLine = () => result.push({ kind: 'bar', style: '|' });
        items.forEach((item, i) =>
        {
            if (!isTimed(item))
            {
                result.push(item);
                return;
            }
            const { tuplet } = item;
            const ticks = duration(item.denominator, item.dots, tuplet) * ticksPerCrotchet;
            const end = at + ticks;
            if (end < barTicks - tolerance)
            {
                result.push(item);
                at = end;
                return;
            }

            const next = items.slice(i + 1).find(isTimed);
            const isInTuplet = !!tuplet && next !== undefined && isTimed(next) && !!next.tuplet && next.tuplet.id === tuplet.id;
            if (end < barTicks + tolerance)
            {
                result.push(item);
                if (!isInTuplet)
                {
                    addLine();
                }
                at = 0;
                return;
            }

            const before = Math.round(barTicks - at);
            const isWhole = [barTicks - at, ticks].every(one => Math.abs(one - Math.round(one)) < tolerance);
            if (tuplet || !isWhole)
            {
                result.push(item);
                at = end % barTicks;
                return;
            }
            // up to the line the shortest ones go first, so that the others start on a beat
            const pieces = [parts(before).reverse()];
            let left = Math.round(ticks) - before;
            for (; left >= barTicks; left -= barTicks)
            {
                pieces.push([barTicks]);
            }
            pieces.push(parts(left));
            const isLast = (bar: number, n: number) => pieces.slice(bar + 1).every(({ length }) => length === 0) && n === pieces[bar].length - 1;
            pieces.forEach((bar, b) =>
            {
                bar.forEach((part, n) =>
                {
                    const length = written(part) as { denominator: number, dots: number };
                    result.push(item.kind === 'rest' ? { ...item, ...length } : { ...item, ...length, tied: !isLast(b, n) || item.tied });
                });
                if (b < pieces.length - 1)
                {
                    addLine();
                }
            });
            at = left;
        });
        return result;
    };

    return () =>
    {
        const repetition = source();
        hasOwn = hasOwn || (repetition !== undefined && repetition.items.some(({ kind }) => kind === 'bar'));
        return repetition === undefined || hasOwn ? repetition : { ...repetition, items: barred(repetition.items), isBarred: true };
    };
}
