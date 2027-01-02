import fs from 'fs';
import path from 'path';
import { exerciseLibrary } from '../exercise';
import { declareMusic, readPiece } from '../piece';
import { createReader } from './ScriptRunner';

const workerSource = fs.readFileSync(path.join(__dirname, '../../../public/scriptWorker.js'), 'utf8');

// The worker without a thread of its own: gives the answer to one request
export function run(code)
{
    const sent = [];
    const scope = { postMessage: message => sent.push(message) };
    scope.importScripts = () =>
    {
        const names = Object.keys(scope);
        scope.userScript = () => new Function(...names, code)(...names.map(name => scope[name]));
    };
    new Function('self', workerSource)(scope);
    scope.onmessage({ data: { type: 'start', url: 'blob:script', library: exerciseLibrary } });
    return sent.pop();
}
export const repetitions = code =>
{
    const { items, error } = run(code);
    expect(error).toBe(undefined);
    return items.map(createReader());
};
// The same for a whole text, with what is above the code
export const pieceRepetitions = text =>
{
    const { ok, piece, error: textError } = readPiece(text);
    expect({ ok, textError }).toEqual({ ok: true, textError: undefined });
    const { items, error } = run(declareMusic(piece.music) + piece.code);
    expect(error).toBe(undefined);
    return items.map(createReader({ ...piece.pattern, music: piece.music }));
};
