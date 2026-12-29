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
        tokens.push(...(settingLine.test(line)
            ? split(line, /(%.*)|([A-Za-z]+\s*:)|\b(pingpong|shuffle|random|by)\b|(&)/g, ['comment', 'setting', 'word', 'bar'])
            : split(line, /(%.*)|("[^"]*"?)|(\|[|\]]?)|([\^_]+|\([2-9]|-)|([A-Ga-gz][,']*)|([\d/]+)/g,
                ['comment', 'chord', 'bar', 'sign', 'note', 'length'])));
    });
    return tokens;
}

const keywords = 'const|let|var|function|return|if|else|for|while|do|of|in|new|break|continue|switch|case|default|true|false|null|undefined';
// the ones in public/scriptWorker.js
const functions = 'bar|play|fillBar|pick|walk|random|chance|shuffle|times|set|forever|chords|chordsIn|scaleIn|randomChord|line|approach';
const script = new RegExp([
    /(\/\/.*|\/\*[^]*?(?:\*\/|$))/.source,
    /('(?:\\.|[^'\\\n])*'?|"(?:\\.|[^"\\\n])*"?|`(?:\\[^]|[^`\\])*`?)/.source,
    `\\b(${keywords})\\b`,
    `\\b(${functions})(?=\\s*\\()`,
    /\b(\d+(?:\.\d+)?)\b/.source,
].join('|'), 'g');

export function highlightScript(text: string): Token[]
{
    return split(text, script, ['comment', 'string', 'keyword', 'function', 'length']);
}
