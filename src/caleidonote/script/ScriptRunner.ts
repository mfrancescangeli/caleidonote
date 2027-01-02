import { generatePattern, initialStep, Repetition } from '../pattern/generatePattern';
import { parseChordName, parseNote, parsePattern } from '../pattern/parsePattern';
import { generateSteps, Step } from '../pattern/sequence';
import { ChordItem, Meter, Pattern, Setting, Tuplet } from '../pattern/types';
import { exerciseLibrary } from '../exercise';
import { declareMusic } from '../piece';
import { BarEvent, writeBar } from './writeBar';

// line: in the script, if it is known
export type ScriptError = { message: string, line: number | null };

type Options = { [name: string]: unknown };
type ItemEvent = { rest: boolean, ticks: number, tuplet: Tuplet | null, tied: boolean, note?: string };
// What the worker sends: see public/scriptWorker.js
// pass: how many times the code had started again
export type ScriptItem = { line: number | null, pass: number, options: Options } &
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

// What is written above the code: settings for everything that it plays, and music that it can use by name
export type Above = { groups: Setting[][], signature: number | null, music: { [name: string]: string } };
const nothingAbove: Above = { groups: [], signature: null, music: {} };

function toRepetition(item: ScriptItem, step: Step, signature: number | null): Repetition
{
    const play = (pattern: Pattern): Repetition =>
        generatePattern({ ...pattern, signature: pattern.signature === null ? signature : pattern.signature }, undefined, step).next().value;
    if (item.kind === 'play')
    {
        return play(parse(item.text, item.options));
    }
    const events = item.events.map((event): BarEvent => event.rest
        ? { rest: true, ticks: event.ticks, tuplet: event.tuplet }
        : { rest: false, ticks: event.ticks, tuplet: event.tuplet, tied: event.tied, pitch: parseNote(event.note as string) });
    const chords = item.chords.map(({ at, name }) => ({ at, chord: parseChordName(name) as ChordItem }));
    const lick = writeBar(events, item.meter, chords);
    // any note will do: only the settings matter
    return { ...play({ ...parse('C', item.options), lick }), meter: item.meter };
}

// The settings above change every time the code starts again, as they do every time a pattern does
export function createReader({ groups, signature }: Above = nothingAbove): (item: ScriptItem) => Repetition
{
    const steps = generateSteps(groups, initialStep, Math.random);
    let pass: number | null = null;
    let step = initialStep;
    let isTied = false;
    return item =>
    {
        if (item.pass !== pass)
        {
            if (isTied && groups.length > 0)
            {
                throw new Error('The last bar ends with a tie, but the settings above the code change what comes next');
            }
            pass = item.pass;
            step = steps.next().value;
        }
        isTied = item.kind === 'bar' && item.events[item.events.length - 1].tied;
        return toRepetition(item, step, signature);
    };
}

const createDefaultWorker = () => new Worker(`${process.env.PUBLIC_URL}/scriptWorker.js?v=7`);

// Runs a script in a worker, and keeps some music ready so that the score never has to wait
export class ScriptRunner
{
    private onReady: () => void;
    private onError: (error: ScriptError) => void;
    private worker: Worker;
    private url: string;
    private read: (item: ScriptItem) => Repetition;
    private ready: Repetition[] = [];
    private started = false;
    private waiting = true;
    private stopped = false;
    private timer: number | undefined;

    // onReady: there is music to play. onError can also come later, since scripts can do something new each time
    constructor(code: string, onReady: () => void, onError: (error: ScriptError) => void,
        above: Above = nothingAbove, createWorker = createDefaultWorker)
    {
        this.read = createReader(above);
        this.onReady = onReady;
        this.onError = onError;
        // on the same line, so that lines keep their number
        this.url = URL.createObjectURL(new Blob([`self.userScript = function () {${declareMusic(above.music)}${code}\n};`], { type: 'text/javascript' }));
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
        this.worker.postMessage(type === 'start' ? { type, url: this.url, library: exerciseLibrary } : { type });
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
                this.ready.push(this.read(item));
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
