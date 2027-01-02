import { deletePattern, examples, loadPatterns, savePattern } from './savedPatterns';
import { parsePattern } from './pattern/parsePattern';

beforeEach(() => window.localStorage.clear());

it('has valid examples', () =>
{
    examples.forEach(({ text }) => expect(parsePattern(text)).toMatchObject({ ok: true }));
});

it('saves, replaces and deletes by name', () =>
{
    savePattern({ name: 'b', text: 'C' });
    savePattern({ name: 'a', text: 'D' });
    savePattern({ name: 'b', text: 'E' });
    expect(loadPatterns()).toEqual([{ name: 'a', text: 'D' }, { name: 'b', text: 'E' }]);
    deletePattern('a');
    expect(loadPatterns()).toEqual([{ name: 'b', text: 'E' }]);
});

it('ignores damaged storage', () =>
{
    ['{oops', '{}', 'null', '[null, 3, {"name": "x"}]'].forEach(stored =>
    {
        window.localStorage.setItem('caleidonote.patterns', stored);
        expect(loadPatterns()).toEqual([]);
    });
});

it('opens the scripts that were saved when they were another kind', () =>
{
    window.localStorage.setItem('caleidonote.patterns', JSON.stringify([{ name: 'a', text: "bar('x16')", kind: 'script' }, { name: 'b', text: 'C' }]));
    expect(loadPatterns()).toEqual([{ name: 'a', text: "---\nbar('x16')" }, { name: 'b', text: 'C' }]);
});
