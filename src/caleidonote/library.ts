import { codeExamples, diminishedExamples, examples, exerciseExamples, loadPatterns, NamedPattern } from './savedPatterns';

// The exercises that can be opened, and the groups they are in. An exercise can be in several groups, in the order to
// practise them. The text has everything else: see piece.ts.
// An id never changes, whatever the name: it is what groups and drafts refer to
export type SavedExercise = { id: string, name: string, text: string };
export type Group = { id: string, name: string, exercises: string[] };
export type Library = { exercises: SavedExercise[], groups: Group[] };
// Texts that were changed and not saved, by the id of their exercise. Ids that no exercise has are new ones
export type Drafts = { [id: string]: string };

const libraryKey = 'caleidonote.library';
const draftsKey = 'caleidonote.drafts';
export const firstGroupName = 'My patterns';

export const newId = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---- What comes with the app, which cannot be changed

// The id comes from the name, so an exercise that gets another name is another exercise
function builtInGroup(name: string, patterns: NamedPattern[]): { group: Group, exercises: SavedExercise[] }
{
    const toId = (text: string) => `builtin/${text.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const exercises = patterns.map(({ name, text }) => ({ id: toId(name), name, text }));
    return { group: { id: toId(`group ${name}`), name, exercises: exercises.map(({ id }) => id) }, exercises };
}

const builtInGroups = [
    builtInGroup('First steps', exerciseExamples),
    builtInGroup('Diminished scale', diminishedExamples),
    builtInGroup('Examples of patterns', examples),
    builtInGroup('Examples with code', codeExamples),
];
export const builtIn: Library =
{
    exercises: ([] as SavedExercise[]).concat(...builtInGroups.map(({ exercises }) => exercises)),
    groups: builtInGroups.map(({ group }) => group)
};

// ---- Storage

const isText = (value: unknown) => typeof value === 'string';
const isExercise = (e: any): e is SavedExercise => !!e && isText(e.id) && isText(e.name) && isText(e.text);
const isGroup = (g: any): g is Group => !!g && isText(g.id) && isText(g.name) && Array.isArray(g.exercises);

function read(key: string): any
{
    try
    {
        return JSON.parse(window.localStorage.getItem(key) || 'null');
    }
    catch (e)
    {
        // storage is blocked or its content is damaged
        return null;
    }
}

// Before there were groups, patterns were saved in a list. They stay there too, and are only read until something is saved here
function fromList(): Library
{
    const exercises = loadPatterns().map(({ name, text }) => ({ id: `list/${name}`, name, text }));
    return { exercises, groups: exercises.length === 0 ? []
        : [{ id: 'list', name: firstGroupName, exercises: exercises.map(({ id }) => id) }] };
}

export function loadLibrary(): Library
{
    const stored = read(libraryKey);
    if (!stored || !Array.isArray(stored.exercises) || !Array.isArray(stored.groups))
    {
        return fromList();
    }
    const exercises: SavedExercise[] = stored.exercises.filter(isExercise);
    const isKnown = (id: string) => exercises.concat(builtIn.exercises).some(e => e.id === id);
    return { exercises, groups: stored.groups.filter(isGroup).map((g: Group) => ({ ...g, exercises: g.exercises.filter(isKnown) })) };
}

// Reads it again first, since another tab may have changed it. Throws if the browser refuses to store it
export function changeLibrary(change: (library: Library) => Library): Library
{
    const library = change(loadLibrary());
    window.localStorage.setItem(libraryKey, JSON.stringify(library));
    return library;
}

export function loadDrafts(): Drafts
{
    const stored = read(draftsKey);
    const drafts: Drafts = {};
    Object.keys(stored && typeof stored === 'object' ? stored : {}).filter(id => isText(stored[id])).forEach(id => drafts[id] = stored[id]);
    return drafts;
}

// text: null when there is nothing to keep
export function changeDraft(id: string, text: string | null): Drafts
{
    const drafts = loadDrafts();
    if (text === null)
    {
        delete drafts[id];
    }
    else
    {
        drafts[id] = text;
    }
    window.localStorage.setItem(draftsKey, JSON.stringify(drafts));
    return drafts;
}

// ---- Looking for something

export const withBuiltIn = ({ exercises, groups }: Library): Library =>
    ({ exercises: exercises.concat(builtIn.exercises), groups: groups.concat(builtIn.groups) });

export const findExerciseById = (library: Library, id: string) => withBuiltIn(library).exercises.find(e => e.id === id);
export const findGroup = (library: Library, id: string | null) => withBuiltIn(library).groups.find(g => g.id === id);
export const groupsOf = (library: Library, id: string) => withBuiltIn(library).groups.filter(g => g.exercises.includes(id));
export const isOwn = (items: { id: string }[], id: string) => items.some(item => item.id === id);
export const withoutGroup = (library: Library) => library.exercises.filter(({ id }) => groupsOf(library, id).length === 0);

// Every word has to be somewhere: in the name, in the text, or in the name of one of its groups.
// The ones with all of them in the name come first
export function search(library: Library, query: string): Library
{
    const words = query.toLowerCase().split(/\s+/).filter(word => word);
    const has = (text: string) => words.every(word => text.toLowerCase().includes(word));
    const { exercises, groups } = withBuiltIn(library);
    const found = exercises.filter(({ id, name, text }) => has([name, text, ...groupsOf(library, id).map(g => g.name)].join('\n')));
    return {
        groups: groups.filter(({ name }) => has(name)),
        exercises: found.filter(({ name }) => has(name)).concat(found.filter(({ name }) => !has(name)))
    };
}

// ---- Changes, to be given to changeLibrary

const changeGroup = (library: Library, id: string, change: (exercises: string[]) => string[]): Library =>
    ({ ...library, groups: library.groups.map(g => g.id === id ? { ...g, exercises: change(g.exercises) } : g) });

export const addGroup = (library: Library, group: Group): Library => ({ ...library, groups: [group].concat(library.groups) });

export const renameGroup = (library: Library, id: string, name: string): Library =>
    ({ ...library, groups: library.groups.map(g => g.id === id ? { ...g, name } : g) });

// Its exercises stay
export const deleteGroup = (library: Library, id: string): Library => ({ ...library, groups: library.groups.filter(g => g.id !== id) });

// after: the exercise it goes below. Otherwise it is the last one
export const addToGroup = (library: Library, group: string, id: string, after: string | null = null): Library =>
    changeGroup(library, group, exercises =>
    {
        const at = after === null ? -1 : exercises.indexOf(after);
        return exercises.includes(id) ? exercises
            : at < 0 ? exercises.concat(id) : [...exercises.slice(0, at + 1), id, ...exercises.slice(at + 1)];
    });

export const removeFromGroup = (library: Library, group: string, id: string): Library =>
    changeGroup(library, group, exercises => exercises.filter(other => other !== id));

export const moveInGroup = (library: Library, group: string, id: string, by: number): Library =>
    changeGroup(library, group, exercises =>
    {
        const at = exercises.indexOf(id);
        const others = exercises.filter(other => other !== id);
        const to = Math.max(0, Math.min(others.length, at + by));
        return at < 0 ? exercises : [...others.slice(0, to), id, ...others.slice(to)];
    });

// group: null for a first group, made for it
export function addExercise(library: Library, exercise: SavedExercise, group: string | null, after: string | null = null): Library
{
    const all = { ...library, exercises: library.exercises.concat(exercise) };
    return group === null || !isOwn(library.groups, group)
        ? { ...all, groups: all.groups.concat({ id: newId(), name: firstGroupName, exercises: [exercise.id] }) }
        : addToGroup(all, group, exercise.id, after);
}

export const updateExercise = (library: Library, id: string, change: { name?: string, text?: string }): Library =>
    ({ ...library, exercises: library.exercises.map(e => e.id === id ? { ...e, ...change } : e) });

export const deleteExercise = ({ exercises, groups }: Library, id: string): Library =>
    ({ exercises: exercises.filter(e => e.id !== id), groups: groups.map(g => ({ ...g, exercises: g.exercises.filter(other => other !== id) })) });
