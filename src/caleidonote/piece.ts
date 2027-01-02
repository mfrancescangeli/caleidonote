import { exerciseScript, readExercise } from './exercise';
import { parsePattern } from './pattern/parsePattern';
import { nameLine } from './pattern/names';
import { ParseError, Pattern } from './pattern/types';
import { isPracticeLine, practiceKeys, readPracticeSettings, writePracticeSetting } from './practiceSettings';
import { functionNames, keywords } from './script/names';

// Everything is one text, with up to three parts:
//
//     tempo: 120                          how to practise it: see practiceSettings.ts
//     lick = "C" CDEG c4 |                music, in the notation of pattern/. Names are for the code
//     ---
//     play(lick, { transpose: 3 });       code: see script/. Without it, the music is repeated
export type Piece =
{
    pattern: Pattern,               // all of the music, or just its settings if there is none
    code: string | null,            // null without any
    music: { [name: string]: string }   // what the code can play: all of it is called music
};
export type PieceResult = { ok: true, piece: Piece } | { ok: false, error: ParseError };

const separator = /^\s*---+\s*$/;
const allMusic = 'music';

// head: what is above the line of dashes. codeLine: how many lines there are before the code. code is null without that line
export function splitPiece(text: string): { head: string, code: string | null, codeLine: number }
{
    const lines = text.split('\n');
    const at = lines.findIndex(line => separator.test(line));
    return at < 0 ? { head: text, code: null, codeLine: lines.length }
        : { head: lines.slice(0, at).join('\n'), code: lines.slice(at + 1).join('\n'), codeLine: at + 1 };
}

export const hasCode = (text: string): boolean => (splitPiece(text).code || '').trim() !== '';

const withoutComment = (line: string) => line.replace(/%.*$/, '');

// As text, since that is what play() takes
function namedMusic(head: string): Piece['music']
{
    const music: Piece['music'] = {};
    const everything: string[] = [];
    let name: string | null = null;
    let unit = '';      // the last L: line
    head.split('\n').map(withoutComment).filter(line => line.trim()).forEach(line =>
    {
        const isUnit = /^\s*L\s*:/.test(line);
        if (!isUnit && /^\s*[A-Za-z]+\s*:/.test(line))
        {
            // the other settings are for everything that is played: see ScriptRunner
            return;
        }
        everything.push(line);
        unit = isUnit ? line : unit;
        const named = nameLine.exec(line);
        if (named)
        {
            name = named[2];
            music[name] = unit && `${unit}\n`;
        }
        if (name !== null)
        {
            music[name] += line.slice(named ? named[1].length : 0) + '\n';
        }
    });
    return everything.some(line => !/^\s*L\s*:/.test(line)) ? { ...music, [allMusic]: everything.join('\n') } : music;
}

function checkNames(head: string): ParseError | null
{
    const names: string[] = [];
    let error: ParseError | null = null;
    head.split('\n').map(withoutComment).forEach((line, i) =>
    {
        const m = nameLine.exec(line);
        if (!m || error)
        {
            return;
        }
        const name = m[2];
        const message = names.includes(name) ? `"${name}" is used twice`
            : /^[A-Ga-gz]+$/.test(name) ? `"${name}" reads as notes. Choose another name, like ${name}1`
            : name === allMusic ? `"${allMusic}" is already the name of all the music`
            : functionNames.concat(keywords).includes(name) ? `"${name}" already means something in code. Choose another name` : null;
        names.push(name);
        error = message ? { message, line: i + 1, column: line.indexOf(name) + 1 } : null;
    });
    return error;
}

export function readPiece(text: string): PieceResult
{
    const { head, code } = splitPiece(text);
    const isCode = hasCode(text);
    // empty lines, so that the others keep their number
    const music = head.split('\n').map(line => isPracticeLine(line) ? '' : line).join('\n');
    const error = readPracticeSettings(head).error || checkNames(music);
    if (error)
    {
        return { ok: false, error };
    }
    const result = parsePattern(music, !isCode);
    return result.ok ? { ok: true, piece: { pattern: result.pattern, code: isCode ? code : null, music: namedMusic(music) } } : result;
}

// The text of an exercise is its numbers, with the practice settings above
export function readExercisePiece(text: string): Piece
{
    return { pattern: { groups: [], lick: [], signature: null }, code: exerciseScript(readExercise(text)), music: {} };
}

// Two texts with the same one sound the same: only how they are practised changes
export function soundOf(text: string): string
{
    const { head, code } = splitPiece(text);
    return head.split('\n').filter(line => withoutComment(line).trim() && !isPracticeLine(line)).join('\n')
        + (hasCode(text) ? `\n---\n${code}` : '');
}

// Copies the practice settings to a text that has none
export function withPracticeOf(from: string, to: string): string
{
    const { values } = readPracticeSettings(splitPiece(from).head);
    return practiceKeys.filter(key => values[key] !== undefined)
        .reduce((text, key) => writePracticeSetting(text, key, values[key]!), to);
}

// Puts the music in front of the code. All on one line, so that the lines of the code keep their number
export const declareMusic = (music: Piece['music']): string =>
    Object.keys(music).map(name => `const ${name} = ${JSON.stringify(music[name])}; `).join('');
