import { addExercise, addGroup, addToGroup, builtIn, changeDraft, changeLibrary, deleteExercise, deleteGroup, findExerciseById, groupsOf, loadDrafts,
    loadLibrary, moveInGroup, removeFromGroup, search, updateExercise, withoutGroup } from './library';
import { readPiece } from './piece';

beforeEach(() => window.localStorage.clear());

const exercise = (id, name = id, text = 'C') => ({ id, name, text });
const two = { exercises: [exercise('a'), exercise('b')], groups: [{ id: 'g', name: 'G', exercises: ['a', 'b'] }, { id: 'h', name: 'H', exercises: ['b'] }] };
const order = library => library.groups.map(g => g.exercises.join(''));

it('has built-in groups of exercises that can be played, each with its own id', () =>
{
    const ids = builtIn.exercises.map(e => e.id);
    expect(new Set(ids.concat(builtIn.groups.map(g => g.id))).size).toBe(ids.length + builtIn.groups.length);
    builtIn.exercises.forEach(({ text }) => expect(readPiece(text).ok).toBe(true));
});

it('starts with what was saved before there were groups, and leaves it there', () =>
{
    const old = JSON.stringify([{ name: 'a', text: 'C' }, { name: 'b', text: "bar('x16')", kind: 'script' }]);
    window.localStorage.setItem('caleidonote.patterns', old);
    const library = loadLibrary();
    expect(library.exercises.map(({ name, text }) => [name, text])).toEqual([['a', 'C'], ['b', "---\nbar('x16')"]]);
    expect(library.groups).toMatchObject([{ name: 'My patterns', exercises: library.exercises.map(e => e.id) }]);
    // the same ids until something is saved, and after that
    changeLibrary(l => updateExercise(l, library.exercises[0].id, { text: 'D' }));
    expect(loadLibrary().exercises.map(e => e.id)).toEqual(library.exercises.map(e => e.id));
    expect(findExerciseById(loadLibrary(), library.exercises[0].id).text).toBe('D');
    expect(window.localStorage.getItem('caleidonote.patterns')).toBe(old);
});

it('is not broken by damaged storage', () =>
{
    ['{oops', '3', '{}', '{"exercises": 1, "groups": []}'].forEach(stored =>
    {
        window.localStorage.setItem('caleidonote.library', stored);
        window.localStorage.setItem('caleidonote.drafts', stored);
        expect(loadLibrary()).toEqual({ exercises: [], groups: [] });
        expect(typeof loadDrafts()).toBe('object');
    });
    window.localStorage.setItem('caleidonote.library', '{"exercises": [null, {"id": "a", "name": "a", "text": "C"}], "groups": [3, {"id": "g", "name": "G", "exercises": ["a", "gone"]}]}');
    expect(loadLibrary()).toEqual({ exercises: [exercise('a')], groups: [{ id: 'g', name: 'G', exercises: ['a'] }] });
});

it('adds, moves and removes', () =>
{
    expect(order(addExercise(two, exercise('c'), 'g', 'a'))).toEqual(['acb', 'b']);
    expect(order(addExercise(two, exercise('c'), 'h', 'a'))).toEqual(['ab', 'bc']);
    expect(addExercise({ exercises: [], groups: [] }, exercise('c'), null).groups).toMatchObject([{ name: 'My patterns', exercises: ['c'] }]);
    expect(order(addToGroup(two, 'g', 'b'))).toEqual(['ab', 'b']);
    expect(order(moveInGroup(two, 'g', 'b', -1))).toEqual(['ba', 'b']);
    expect(order(moveInGroup(two, 'g', 'b', 1))).toEqual(['ab', 'b']);
    expect(order(addGroup(two, { id: 'n', name: 'N', exercises: [] }))).toEqual(['', 'ab', 'b']);
});

it('keeps exercises when their group goes, and only deletes them when asked', () =>
{
    expect(withoutGroup(removeFromGroup(two, 'g', 'b')).map(e => e.id)).toEqual([]);
    expect(withoutGroup(deleteGroup(two, 'g')).map(e => e.id)).toEqual(['a']);
    const without = deleteExercise(two, 'b');
    expect([without.exercises.length, ...order(without)]).toEqual([1, 'a', '']);
});

it('finds exercises by name, text and group', () =>
{
    const library = { exercises: [exercise('a', 'Blues', 'key: F\n"Cdim7" C'), exercise('b', 'Dim lick')], groups: [{ id: 'g', name: 'Jazz', exercises: ['a'] }] };
    const own = query => search(library, query).exercises.map(e => e.id).filter(id => !id.startsWith('builtin'));
    expect(own('dim')).toEqual(['b', 'a']);
    expect(own('JAZZ dim')).toEqual(['a']);
    expect(own('nothing at all')).toEqual([]);
    expect(search(library, 'diminished').groups.map(g => g.name)).toEqual(['Diminished scale']);
    expect(search(library, 'diminished').exercises.length).toBeGreaterThanOrEqual(6);
    expect(groupsOf(library, 'a').map(g => g.name)).toEqual(['Jazz']);
});

it('keeps drafts', () =>
{
    changeDraft('a', 'D');
    changeDraft('b', 'E');
    expect(changeDraft('a', null)).toEqual({ b: 'E' });
    expect(loadDrafts()).toEqual({ b: 'E' });
});
