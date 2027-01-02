import fs from 'fs';
import path from 'path';
import { highlightPattern, highlightPiece, highlightScript } from './highlight';
import { codeExamples, examples } from './savedPatterns';

const show = tokens => tokens.filter(t => t.kind !== 'plain').map(t => `${t.kind}:${t.text}`);

it('never changes the text', () =>
{
    const odd = ['', '\n\n', '"open', "'open", '/* open', '`a\nb', '%', 'key:', '^', 'x ? é 音 \\', "'a\\'b' // c", 'a\n---\n', '---', '---\n\n', 'lick = C\n ---- \nbar(', 'a / b / c'];
    [...examples, ...codeExamples].map(e => e.text).concat(odd).forEach(text =>
        [highlightPattern, highlightScript, highlightPiece].forEach(highlight =>
            expect(highlight(text).map(t => t.text).join('')).toBe(text)));
});

it('colours patterns', () =>
{
    expect(show(highlightPattern('key: C D & move: 0..7 shuffle % up')))
        .toEqual(['setting:key:', 'bar:&', 'setting:move:', 'word:shuffle', 'comment:% up']);
    expect(show(highlightPattern('"Dm7" ^F2 (3CDE | z4 c\'-c')))
        .toEqual(['chord:"Dm7"', 'sign:^', 'note:F', 'length:2', 'sign:(3', 'note:C', 'note:D', 'note:E', 'bar:|',
            'note:z', 'length:4', "note:c'", 'sign:-', 'note:c']);
});

it('colours scripts', () =>
{
    expect(show(highlightScript("const bar1 = pick('C D'); // bar(1)\nbar(\"x4\", 12);")))
        .toEqual(['keyword:const', 'function:pick', "string:'C D'", 'comment:// bar(1)', 'function:bar', 'string:"x4"', 'length:12']);
});

it('knows every function that scripts can use', () =>
{
    const scope = { postMessage: () => {} };
    new Function('self', fs.readFileSync(path.join(__dirname, '../../public/scriptWorker.js'), 'utf8'))(scope);
    Object.keys(scope).filter(name => !['postMessage', 'onmessage'].includes(name)).forEach(name =>
        expect(show(highlightScript(`${name}(`))).toEqual([`function:${name}`]));
});
