import { nameLine } from './pattern/names';
import { splitPiece } from './piece';
import { isPracticeLine } from './practiceSettings';
import { functionNames, keywords } from './script/names';

// Splits a pattern or a script into coloured parts. It never fails, whatever the text is, and the
// parts put together are the text again.

export type TokenKind = 'plain' | 'comment' | 'setting' | 'word' | 'chord' | 'note' | 'length' | 'sign' | 'bar' |
    'string' | 'keyword' | 'function';
export type Token = { text: string, kind: TokenKind };

// Each group of the expression, in order, is one kind. What is in none of them is plain
function split(text: string, expression: RegExp, kinds: TokenKind[]): Token[]
{
    const tokens: Token[] = [];
    let end = 0;
    const plainUntil = (index: number) =>
    {
        if (index > end)
        {
            tokens.push({ text: text.slice(end, index), kind: 'plain' });
        }
    };
    text.replace(expression, (found: string, ...rest: any[]) =>
    {
        const index: number = rest[kinds.length];
        plainUntil(index);
        tokens.push({ text: found, kind: kinds[rest.slice(0, kinds.length).findIndex(group => group !== undefined)] });
        end = index + found.length;
        return found;
    });
    plainUntil(text.length);
    return tokens;
}

const settingLine = /^\s*[A-Za-z]+\s*:/;

export function highlightPattern(text: string): Token[]
{
    const tokens: Token[] = [];
    text.split(/(\n)/).forEach(line =>
    {
        if (isPracticeLine(line))
        {
            tokens.push(...split(line, /(%.*)|(^[A-Za-z ]+\s*:)|(\S+)/g, ['comment', 'setting', 'word']));
            return;
        }
        const named = nameLine.exec(line);
        if (named)
        {
            tokens.push({ text: named[0], kind: 'keyword' });
            line = line.slice(named[0].length);
        }
        tokens.push(...(settingLine.test(line)
            ? split(line, /(%.*)|([A-Za-z]+\s*:)|\b(pingpong|shuffle|random|by)\b|(&)/g, ['comment', 'setting', 'word', 'bar'])
            : split(line, /(%.*)|("[^"]*"?)|(\|[|\]]?)|([\^_]+|\([2-9]|-)|([A-Ga-gz][,']*)|([\d/]+)/g,
                ['comment', 'chord', 'bar', 'sign', 'note', 'length'])));
    });
    return tokens;
}

const script = new RegExp([
    /(\/\/.*|\/\*[^]*?(?:\*\/|$))/.source,
    /('(?:\\.|[^'\\\n])*'?|"(?:\\.|[^"\\\n])*"?|`(?:\\[^]|[^`\\])*`?)/.source,
    `\\b(${keywords.join('|')})\\b`,
    `\\b(${functionNames.join('|')})(?=\\s*\\()`,
    /\b(\d+(?:\.\d+)?)\b/.source,
].join('|'), 'g');

export function highlightScript(text: string): Token[]
{
    return split(text, script, ['comment', 'string', 'keyword', 'function', 'length']);
}

// Everything: what is above the line of dashes as a pattern, and what is below as code
export function highlightPiece(text: string): Token[]
{
    const { head, code } = splitPiece(text);
    return code === null ? highlightPattern(text)
        : [...highlightPattern(head), { text: text.slice(head.length, text.length - code.length), kind: 'bar' }, ...highlightScript(code)];
}
