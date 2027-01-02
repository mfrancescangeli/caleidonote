import { diminishedExamples, examples, loadPatterns } from './savedPatterns';
import { readPiece } from './piece';
import { pieceRepetitions } from './script/runForTests';
import { parsePattern } from './pattern/parsePattern';

beforeEach(() => window.localStorage.clear());

it('has valid examples', () =>
{
    examples.forEach(({ text }) => expect(parsePattern(text)).toMatchObject({ ok: true }));
    diminishedExamples.forEach(({ text }) => expect(readPiece(text)).toMatchObject({ ok: true }));
    expect(pieceRepetitions(diminishedExamples[4].text).length).toBeGreaterThanOrEqual(100);
});

it('ignores damaged storage', () =>
{
    ['{oops', '{}', 'null', '[null, 3, {"name": "x"}]'].forEach(stored =>
    {
        window.localStorage.setItem('caleidonote.patterns', stored);
        expect(loadPatterns()).toEqual([]);
    });
});

it('opens what was saved when there were other kinds', () =>
{
    window.localStorage.setItem('caleidonote.patterns', JSON.stringify([{ name: 'a', text: "bar('x16')", kind: 'script' }, { name: 'b', text: 'C' },
        { name: 'c', text: 'tempo: 90\nplay notes: on\nrhythm: 3\nnotes: 2\nkeys: 1\nrange: 1\nbeats: 3\nsignature: yes', kind: 'exercise' }]));
    expect(loadPatterns()).toEqual([{ name: 'a', text: "---\nbar('x16')" }, { name: 'b', text: 'C' },
        { name: 'c', text: 'tempo: 90\nplay notes: on\n---\nexercise({ rhythm: 3, notes: 2, keys: 1, range: 1, beats: 3 });' }]);
});
