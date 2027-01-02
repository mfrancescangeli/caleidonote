import { readPiece, soundOf, splitPiece } from './piece';
import { readPracticeSettings, writePracticeSetting } from './practiceSettings';
import { pieceRepetitions } from './script/runForTests';
import { codeExamples, examples, exerciseExamples } from './savedPatterns';

const errorOf = text => readPiece(text).error;
const notes = ({ items }) => items.filter(i => i.kind === 'note').map(i => 'CDEFGAB'[(i.degree + 70) % 7] + (i.alt ? '#b'[i.alt > 0 ? 0 : 1] : '')).join('');
const play = (text, count) => pieceRepetitions(text).slice(0, count).map(notes);

describe('one text for everything', () =>
{
    it('reads all the examples', () =>
    {
        examples.concat(codeExamples, exerciseExamples).forEach(({ text }) => expect(errorOf(text)).toBe(undefined));
        codeExamples.forEach(({ text }) => expect(readPiece(text).piece.code).toBeTruthy());
    });

    it('has code only if there is something below the dashes', () =>
    {
        expect(readPiece('CD').piece.code).toBe(null);
        expect(readPiece('CD\n---\n  \n').piece.code).toBe(null);
        expect(readPiece('---\nbar()').piece).toMatchObject({ code: 'bar()', music: {} });
        expect(splitPiece('C\nD\n---\na\n---\nb')).toEqual({ head: 'C\nD', code: 'a\n---\nb', codeLine: 3 });
        expect(errorOf('tempo: 100').message).toBe('There are no notes to play');
    });

    it('finds mistakes where they are', () =>
    {
        expect(errorOf('tempo: 90\nkey: C\nlick = CDx')).toMatchObject({ line: 3, column: 10 });
        expect(errorOf('C\n tempo: 900')).toMatchObject({ line: 2, column: 9, message: '"tempo" needs a number from 20 to 240' });
        expect(errorOf('swing: lots\nC').message).toBe('"swing" needs off, light, medium or hard');
        expect(errorOf('bars: 4\nbars: 8\nC').message).toContain('set twice');
        expect(errorOf('temp: 90\nC').message).toContain('Did you mean "tempo');
        expect(errorOf('lick = C\nlick = D\n---\nplay(lick)').message).toContain('used twice');
        expect(errorOf('pick = C').message).toContain('already means');
        expect(errorOf('music = C').message).toContain('all the music');
        expect(errorOf('C =F').message).toContain('reads as notes');
        expect(errorOf('one = C-\ntwo = C').message).toContain('tie');
    });

    it('plays music with names as it is without code, each from its own length', () =>
    {
        const lengths = readPiece('one = C4 D\ntwo = E\nF').piece.pattern.lick.map(i => i.denominator);
        expect(lengths).toEqual([4, 4, 16, 16]);
    });

    it('gives the music to the code', () =>
    {
        expect(play('one = CD\nE\ntwo = ^F % G\n---\nplay(two); play(one); play(music);', 3)).toEqual(['F#', 'CDE', 'CDEF#']);
        expect(readPiece('L: 1/4\none = C\n---\nx').piece.music.one).toContain('L: 1/4');
        // old scripts can have something of their own called music
        expect(play("---\nconst music = 'C'; play(music);", 1)).toEqual(['C']);
    });

    it('moves on with the settings every time the code starts again', () =>
    {
        expect(play('key: C D\nCE\n---\nplay(music); play(music);', 5)).toEqual(['CE', 'CE', 'DF#', 'DF#', 'CE']);
        expect(play("key: C D\n---\nforever(() => bar('x8 x8', 'C E'));", 3)).toEqual(['CE', 'DF#', 'CE']);
        // what the code says counts more
        expect(play("key: D\nCE\n---\nplay(music, { key: 'C' });", 1)).toEqual(['CE']);
        expect(pieceRepetitions('signature: G\nC\n---\nplay(music);')[0].signature).toBe(1);
        expect(() => pieceRepetitions("key: C D\n---\nbar('x16-', 'C');")).toThrow('ends with a tie');
    });

    it('lets the code take only the notes, or only the chords', () =>
    {
        const lick = 'lick = "Dm7" D2F ^A4- | "G7" ^A4 (3c2zB, |]\n---\n';
        const four = "'x4 x4 x4 x4'";
        expect(play(`${lick}bar(${four}, lick)`, 1)).toEqual(['DFA#C']);
        expect(play(`${lick}bar(${four}, notesOf(lick).slice(1))`, 1)).toEqual(['FA#CB']);
        expect(play(`L: 1/4\n${lick}bar(${four}, notesOf(music).reverse())`, 1)).toEqual(['BCA#F']);
        const names = text => pieceRepetitions(text)[0].items.filter(i => i.kind === 'chord').length;
        expect(names(`${lick}bar(${four}, 'C', { chord: chords(lick)[1] })`)).toBe(1);
        expect(names(`a1 = "Dm7" "G7" | "C" |\n---\nbar(${four}, line(a1))`)).toBe(2);
    });

    it('has examples that use their music', () =>
    {
        const unused = codeExamples.filter(({ text }) =>
        {
            const { music, code } = readPiece(text).piece;
            return !Object.keys(music).some(name => new RegExp(`\\b${name}\\b`).test(code));
        });
        expect(unused.map(e => e.name)).toEqual(['Random chords, only code']);
    });

    it('knows when only the way to practise changes', () =>
    {
        expect(soundOf('tempo: 90\n\nkey: C % a\nCD')).toBe(soundOf('key: C % a\nswing: hard\nCD\n---\n'));
        expect(soundOf('CD\n---\nplay(music)')).not.toBe(soundOf('CD\n---\nplay( music)'));
    });
});

describe('practice settings in the text', () =>
{
    it('are read', () =>
    {
        expect(readPracticeSettings('tempo: 90 % slow\nSwing: Medium\nclicks: 2 and 4\nplay notes: on\nchords only:off\npractice: on\nbars: 16').values)
            .toEqual({ tempo: 90, swing: 2, backbeats: true, playNotes: true, hideNotes: false, practice: true, bars: 16 });
    });

    it('keep the last good value while another one is typed', () =>
    {
        expect(readPracticeSettings('tempo: 1', { tempo: 90, swing: 1 }).values).toEqual({ tempo: 90 });
        expect(readPracticeSettings('tempo: 1').values).toEqual({});
    });

    [
        ['a new one goes at the top', 'key: C\nCD', 'tempo', 90, 'tempo: 90\nkey: C\nCD'],
        ['below the others', 'tempo: 90\nkey: C\nCD', 'swing', 3, 'tempo: 90\nswing: hard\nkey: C\nCD'],
        ['below the first comments', '% hi\nCD', 'hideNotes', true, '% hi\nchords only: on\nCD'],
        ['above the code', '---\nplay(1)', 'tempo', 90, 'tempo: 90\n---\nplay(1)'],
        ['replaced with its comment', 'C\n tempo:  90  % slow', 'tempo', 60, 'C\n tempo: 60  % slow'],
        ['taken out', 'tempo: 90\nCD', 'tempo', null, 'CD'],
        ['not in the code', 'C\n---\ntempo: 3', 'tempo', null, 'C\n---\ntempo: 3'],
        ['in an empty text', '', 'tempo', 90, 'tempo: 90\n'],
    ].forEach(([title, before, key, value, after]) =>
        it(`are written: ${title}`, () => expect(writePracticeSetting(before, key, value)).toBe(after)));
});
