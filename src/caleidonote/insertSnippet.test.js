import { insertSnippet } from './insertSnippet';
import { cheatsheet } from './syntaxExamples';
import { parsePattern } from './pattern/parsePattern';

// | marks the cursor
function insert(marked, kind, text)
{
    const start = marked.indexOf('|');
    const before = marked.replace('|', '');
    const edit = insertSnippet(before, { start, end: start }, { kind, text });
    return before.slice(0, edit.start) + edit.text + '|' + before.slice(edit.end);
}

describe('inserting from the cheatsheet', () =>
{
    const cases = [
        ['notes go at the cursor', 'C|D', 'notes', '^F', 'C^F|D'],
        ['notes skip settings', 'key: C|\nCD', 'notes', 'E', 'key: C\nCDE|'],
        ['notes get their own line after a setting', 'key: C|', 'notes', 'E', 'key: C\nE|'],
        ['notes skip comments', 'C % hi|', 'notes', 'E', 'C % hi\nE|'],
        ['a new setting goes above the notes', 'key: C\nCD|', 'setting', 'mode: dorian', 'key: C\nmode: dorian\n|CD'],
        ['a setting goes into an empty box', '|', 'setting', 'key: C', 'key: C|'],
        ['a setting replaces the same one', 'key: C % x\nCD|', 'setting', 'key: fourths', 'key: fourths| % x\nCD'],
        ['a joined setting is replaced alone', 'key: D G & mode: dorian\nC|', 'setting', 'key: C', 'key: C| & mode: dorian\nC'],
        ['an order goes on the last setting', 'key: C D\nmove: 0..7\nC|', 'order', 'shuffle', 'key: C D\nmove: 0..7 shuffle|\nC'],
        ['an order goes on the setting at the cursor', 'key: C| D\nmove: 0..7\nC', 'order', 'random', 'key: C D random|\nmove: 0..7\nC'],
        ['an order replaces the old one', 'move: 0..7 shuffle\nC|', 'order', 'pingpong', 'move: 0..7 pingpong|\nC'],
        ['an order does not go on L:', 'move: 0 1\nL: 1/8|\nC', 'order', 'random', 'move: 0 1 random|\nL: 1/8\nC'],
        ['an order without settings brings one', 'CD|', 'order', 'shuffle', 'key: chromatic shuffle\n|CD'],
        ['a comment goes at the end of the line', 'C|D\nE', 'comment', '% hi', 'CD % hi|\nE'],
        ['a pattern replaces everything', 'C|D', 'pattern', 'key: C\nE', 'key: C\nE|'],
    ];

    cases.forEach(([title, before, kind, text, after]) =>
    {
        it(title, () =>
        {
            expect(insert(before, kind, text)).toBe(after);
        });
    });

    it('replaces the selected notes', () =>
    {
        expect(insertSnippet('CDE', { start: 1, end: 2 }, { kind: 'notes', text: 'G' })).toEqual({ start: 1, end: 2, text: 'G' });
    });

    // whatever is clicked, and wherever the cursor is, the result can be played
    ['C D', 'key: C D & mode: dorian\nmove: 0..7 shuffle % up\n"auto" CDEG % lick', 'key: C\n\nC\n'].forEach(text =>
    {
        it(`keeps ${JSON.stringify(text)} valid`, () =>
        {
            expect(parsePattern(text).ok).toBe(true);
            // between notes: the end of every word that is not inside a chord name or a comment
            const cursors = Array.from({ length: text.length + 1 }, (_, i) => i)
                .filter(i => i === 0 || i === text.length || /\s/.test(text[i]));
            cheatsheet.forEach(section => section.entries.forEach(entry => entry.snippets.forEach(snippet =>
                cursors.forEach(cursor =>
                {
                    const edit = insertSnippet(text, { start: cursor, end: cursor }, snippet);
                    const after = text.slice(0, edit.start) + edit.text + text.slice(edit.end);
                    const result = parsePattern(after);
                    expect({ after, error: result.ok ? null : result.error }).toEqual({ after, error: null });
                })
            )));
        });
    });
});
