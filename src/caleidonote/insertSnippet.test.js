import { insertSnippet, playsAlone } from './insertSnippet';
import { pieceRepetitions } from './script/runForTests';
import { cheatsheet, codeCheatsheet } from './syntaxExamples';
import { readPiece } from './piece';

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
        ['a practice setting replaces the same one', 'chords only: off\nC|', 'setting', 'chords only: on', 'chords only: on|\nC'],
        ['an order does not go on a practice setting', 'move: 0 1\ntempo: 90|\nC', 'order', 'random', 'move: 0 1 random|\ntempo: 90\nC'],
        ['notes do not go in the code', 'C\n---\nplay(|)', 'notes', 'D', 'CD|\n---\nplay()'],
        ['code goes at the cursor', 'C\n---\nplay(|)', 'code', 'music', 'C\n---\nplay(music|)'],
        ['code goes below the music', 'C|\n---\nbar()', 'code', 'bar()', 'C\n---\nbar()\nbar()|'],
        ['code starts a part of its own', 'C|', 'code', 'bar()', 'C\n---\nbar()|'],
        ['code does not leave an empty line', 'C\n|', 'code', 'bar()', 'C\n---\nbar()|'],
        ['code goes into an empty box', '|', 'code', 'bar()', '---\nbar()|'],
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

    it('can start the code with any line that plays alone', () =>
    {
        const text = '"Dm7" DFAc | "G7" G4 B4 |';
        const lines = [].concat(...codeCheatsheet.map(({ entries }) => [].concat(...entries.map(({ snippets }) => snippets))))
            .filter(snippet => snippet.kind === 'code' && playsAlone(snippet.text));
        expect(lines.length).toBeGreaterThan(10);
        lines.forEach(snippet =>
        {
            const edit = insertSnippet(text, { start: 0, end: 0 }, snippet);
            expect(pieceRepetitions(text.slice(0, edit.start) + edit.text).length).toBeGreaterThan(0);
        });
    });

    // whatever is clicked, and wherever the cursor is, the result can be played
    ['C D', 'key: C D & mode: dorian\nmove: 0..7 shuffle % up\n"auto" CDEG % lick', 'key: C\n\nC\n',
        'tempo: 90\nC D\n---\nplay(music);'].forEach(text =>
    {
        it(`keeps ${JSON.stringify(text)} valid`, () =>
        {
            expect(readPiece(text).ok).toBe(true);
            // between notes: the end of every word that is not inside a chord name or a comment
            const cursors = Array.from({ length: text.length + 1 }, (_, i) => i)
                .filter(i => i === 0 || i === text.length || /\s/.test(text[i]));
            cheatsheet.forEach(section => section.entries.forEach(entry => entry.snippets.forEach(snippet =>
                cursors.forEach(cursor =>
                {
                    const edit = insertSnippet(text, { start: cursor, end: cursor }, snippet);
                    const after = text.slice(0, edit.start) + edit.text + text.slice(edit.end);
                    const result = readPiece(after);
                    expect({ after, error: result.ok ? null : result.error }).toEqual({ after, error: null });
                })
            )));
        });
    });
});
