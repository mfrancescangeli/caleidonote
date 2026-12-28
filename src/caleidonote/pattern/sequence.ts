import { Key, Mode, Order, Setting } from './types';

export type Random = () => number;

// The value of every setting for one repetition of the lick
export type Step = { key: Key, mode: Mode, move: number, transpose: number };

// Repeats a list of values in a given order, one full cycle at a time
class Cycler<T>
{
    private values: T[];
    private order: Order;
    private random: Random;
    private last: T | undefined;

    constructor(values: T[], order: Order, random: Random)
    {
        this.values = values;
        this.order = order;
        this.random = random;
    }

    nextCycle = (): T[] =>
    {
        const cycle = this.arrange();
        this.last = cycle[cycle.length - 1];
        return cycle;
    }

    private arrange = (): T[] =>
    {
        const values = this.values;
        switch (this.order)
        {
            case 'forward':
                return values;
            case 'pingpong':
                // both ends are left out on the way back, so they don't play twice
                return values.concat(values.slice(1, -1).reverse());
            case 'random':
                return values.map(() => values[this.pick(values.length)]);
            case 'shuffle':
                return this.shuffle();
        }
    }

    private shuffle = (): T[] =>
    {
        const result = this.values.slice();
        for (let i = result.length - 1; i > 0; --i)
        {
            const j = this.pick(i + 1);
            [result[i], result[j]] = [result[j], result[i]];
        }
        // don't start with the value that ended the previous cycle
        if (result.length > 1 && result[0] === this.last)
        {
            const j = 1 + this.pick(result.length - 1);
            [result[0], result[j]] = [result[j], result[0]];
        }
        return result;
    }

    private pick = (count: number): number => Math.floor(this.random() * count);
}

function toSteps(setting: Setting): Partial<Step>[]
{
    switch (setting.name)
    {
        case 'key': return setting.values.map(key => ({ key }));
        case 'mode': return setting.values.map(mode => ({ mode }));
        case 'move': return setting.values.map(move => ({ move }));
        case 'transpose': return setting.values.map(transpose => ({ transpose }));
    }
}

// Settings that change together. The longest decides the length and the others repeat to fill it.
function nextGroupCycle(cyclers: Cycler<Partial<Step>>[]): Partial<Step>[]
{
    const first = cyclers.map(c => c.nextCycle());
    const length = Math.max(...first.map(cycle => cycle.length));
    const cycles = first.map((cycle, i) =>
    {
        let filled = cycle;
        while (filled.length < length)
        {
            filled = filled.concat(cyclers[i].nextCycle());
        }
        return filled;
    });

    const result: Partial<Step>[] = [];
    for (let i = 0; i < length; ++i)
    {
        result.push(Object.assign({}, ...cycles.map(cycle => cycle[i])));
    }
    return result;
}

function* nest(groups: Cycler<Partial<Step>>[][], depth: number, outer: Step): Generator<Step>
{
    if (depth === groups.length)
    {
        yield outer;
        return;
    }
    for (const values of nextGroupCycle(groups[depth]))
    {
        yield* nest(groups, depth + 1, { ...outer, ...values });
    }
}

// Endless. Groups work like nested loops, the last one changing fastest.
export function* generateSteps(groups: Setting[][], initial: Step, random: Random): Generator<Step>
{
    const cyclers = groups.map(group => group.map(s => new Cycler(toSteps(s), s.order, random)));
    while (true)
    {
        yield* nest(cyclers, 0, initial);
    }
}
