import { TextDecoder, TextEncoder } from 'util';
import { builtIn } from './library';
import { fileName, fromHash, fromJson, merge, pack, toHash, toJson } from './share';
import { run } from './script/runForTests';

Object.assign(window, { TextDecoder, TextEncoder });

const exercise = (id, name = id, text = 'C') => ({ id, name, text });
const empty = { exercises: [], groups: [] };
const mine = { exercises: [exercise('a', 'Ünï 🎵'), exercise('b', 'B', 'D'), exercise('c', 'Alone', 'E')],
    groups: [{ id: 'g', name: 'G', exercises: ['b', 'a'] }, { id: 'h', name: 'H', exercises: ['a', builtIn.exercises[0].id] }] };
const names = library => library.exercises.map(({ name }) => name);

it('gives groups in their order, with each exercise once and without ids', () =>
{
    const shared = pack(mine, mine.groups, mine.exercises);
    expect(shared.exercises.map(({ name }) => name)).toEqual(['B', 'Ünï 🎵', builtIn.exercises[0].name, 'Alone']);
    expect(shared.groups).toEqual([{ name: 'G', exercises: [0, 1] }, { name: 'H', exercises: [1, 2] }]);
    expect(Object.keys(shared.exercises[0])).toEqual(['name', 'text']);
});

it('comes back the same from a link and a file', async () =>
{
    const shared = pack(mine, mine.groups);
    expect(fromJson(toJson(shared, 2))).toEqual(shared);
    const hash = await toHash(shared);
    expect(hash).toMatch(/^#share=p[\w-]+$/);
    expect(await fromHash(hash)).toEqual(shared);
    await expect(fromHash(hash.slice(0, -9))).rejects.toThrow();
    await expect(fromHash('#share=p***')).rejects.toThrow('not complete');
});

it('refuses what is damaged or not its own', () =>
{
    const ok = { caleidonote: 1, exercises: [{ name: 'a', text: 'C' }], groups: [] };
    expect(fromJson(JSON.stringify(ok)).exercises).toHaveLength(1);
    [{ exercises: [] }, { exercises: [{ name: 'a' }] }, { exercises: [{ name: ' ', text: 'C' }] }, { exercises: [null] }, { groups: [{ name: 'g', exercises: [1] }] },
        { groups: [{ name: 'g', exercises: ['0'] }] }, { groups: [{ name: 'g', exercises: ['length'] }] }, { groups: 3 }, { caleidonote: 'x' }]
        .forEach(change => expect(() => fromJson(JSON.stringify({ ...ok, ...change }))).toThrow());
    expect(() => fromJson(JSON.stringify({ ...ok, caleidonote: 2 }))).toThrow('newer');
    ['', '[]', 'null', '{"a": 1}'].forEach(json => expect(() => fromJson(json)).toThrow('not a Caleidonote'));
});

it('adds to an empty library, and nothing the second time', () =>
{
    const shared = pack(mine, mine.groups, mine.exercises);
    const first = merge(empty, shared);
    // built-in ones are there already
    expect(names(first.library)).toEqual(['B', 'Ünï 🎵', 'Alone']);
    expect(first.library.groups.map(({ name, exercises }) => [name, exercises.length])).toEqual([['G', 2], ['H', 2]]);
    const again = merge(first.library, shared);
    expect(again.library).toEqual(first.library);
    expect(again.groups.concat(again.received).some(({ isNew }) => isNew)).toBe(false);
});

it('never changes what is there', () =>
{
    const changed = { exercises: [{ name: 'B', text: 'changed' }], groups: [{ name: 'G', exercises: [0] }] };
    const once = merge(mine, changed);
    expect(once.library.exercises.slice(0, 3)).toEqual(mine.exercises);
    expect(once.library.groups.slice(1)).toEqual(mine.groups);
    expect(once.received[0]).toMatchObject({ name: 'B (2)', wanted: 'B', isNew: true });
    expect(once.library.groups[0].name).toBe('G (2)');
    // it knows the one with the number, too
    expect(merge(once.library, changed).library).toEqual(once.library);
});

it('names files safely', () =>
{
    expect([fileName('Diminished scale'), fileName('../a\\b:c'), fileName('***')])
        .toEqual(['Diminished-scale.caleidonote.json', 'a-b-c.caleidonote.json', 'exercises.caleidonote.json']);
});

it('does not give the loader to scripts', () =>
{
    expect(run('play(typeof importScripts === "undefined" ? "C" : "D")').items[0].text).toBe('C');
});
