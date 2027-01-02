import { chordTypes, fifths, majorScale, modes } from './music';
import { nameLine } from './names';
import { closest, closestChord, didYouMean } from './suggest';
import { AutoChordItem, BarStyle, ChordItem, Key, LickItem, Mode, NoteItem, Order, ParseResult, Pitch, Setting, Tuplet } from './types';

const maxValues = 200;
const letters = 'CDEFGAB';
const orders: Order[] = ['pingpong', 'shuffle', 'random'];
const settingNames = ['key', 'mode', 'move', 'transpose'];
// these have a single value, so they are read separately
const otherNames = ['L', 'signature'];
// in the text of a pattern these are read before: see practiceSettings.ts
const practiceNames = ['tempo', 'swing', 'metronome', 'clicks', 'practice', 'bars'];

const chromaticTones = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const toneSets: { [name: string]: number[] } =
{
    chromatic: chromaticTones,
    fourths: chromaticTones.map(i => (i * 5) % 12),
    fifths: chromaticTones.map(i => (i * 7) % 12),
};
const keyNames = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

type Token = { text: string, column: number };

class PatternError extends Error
{
    column: number;
    constructor(message: string, column: number)
    {
        super(message);
        this.column = column;
    }
}

function parseAlt(text: string): number
{
    let alt = 0;
    for (const c of text)
    {
        alt += (c === '#' || c === '^') ? 1 : -1;
    }
    return alt;
}

// , is an octave down and ' an octave up
function parseOctave(text: string): number
{
    let octave = 0;
    for (const c of text)
    {
        octave += c === "'" ? 1 : -1;
    }
    return octave;
}

