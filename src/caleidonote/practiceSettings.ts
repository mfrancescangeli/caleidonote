import { swings } from './jazz';
import { ParseError } from './pattern/types';

// How something is played and practised. Each of these can also be a line of the text, like "tempo: 120", above the
// music; then the text decides it, and not the user's own setting
export type PracticeSettings =
{
    tempo: number,
    swing: number,          // which one of swings
    metronome: boolean,
    backbeats: boolean,     // the metronome is only on 2 and 4
    playNotes: boolean,
    playChords: boolean,
    hideNotes: boolean,     // until they have been played
    practice: boolean,      // a round: some bars after a countdown
    bars: number            // in a round
};
export type PracticeKey = keyof PracticeSettings;

export const minTempo = 20;
export const maxTempo = 240;
export const roundLengths = [4, 8, 16, 32];

// line: its name in the text. words: every value, as it is written there
type Description = { line: string, label: string, expected?: string, words?: [string, PracticeSettings[PracticeKey]][] };

const onOff: Description['words'] = [['on', true], ['off', false]];

export const practiceSettings: { [key in PracticeKey]: Description } =
{
    tempo: { line: 'tempo', label: 'Speed', expected: `a number from ${minTempo} to ${maxTempo}` },
    swing: { line: 'swing', label: 'Swing', words: swings.map(({ name }, i) => [name.toLowerCase(), i]) },
    metronome: { line: 'metronome', label: 'Metronome', words: onOff },
    backbeats: { line: 'clicks', label: 'Clicks', words: [['every beat', false], ['2 and 4', true]] },
    playNotes: { line: 'play notes', label: 'Notes', words: onOff },
    playChords: { line: 'play chords', label: 'Chords', words: onOff },
    hideNotes: { line: 'chords only', label: 'Chords only', words: onOff },
    practice: { line: 'practice', label: 'Practice', words: onOff },
    bars: { line: 'bars', label: 'Bars to practise', words: roundLengths.map(n => [String(n), n]) },
};
export const practiceKeys = Object.keys(practiceSettings) as PracticeKey[];
export const practiceNames = practiceKeys.map(key => practiceSettings[key].line);

// The three groups are what is before the value, its name, and the value
const practiceLine = new RegExp(`^(\\s*(${practiceNames.join('|').replace(/ /g, ' +')})\\s*:\\s*)([^%]*)`, 'i');

// The setting of a line, and its value as it is written; null if it is anything else
function readLine(line: string): { key: PracticeKey, before: string, value: string } | null
{
    const m = practiceLine.exec(line);
    const name = m && m[2].toLowerCase().replace(/ +/g, ' ');
    return m && { key: practiceKeys[practiceNames.indexOf(name as string)], before: m[1], value: m[3].trim() };
}

export const isPracticeLine = (line: string) => practiceLine.test(line);

function readValue(key: PracticeKey, text: string): PracticeSettings[PracticeKey] | undefined
{
    const { words } = practiceSettings[key];
    if (words)
    {
        const word = words.find(([word]) => word === text.toLowerCase().replace(/\s+/g, ' '));
        return word && word[1];
    }
    const tempo = /^\d+$/.test(text) ? Number(text) : 0;
    return tempo >= minTempo && tempo <= maxTempo ? tempo : undefined;
}

// How a value is written in the text
export function writeValue(key: PracticeKey, value: PracticeSettings[PracticeKey]): string
{
    const word = (practiceSettings[key].words || []).find(word => word[1] === value);
    return word ? word[0] : String(value);
}

// previous: the values to keep for lines that are wrong now, since they are probably being typed
export function readPracticeSettings(text: string, previous: Partial<PracticeSettings> = {}):
    { values: Partial<PracticeSettings>, error: ParseError | null }
{
    const values: Partial<PracticeSettings> = {};
    const seen: PracticeKey[] = [];
    let error: ParseError | null = null;
    text.split('\n').forEach((line, i) =>
    {
        const found = readLine(line);
        if (!found)
        {
            return;
        }
        const { key, before, value: written } = found;
        const { line: name, words, expected } = practiceSettings[key];
        const value = readValue(key, written);
        const message = seen.includes(key) ? `"${name}" is set twice`
            : value === undefined ? `"${name}" needs ${expected || (words as [string, unknown][]).map(([word]) => word).join(', ').replace(/, ([^,]*)$/, ' or $1')}`
            : null;
        if (!seen.includes(key) && (value !== undefined || previous[key] !== undefined))
        {
            Object.assign(values, { [key]: value === undefined ? previous[key] : value });
        }
        seen.push(key);
        if (message && !error)
        {
            error = { message, line: i + 1, column: before.length + 1 };
        }
    });
    return { values, error };
}

// The text with this setting, or without it if the value is null. A new one goes below the others, at the top
export function writePracticeSetting(text: string, key: PracticeKey, value: PracticeSettings[PracticeKey] | null): string
{
    const lines = text.split('\n');
    // what is below is code
    const separator = lines.findIndex(line => /^\s*---+\s*$/.test(line));
    const head = separator < 0 ? lines : lines.slice(0, separator);
    const rest = separator < 0 ? [] : lines.slice(separator);
    const isSame = (line: string) =>
    {
        const found = readLine(line);
        return found !== null && found.key === key;
    };
    const at = head.findIndex(isSame);
    if (value === null)
    {
        return head.filter(line => !isSame(line)).concat(rest).join('\n');
    }
    if (at >= 0)
    {
        // with its comment
        head[at] = head[at].replace(practiceLine, (all, before, name, old) =>
            `${before.trimRight()} ${writeValue(key, value)}${/\s*$/.exec(old)![0]}`);
    }
    else
    {
        const last = head.map(isPracticeLine).lastIndexOf(true);
        const firstLine = head.findIndex(line => !/^\s*%/.test(line));
        head.splice(last >= 0 ? last + 1 : Math.max(0, firstLine), 0, `${practiceSettings[key].line}: ${writeValue(key, value)}`);
    }
    return head.concat(rest).join('\n');
}
