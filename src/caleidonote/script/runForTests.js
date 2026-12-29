import fs from 'fs';
import path from 'path';
import { toRepetition } from './ScriptRunner';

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
    scope.onmessage({ data: { type: 'start', url: 'blob:script' } });
    return sent.pop();
}
export const repetitions = code =>
{
    const { items, error } = run(code);
    expect(error).toBe(undefined);
    return items.map(toRepetition);
};
