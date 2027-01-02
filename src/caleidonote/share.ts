import { builtIn, findExerciseById, Group, Library, newId, SavedExercise } from './library';

// Groups and exercises as they are given to somebody else, in a link or in a file. They have no ids, since the other
// library has its own: the exercises of a group are positions in the list
export type Shared = { exercises: { name: string, text: string }[], groups: { name: string, exercises: number[] }[] };

const version = 1;
const mostItems = 5000;
const longestName = 200;
const longestText = 100000;
// In bytes, when it is not compressed any more: a small link could be made to fill the memory
const largest = 20000000;
// In the address, before the data. What is after # is not sent to the server
const packed = '#share=z';
const plain = '#share=p';

// ---- Giving

// loose: also these exercises, which may be in none of the groups
export function pack(library: Library, groups: Group[], loose: SavedExercise[] = []): Shared
{
    const ids = groups.reduce((all, { exercises }) => all.concat(exercises), [] as string[]).concat(loose.map(({ id }) => id))
        .filter((id, i, all) => all.indexOf(id) === i && findExerciseById(library, id) !== undefined);
    return {
        exercises: ids.map(id =>
        {
            const { name, text } = findExerciseById(library, id)!;
            return { name, text };
        }),
        groups: groups.map(({ name, exercises }) => ({ name, exercises: exercises.map(id => ids.indexOf(id)).filter(i => i >= 0) }))
    };
}

export const toJson = (shared: Shared, indent?: number): string => JSON.stringify({ caleidonote: version, ...shared }, null, indent);

// ---- Receiving

const damaged = 'This is not a Caleidonote file or link, or a part of it is missing';

// It comes from somebody else, so nothing is taken for granted. Throws if it cannot be used
export function fromJson(json: string): Shared
{
    let value: any;
    try
    {
        value = JSON.parse(json);
    }
    catch (e)
    {
        throw new Error(damaged);
    }
    if (!value || typeof value.caleidonote !== 'number' || !Array.isArray(value.exercises) || !Array.isArray(value.groups))
    {
        throw new Error(damaged);
    }
    if (value.caleidonote > version)
    {
        throw new Error('This was made with a newer version of Caleidonote. Reload the page and try again');
    }
    if (value.exercises.length > mostItems || value.groups.length > mostItems)
    {
        throw new Error('There are too many exercises in it');
    }
    const readName = (name: unknown): string =>
    {
        const clean = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, longestName) : '';
        if (!clean)
        {
            throw new Error(damaged);
        }
        return clean;
    };
    const exercises = value.exercises.map((e: any) =>
    {
        if (!e || typeof e.text !== 'string' || e.text.length > longestText)
        {
            throw new Error(damaged);
        }
        return { name: readName(e.name), text: e.text };
    });
    const groups = value.groups.map((g: any) =>
    {
        if (!g || !Array.isArray(g.exercises) || !g.exercises.every((i: unknown) => Number.isInteger(i as number) && exercises[i as number]))
        {
            throw new Error(damaged);
        }
        return { name: readName(g.name), exercises: g.exercises.filter((n: number, i: number, all: number[]) => all.indexOf(n) === i) };
    });
    if (exercises.length === 0)
    {
        throw new Error('There are no exercises in it');
    }
    return { exercises, groups };
}

// isNew: it is not in the library yet. wanted: its name, if somebody else has it there
export type Received = { id: string, name: string, text: string, isNew: boolean, wanted: string | null };

