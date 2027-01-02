import { splitPiece } from './piece';
import { isPracticeLine, practiceNames } from './practiceSettings';

// Works out where a cheatsheet entry goes in the pattern text, so that a click gives a valid
// pattern wherever the cursor is.

export type SnippetKind =
    'notes' |    // at the cursor
    'setting' |  // replaces the same setting, or goes on a new line above the notes
    'order' |    // at the end of the setting under the cursor, or of the last one
    'comment' |  // at the end of the line
    'code' |     // at the cursor, or at the end of the code
    'pattern';   // replaces everything

export type Snippet = { kind: SnippetKind, text: string };

export type Selection = { start: number, end: number };

// Replace the text between start and end
export type Edit = Selection & { text: string };

type Setting = Selection & { name: string };
type Line = Selection & { codeEnd: number, isSetting: boolean, isBlank: boolean };

const settingStart = new RegExp(`^\\s*(${practiceNames.join('|')}|[A-Za-z]+)\\s*:`);
const orderAtEnd = /\s+(pingpong|shuffle|random)$/;

// Code that can be all of the code, and not only a part of it
export const playsAlone = (code: string): boolean => /;$/.test(code) && /\b(bar|play|exercise)\(/.test(code);

function readLines(text: string): Line[]
{
    let start = 0;
    return text.split('\n').map(line =>
    {
        const code = line.replace(/%.*$/, '');
        const result = {
            start,
            end: start + line.length,
            codeEnd: start + code.length,
            isSetting: settingStart.test(code),
            isBlank: !code.trim()
        };
        start += line.length + 1;
        return result;
    });
}

// Settings joined with & are listed separately, without the spaces around them
function readSettings(text: string, lines: Line[]): Setting[]
{
    const settings: Setting[] = [];
    lines.filter(line => line.isSetting).forEach(line =>
    {
        let start = line.start;
        text.slice(line.start, line.codeEnd).split('&').forEach(part =>
        {
            const m = settingStart.exec(part);
            if (m)
            {
                const from = start + part.length - part.trimLeft().length;
                settings.push({ name: m[1], start: from, end: from + part.trim().length });
            }
            start += part.length + 1;
        });
    });
    return settings;
}

export function insertSnippet(all: string, selection: Selection, snippet: Snippet): Edit
{
    if (snippet.kind === 'pattern')
    {
        return { start: 0, end: all.length, text: snippet.text };
    }
    const { head: text, code } = splitPiece(all);
    if (snippet.kind === 'code')
    {
        const codeStart = all.length - (code || '').length;
        if (code !== null && selection.start >= codeStart)
        {
            return { ...selection, text: snippet.text };
        }
        const before = code === null ? (text && !text.endsWith('\n') ? '\n---\n' : '---\n') : code && !code.endsWith('\n') ? '\n' : '';
        return { start: all.length, end: all.length, text: before + snippet.text };
    }
    // not in the code
    selection = { start: Math.min(selection.start, text.length), end: Math.min(selection.end, text.length) };
    const lines = readLines(text);
    const settings = readSettings(text, lines);
    const lineAt = (position: number) => lines.filter(line => line.start <= position).pop() as Line;
    const line = lineAt(selection.start);
    const last = lines[lines.length - 1];

    switch (snippet.kind)
    {
        case 'setting':
        {
            const name = (settingStart.exec(snippet.text) as RegExpExecArray)[1];
            const same = settings.find(s => s.name === name || (name !== 'L' && s.name.toLowerCase() === name));
            if (same)
            {
                return { start: same.start, end: same.end, text: snippet.text };
            }
            const notes = lines.find(l => !l.isSetting && !l.isBlank);
            if (notes)
            {
                return { start: notes.start, end: notes.start, text: snippet.text + '\n' };
            }
            return { start: last.end, end: last.end, text: (last.start === last.end ? '' : '\n') + snippet.text };
        }

        case 'order':
        {
            // these have a single value, so no order
            const ordered = settings.filter(s => !isPracticeLine(`${s.name}:`) && s.name !== 'L' && s.name.toLowerCase() !== 'signature');
            const target = ordered.find(s => s.start <= selection.start && selection.start <= s.end) || ordered.pop();
            if (!target)
            {
                return insertSnippet(text, selection, { kind: 'setting', text: `key: chromatic ${snippet.text}` });
            }
            const old = orderAtEnd.exec(text.slice(target.start, target.end));
            return { start: target.end - (old ? old[0].length : 0), end: target.end, text: ' ' + snippet.text };
        }

        case 'comment':
        {
            const before = line.start === line.end ? '' : ' ';
            return { start: line.end, end: line.end, text: before + snippet.text };
        }

        default:
        {
            const inNotes = !line.isSetting && selection.start <= line.codeEnd && lineAt(selection.end) === line;
            if (inNotes)
            {
                return { ...selection, text: snippet.text };
            }
            // a setting or a comment cannot hold notes, so they go after everything else
            const newLine = last.isSetting || last.codeEnd < last.end;
            return { start: last.end, end: last.end, text: (newLine ? '\n' : '') + snippet.text };
        }
    }
}