function parseKey(text: string, fixedSpelling: boolean): Key | null
{
    const m = /^([A-G])([#b]?)([,']*)$/.exec(text);
    return m && { degree: letters.indexOf(m[1]) + 7 * parseOctave(m[3]), alt: parseAlt(m[2]), fixedSpelling };
}

// For a value that is not valid in a setting: what is probably wrong with it
function valueHint(text: string, names: string[]): string
{
    if ((orders as string[]).includes(text))
    {
        return `. "${text}" must come last`;
    }
    if (names.includes(text))
    {
        return `. "${text}" must be the only value`;
    }
    return didYouMean(closest(text, names.concat(orders)));
}

function keyHint(text: string): string
{
    if (/^[A-Ga-g][#b]?m(in|inor)?$/.test(text))
    {
        return '. For a minor key, add "mode: minor"';
    }
    const upper = text[0].toUpperCase() + text.slice(1);
    return parseKey(upper, true) ? didYouMean(upper) : valueHint(text, Object.keys(toneSets));
}

function numberHint(text: string, names: string[]): string
{
    const range = /^(-?\d+)(?:\.|\.{3,}|-|to)(-?\d+)$/.exec(text);
    return range ? didYouMean(`${range[1]}..${range[2]}`) : valueHint(text, names);
}

const repeatError = '. Repeats are not needed: the whole pattern repeats by itself';

// For a character that cannot be read as notes
function lickHint(line: string, index: number): string
{
    const found = line[index];
    const firstWord = /^\s*([A-Za-z]{3,})(?=\s)/.exec(line);
    const setting = firstWord && closest(firstWord[1], settingNames.concat('signature', practiceNames));
    const note = /[A-Ga-g]$/.exec(line.slice(0, index));
    if (setting)
    {
        return didYouMean(`${setting}:`);
    }
    if (found === '#' && note)
    {
        return didYouMean(`^${note[0]}`);
    }
    if (found === '"')
    {
        return '. The chord needs a closing quote';
    }
    if (found === ':')
    {
        return repeatError;
    }
    return found === 'Z' ? didYouMean('z') : '';
}

function parseMode({ text, column }: Token): Mode
{
    const name = text.toLowerCase();
    if (modes.hasOwnProperty(name))
    {
        return { name, scale: modes[name] };
    }
    if (text[0] !== '[')
    {
        throw new PatternError(`Unknown mode "${text}"${valueHint(text, Object.keys(modes))}`, column);
    }

    const degrees = text.replace(/[[\]]/g, ' ').trim().split(/\s+/);
    if (degrees.length !== 7)
    {
        throw new PatternError('A custom mode needs exactly seven degrees', column);
    }
    const scale = degrees.map((degree, i) =>
    {
        const m = /^(b{0,2}|#{0,2})([1-7])$/.exec(degree);
        if (!m || Number(m[2]) !== i + 1)
        {
            throw new PatternError('A custom mode needs the degrees 1 to 7 in order, like [1 2 b3 4 5 6 b7]', column);
        }
        return majorScale[i] + parseAlt(m[1]);
    });
    if (scale[0] !== 0)
    {
        throw new PatternError('The first degree of a mode cannot be altered', column);
    }
    return { name: text, scale };
}

function parseNumbers(tokens: Token[], names: string[] = []): number[]
{
    const values: number[] = [];
    for (let i = 0; i < tokens.length; ++i)
    {
        const { text, column } = tokens[i];
        const range = /^(-?\d+)\.\.(-?\d+)$/.exec(text);
        if (range)
        {
            const from = Number(range[1]);
            const to = Number(range[2]);
            let by = 1;
            if (i + 1 < tokens.length && tokens[i + 1].text === 'by')
            {
                const amount = tokens[i + 2];
                if (!amount || !/^\d+$/.test(amount.text) || Number(amount.text) === 0)
                {
                    throw new PatternError('"by" needs a number above 0', tokens[i + 1].column);
                }
                by = Number(amount.text);
                i += 2;
            }
            const count = Math.floor(Math.abs(to - from) / by) + 1;
            if (count > maxValues)
            {
                throw new PatternError(`This range has more than ${maxValues} values`, column);
            }
            for (let n = 0; n < count; ++n)
            {
                values.push(from + n * by * (to < from ? -1 : 1));
            }
        }
        else if (/^-?\d+$/.test(text))
        {
            values.push(Number(text));
        }
        else
        {
            throw new PatternError(`Expected a number or a range like 0..7, found "${text}"${numberHint(text, names)}`, column);
        }
    }
    return values;
}

function parseSetting(text: string, column: number): Setting
{
    const m = /^\s*([A-Za-z]+)\s*:/.exec(text);
    if (!m)
    {
        throw new PatternError('Expected a setting, like "mode: dorian"', column);
    }
    const name = m[1].toLowerCase();
    if (practiceNames.includes(name))
    {
        throw new PatternError(`"${name}" needs a line of its own, above all the music`, column);
    }
    if (!settingNames.includes(name))
    {
        throw new PatternError(`Unknown setting "${m[1]}"${didYouMean(m[1] === 'K' ? 'signature' : closest(m[1], settingNames.concat(otherNames, practiceNames)))}`, column);
    }

    const tokens: Token[] = [];
    const tokenizer = /\[[^\]]*\]|\S+/g;
    tokenizer.lastIndex = m[0].length;
    for (let t = tokenizer.exec(text); t; t = tokenizer.exec(text))
    {
        tokens.push({ text: t[0], column: column + t.index });
    }

    let order: Order = 'forward';
    const lastWord = tokens.length > 0 ? tokens[tokens.length - 1].text : '';
    const found = orders.find(o => o === lastWord);
    if (found)
    {
        order = found;
        tokens.pop();
    }
    if (tokens.length === 0)
    {
        throw new PatternError(`"${name}" has no values`, column);
    }

    const only = tokens.length === 1 ? tokens[0].text : '';
    const toneSet = toneSets.hasOwnProperty(only) ? toneSets[only] : null;
    switch (name)
    {
        case 'key':
            if (toneSet)
            {
                return { name, order, values: toneSet.map(tone => parseKey(keyNames[tone], false) as Key) };
            }
            return { name, order, values: tokens.map(token =>
            {
                const key = parseKey(token.text, true);
                if (!key)
                {
                    throw new PatternError(`Unknown key "${token.text}"${keyHint(token.text)}`, token.column);
                }
                return key;
            })};
        case 'mode':
            return { name, order, values: tokens.map(parseMode) };
        case 'move':
            return { name, order, values: parseNumbers(tokens) };
        default:
            return { name: 'transpose', order, values: toneSet || parseNumbers(tokens, Object.keys(toneSets)) };
    }
}

// The key the lick is written in, as fifths above C
function parseSignature(line: string): number
{
    const value = line.slice(line.indexOf(':') + 1).trim();
    const column = line.indexOf(':') + 2 + /^\s*/.exec(line.slice(line.indexOf(':') + 1))![0].length;
    const m = /^([A-G][#b]?) ?(m|min|minor|major)?$/.exec(value);
    if (!m)
    {
        const upper = value.slice(0, 1).toUpperCase() + value.slice(1);
        const hint = upper !== value && /^[A-G][#b]?m?$/.test(upper) ? didYouMean(upper) : '';
        throw new PatternError(`Expected one key, like "signature: C" or "signature: Am"${hint}`, value ? column : 1);
    }
    const minor = !!m[2] && m[2] !== 'major';
    const count = fifths(parseKey(m[1], true) as Key) - (minor ? 3 : 0);
    if (Math.abs(count) > 7)
    {
        throw new PatternError(`"${value}" would need ${Math.abs(count)} ${count > 0 ? 'sharps' : 'flats'}, and there are only 7`, column);
    }
    return count;
}

const isPowerOfTwo = (n: number) => n > 0 && Math.log2(n) % 1 === 0;

// Written lengths are 1/2^n, optionally with one dot (3/2^n) or two (7/2^n)
function toLength(numerator: number, denominator: number, column: number): { denominator: number, dots: number }
{
    while (numerator > 0 && numerator % 2 === 0 && denominator % 2 === 0)
    {
        numerator /= 2;
        denominator /= 2;
    }
    const dots = [1, 3, 7].indexOf(numerator);
    const base = denominator / Math.pow(2, dots);
    if (dots < 0 || !isPowerOfTwo(denominator) || base < 1 || base > 64)
    {
        throw new PatternError(`A length of ${numerator}/${denominator} cannot be written as one note`, column);
    }
    return { denominator: base, dots };
}

function parseChord(text: string, column: number): ChordItem | AutoChordItem
{
    if (text === 'auto')
    {
        return { kind: 'autoChord' };
    }
    const m = /^([A-G])([#b]?)(.*)$/.exec(text);
    if (!m || !chordTypes.hasOwnProperty(m[3]))
    {
        throw new PatternError(`Unknown chord "${text}"${didYouMean(closestChord(text))}`, column);
    }
    return { kind: 'chord', degree: letters.indexOf(m[1]), alt: parseAlt(m[2]), type: chordTypes[m[3]] };
}

function toPitch(alt: string | undefined, letter: string, octave: string): Pitch
{
    const upper = letter.toUpperCase();
    return {
        degree: letters.indexOf(upper) + 7 * (parseOctave(octave) + (letter === upper ? 0 : 1)),
        alt: parseAlt(alt || '')
    };
}

// A single note without its length, like ^F or b'
export function parseNote(text: string): Pitch
{
    const m = /^(\^{1,2}|_{1,2})?([A-Ga-g])([,']*)$/.exec(text);
    if (!m)
    {
        throw new Error(`"${text}" is not a note`);
    }
    return toPitch(m[1], m[2], m[3]);
}

// The name of a chord, like Dm7
export function parseChordName(text: string): ChordItem | AutoChordItem
{
    return parseChord(text, 1);
}

// Reads the notes. It is fed one line at a time, since a lick can take several lines.
class LickParser
{
    items: LickItem[] = [];

    private baseDenominator = 16;
    // a length holds until another one is written
    private current = { denominator: 16, dots: 0 };
    private beam = 0;
    private tuplets = 0;
    private tuplet: Tuplet | null = null;
    private missing = 0;
    private tiedNote: NoteItem | null = null;

    setBaseLength = (denominator: number) =>
    {
        this.baseDenominator = denominator;
        this.current = { denominator, dots: 0 };
    }

    // Music with a name can be played on its own, so what was open before must end there
    startNamed = (column: number) =>
    {
        this.end(column);
        this.current = { denominator: this.baseDenominator, dots: 0 };
    }

    parseLine = (line: string) =>
    {
        this.beam++;
        let i = 0;
        const match = (regex: RegExp) =>
        {
            const m = regex.exec(line.slice(i));
            i += m ? m[0].length : 0;
            return m;
        };

        while (i < line.length)
        {
            const column = i + 1;
            let m: RegExpExecArray | null;
            if (match(/^\s+/))
            {
                this.beam++;
            }
            else if ((m = match(/^"([^"]*)"/)))
            {
                this.items.push(parseChord(m[1].trim(), column));
            }
            else if ((m = match(/^(\|\||\|\]|\|)/)))
            {
                if (this.tuplet)
                {
                    throw new PatternError('A bar line cannot be inside a tuplet', column);
                }
                this.beam++;
                this.items.push({ kind: 'bar', style: m[1] as BarStyle });
            }
            else if ((m = match(/^\(([2-9])/)))
            {
                this.startTuplet(Number(m[1]), column);
            }
            else if ((m = match(/^(\^{1,2}|_{1,2})?([A-Ga-g])([,']*)(\d*)(\/*)(\d*)(-?)/)))
            {
                this.addNote({
                    kind: 'note',
                    ...toPitch(m[1], m[2], m[3]),
                    ...this.length(m[4], m[5], m[6], column),
                    beam: this.beam,
                    tuplet: this.tuplet,
                    tied: m[7] === '-'
                }, column);
            }
            else if ((m = match(/^z(\d*)(\/*)(\d*)/)))
            {
                this.checkTie(null, column);
                this.items.push({
                    kind: 'rest',
                    ...this.length(m[1], m[2], m[3], column),
                    ...(this.tuplet && { tuplet: this.tuplet })
                });
                this.countInTuplet();
            }
            else
            {
                throw new PatternError(`Unexpected "${line[i]}"${lickHint(line, i)}`, column);
            }
        }
    }

    finish = (column: number, needsNotes: boolean) =>
    {
        this.end(column);
        if (needsNotes && !this.items.some(item => item.kind === 'note' || item.kind === 'rest'))
        {
            throw new PatternError('There are no notes to play', column);
        }
    }

    private end = (column: number) =>
    {
        if (this.tuplet)
        {
            throw new PatternError(`The tuplet needs ${this.missing} more note(s) or rest(s)`, column);
        }
        this.checkTie(null, column);
    }

    private startTuplet = (size: number, column: number) =>
    {
        if (this.tuplet)
        {
            throw new PatternError('A tuplet cannot start inside another one', column);
        }
        this.tuplet = { id: ++this.tuplets, size };
        this.missing = size;
    }

    private addNote = (note: NoteItem, column: number) =>
    {
        this.checkTie(note, column);
        this.tiedNote = note.tied ? note : null;
        this.items.push(note);
        this.countInTuplet();
    }

    private countInTuplet = () =>
    {
        if (this.tuplet && --this.missing === 0)
        {
            this.tuplet = null;
        }
    }

    private checkTie = (next: NoteItem | null, column: number) =>
    {
        const tied = this.tiedNote;
        if (tied && !(next && next.degree === tied.degree && next.alt === tied.alt))
        {
            throw new PatternError('A tie must lead to the same note', column);
        }
    }

    // 3, /, /4, 3/2 and // (a quarter) all multiply the length given by L:, not the current one
    private length = (times: string, slashes: string, divisor: string, column: number) =>
    {
        if (!times && !slashes)
        {
            return this.current;
        }
        if (divisor && slashes.length !== 1)
        {
            throw new PatternError('Expected a length like 2, /2 or 3/2', column);
        }
        const by = divisor ? Number(divisor) : Math.pow(2, slashes.length);
        this.current = toLength(times ? Number(times) : 1, this.baseDenominator * by, column);
        return this.current;
    }
}

// needsNotes: false to read the settings of something that can have no music
export function parsePattern(text: string, needsNotes = true): ParseResult
{
    // % starts a comment, as in ABC
    const lines = text.split(/\r?\n/).map(line => line.replace(/%.*$/, ''));
    const groups: Setting[][] = [];
    const lick = new LickParser();
    let signature: number | null = null;
    let row = 0;
    try
    {
        for (row = 0; row < lines.length; ++row)
        {
            const line = lines[row];
            const setting = /^\s*([A-Za-z]+)\s*:/.exec(line);
            if (setting && setting[1] === 'L')
            {
                const m = /^\s*L\s*:\s*1\/(\d+)\s*$/.exec(line);
                if (!m || !isPowerOfTwo(Number(m[1])) || Number(m[1]) > 64)
                {
                    throw new PatternError('Expected a length from 1/1 to 1/64, like "L: 1/16"', 1);
                }
                lick.setBaseLength(Number(m[1]));
            }
            else if (setting && setting[1].toLowerCase() === 'signature')
            {
                if (signature !== null)
                {
                    throw new PatternError('"signature" is set twice', 1);
                }
                signature = parseSignature(line);
            }
            else if (setting)
            {
                let column = 1;
                const group: Setting[] = [];
                groups.push(group);
                for (const part of line.split('&'))
                {
                    const parsed = parseSetting(part, column);
                    if (groups.some(g => g.some(s => s.name === parsed.name)))
                    {
                        throw new PatternError(`"${parsed.name}" is set twice`, column);
                    }
                    group.push(parsed);
                    column += part.length + 1;
                }
            }
            else if (line.trim())
            {
                const named = nameLine.exec(line);
                if (named)
                {
                    lick.startNamed(1);
                }
                // spaces, so that the notes keep their column
                lick.parseLine(named ? line.replace(nameLine, before => ' '.repeat(before.length)) : line);
            }
        }
        row = lines.length - 1;
        lick.finish(lines[row].length + 1, needsNotes);
        return { ok: true, pattern: { groups, lick: lick.items, signature } };
    }
    catch (e)
    {
        if (e instanceof PatternError)
        {
            return { ok: false, error: { message: e.message, line: row + 1, column: e.column } };
        }
        throw e;
    }
}