// The library with what was received. Nothing that is there changes: what has the same name and is different gets a
// number after the name, and what is the same is not added again
export function merge(library: Library, shared: Shared): { library: Library, received: Received[], groups: { id: string, isNew: boolean, name: string }[] }
{
    const isSameName = (name: string, wanted: string) => name === wanted || (name.startsWith(`${wanted} (`) && /^\(\d+\)$/.test(name.slice(wanted.length + 1)));
    const free = (wanted: string, used: string[]) =>
    {
        let name = wanted;
        for (let n = 2; used.includes(name); ++n)
        {
            name = `${wanted} (${n})`;
        }
        return name;
    };
    const exercises = library.exercises.slice();
    const received = shared.exercises.map(({ name: wanted, text }): Received =>
    {
        const same = exercises.concat(builtIn.exercises).find(e => e.text === text && isSameName(e.name, wanted));
        if (same)
        {
            return { ...same, isNew: false, wanted: null };
        }
        const exercise = { id: newId(), name: free(wanted, exercises.map(({ name }) => name)), text };
        exercises.push(exercise);
        return { ...exercise, isNew: true, wanted: exercise.name === wanted ? null : wanted };
    });
    const added: Group[] = [];
    const groups = shared.groups.map(({ name: wanted, exercises: places }) =>
    {
        const ids = places.map(i => received[i].id).filter((id, i, all) => all.indexOf(id) === i);
        const all = library.groups.concat(added);
        const same = all.concat(builtIn.groups).find(g => isSameName(g.name, wanted) && g.exercises.join('\n') === ids.join('\n'));
        if (same)
        {
            return { id: same.id, name: same.name, isNew: false };
        }
        const group = { id: newId(), name: free(wanted, all.map(({ name }) => name)), exercises: ids };
        added.push(group);
        return { id: group.id, name: group.name, isNew: true };
    });
    return { library: { exercises, groups: added.concat(library.groups) }, received, groups };
}

// ---- Links

const toBase64 = (bytes: Uint8Array): string =>
{
    let text = '';
    bytes.forEach(byte => { text += String.fromCharCode(byte); });
    return window.btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromBase64 = (text: string): Uint8Array =>
    Uint8Array.from(window.atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function through(stream: any, bytes: Uint8Array): Promise<Uint8Array>
{
    const writer = stream.writable.getWriter();
    // what goes wrong is thrown while reading, too
    writer.write(bytes).catch(() => {});
    writer.close().catch(() => {});
    const reader = stream.readable.getReader();
    const parts: Uint8Array[] = [];
    let length = 0;
    for (let { done, value } = await reader.read(); !done; { done, value } = await reader.read())
    {
        parts.push(value);
        length += value.length;
        if (length > largest)
        {
            reader.cancel();
            throw new Error('too long');
        }
    }
    const all = new Uint8Array(length);
    let at = 0;
    parts.forEach(part => { all.set(part, at); at += part.length; });
    return all;
}

export async function toHash(shared: Shared): Promise<string>
{
    const bytes = new TextEncoder().encode(toJson(shared));
    const { CompressionStream } = window as any;
    try
    {
        return packed + toBase64(await through(new CompressionStream('deflate-raw'), bytes));
    }
    catch (e)
    {
        // an older browser
        return plain + toBase64(bytes);
    }
}

export const isShareHash = (hash: string): boolean => hash.startsWith('#share=');

// Throws if it cannot be used
export async function fromHash(hash: string): Promise<Shared>
{
    const isPacked = hash.startsWith(packed);
    const { DecompressionStream } = window as any;
    if (isPacked && !DecompressionStream)
    {
        throw new Error('This browser is too old to open the link. Ask for a file instead');
    }
    let json: string;
    try
    {
        const bytes = fromBase64(hash.slice(packed.length));
        json = new TextDecoder().decode(isPacked ? await through(new DecompressionStream('deflate-raw'), bytes) : bytes);
    }
    catch (e)
    {
        throw new Error('This link is not complete. Ask for a file instead, or for the link again');
    }
    return fromJson(json);
}

// ---- Files

export const fileName = (name: string): string =>
    `${name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'exercises'}.caleidonote.json`;

export function saveFile(name: string, shared: Shared): void
{
    const url = URL.createObjectURL(new Blob([toJson(shared, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName(name);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export const readFile = (file: File): Promise<Shared> => new Promise((resolve, reject) =>
{
    if (file.size > largest)
    {
        reject(new Error(damaged));
        return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('This file could not be read'));
    reader.onload = () =>
    {
        try
        {
            resolve(fromJson(String(reader.result).replace(/^\uFEFF/, '')));
        }
        catch (e)
        {
            reject(e);
        }
    };
    reader.readAsText(file);
});
