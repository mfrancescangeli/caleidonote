import { generatePattern, Repetition } from '../pattern/generatePattern';
import { parseChordName, parseNote, parsePattern } from '../pattern/parsePattern';
import { ChordItem, Meter, Pattern, Tuplet } from '../pattern/types';
import { BarEvent, writeBar } from './writeBar';

// line: in the script, if it is known
export type ScriptError = { message: string, line: number | null };

type Options = { [name: string]: unknown };
type ItemEvent = { rest: boolean, ticks: number, tuplet: Tuplet | null, tied: boolean, note?: string };
// What the worker sends: see public/scriptWorker.js
export type ScriptItem = { line: number | null, options: Options } &
    ({ kind: 'play', text: string } | { kind: 'bar', events: ItemEvent[], chords: { at: number, name: string }[], meter: Meter });
type MusicMessage = { type: 'music', items: ScriptItem[], error?: ScriptError };

// Enough to fill a wide screen when zoomed out
const itemsAhead = 200;
const maxSeconds = 4;

const settingNames = ['signature', 'key', 'mode', 'move', 'transpose'];

function parse(text: string, options: Options): Pattern
{
    const settings = settingNames.filter(name => options[name] !== undefined).map(name => `${name}: ${options[name]}\n`);
    const result = parsePattern(settings.join('') + text);
    if (!result.ok)
    {
        throw new Error(result.error.message);
    }
    return result.pattern;
}

export function toRepetition(item: ScriptItem): Repetition
{
    if (item.kind === 'play')
    {
        return generatePattern(parse(item.text, item.options)).next().value;
    }
    const events = item.events.map((event): BarEvent => event.rest
        ? { rest: true, ticks: event.ticks, tuplet: event.tuplet }
        : { rest: false, ticks: event.ticks, tuplet: event.tuplet, tied: event.tied, pitch: parseNote(event.note as string) });
    const chords = item.chords.map(({ at, name }) => ({ at, chord: parseChordName(name) as ChordItem }));
    const lick = writeBar(events, item.meter, chords);
    // any note will do: only the settings matter
    const { groups, signature } = parse('C', item.options);
    return { ...generatePattern({ groups, signature, lick }).next().value, meter: item.meter };
}

const createDefaultWorker = () => new Worker(`${process.env.PUBLIC_URL}/scriptWorker.js?v=4`);

// Runs a script in a worker, and keeps some music ready so that the score never has to wait
export class ScriptRunner
{
    private onReady: () => void;
    private onError: (error: ScriptError) => void;
    private worker: Worker;
    private url: string;
    private ready: Repetition[] = [];
    private started = false;
    private waiting = true;
    private stopped = false;
    private timer: number | undefined;

    // onReady: there is music to play. onError can also come later, since scripts can do something new each time
    constructor(code: string, onReady: () => void, onError: (error: ScriptError) => void, createWorker = createDefaultWorker)
    {
        this.onReady = onReady;
        this.onError = onError;
        // on the same line, so that lines keep their number
        this.url = URL.createObjectURL(new Blob([`self.userScript = function () {${code}\n};`], { type: 'text/javascript' }));
        this.worker = createWorker();
        this.worker.onmessage = ({ data }) => data.type === 'ready' ? this.request('start') : this.receive(data);
        this.worker.onerror = event =>
        {
            event.preventDefault();
            this.fail(event.message
                ? { message: event.message.replace(/^(Uncaught )?(SyntaxError: )?(Failed to execute 'importScripts'[^:]*: )?/, ''), line: event.filename === this.url ? event.lineno : null }
                : { message: 'The script could not be started', line: null });
        };
    }

    // undefined if there is nothing yet
    next = (): Repetition | undefined =>
    {
        const result = this.ready.shift();
        if (this.ready.length < itemsAhead && !this.waiting && !this.stopped)
        {
            this.request('more');
        }
        return result;
    }

    stop = () =>
    {
        this.stopped = true;
        window.clearTimeout(this.timer);
        this.worker.terminate();
        URL.revokeObjectURL(this.url);
    }

    private request = (type: 'start' | 'more') =>
    {
        this.waiting = true;
        this.timer = window.setTimeout(() =>
            this.fail({ message: 'The script takes too long. Is there a loop that never ends?', line: null }), maxSeconds * 1000);
        this.worker.postMessage({ type, url: this.url });
    }

    private receive = ({ items, error }: MusicMessage) =>
    {
        if (this.stopped)
        {
            return;
        }
        window.clearTimeout(this.timer);
        for (const item of items)
        {
            try
            {
                this.ready.push(toRepetition(item));
            }
            catch (e)
            {
                this.fail({ message: e.message, line: item.line });
                return;
            }
        }
        if (error)
        {
            this.fail(error);
            return;
        }
        if (this.ready.length < itemsAhead)
        {
            this.request('more');
        }
        else
        {
            this.waiting = false;
        }
        if (!this.started)
        {
            this.started = true;
            this.onReady();
        }
    }

    // What is ready already can still be played
    private fail = (error: ScriptError) =>
    {
        if (!this.stopped)
        {
            this.stop();
            this.onError(error);
        }
    }
}

export default ScriptRunner;
