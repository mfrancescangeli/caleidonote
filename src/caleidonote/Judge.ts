import Note from './PaintElements/Note';
import { mod } from './PaintElements/Utils';
import { nameOf } from './noteNames';
import { Reading } from './NoteTracker';

// Times are in seconds, in the time of the page. Tones are as they sound, in semitones above middle C.
// transpose: from what is written to what sounds. name, chord: as written. symbols: more than one if they are tied
export type ExpectedNote = { at: number, length: number, tone: number, transpose: number, name: string, chord: string, symbols: Note[] };
export type PlayedNote = { at: number, tone: number };

// unsure: something was heard, but not clearly enough to say. skipped: nobody was playing
export type Result = 'right' | 'wrong' | 'missed' | 'unsure' | 'skipped';
// played: the name of what was played instead, if it was wrong. distance: from the written note to it, in semitones.
// For who plays everything in another octave, it is as if it was in the one of the score
export type Verdict = { note: ExpectedNote, result: Result, played: string | null, distance: number };

// How far from its time a note can be played
const reach = 0.35;
const wrongReach = 0.25;
// The time from when a note should be heard until the page knows what was played: it learns it from the right notes
const usualLag = 0.08;
const shortestLag = -0.1;
const longestLag = 0.4;
const lagsKept = 15;
const octavesKept = 5;
// How long to wait before deciding. A right note could still be the next one, played early
const waitRight = 0.2;
const waitOthers = 0.5;
// Without any note for this long, nobody is playing
const playingFor = 3;

// How bad each explanation of what was played is: the best one is the one with the least of them. A wrong note is
// better than a missed one and another that has nothing to do with it, but only if they are close
const cost = { wrong: 1, missed: 0.8, extra: 0.6, late: 0.5 };

const mistakesKept = 5;
// Chords with fewer notes than this say nothing yet
const enoughNotes = 4;
const wellKnown = 0.9;

const isSameNote = (a: number, b: number) => mod(a - b, 12) === 0;

// Compares what is played with what is written. It does not look at the octave, which is easy to mistake,
// nor at how early or late notes are
export class Judge
{
    // it changes with every verdict
    version = 0;
    counts = { right: 0, wrong: 0, missed: 0, unsure: 0 };
    // the last ones, the newest first
    mistakes: Verdict[] = [];
    // in a round every note counts, even if nobody is playing
    isRound = false;
    private chords: { [name: string]: { right: number, total: number } } = {};
    private expected: ExpectedNote[] = [];
    private played: PlayedNote[] = [];
    private lastPlayed: number[] = [];
    private sound: (Reading & { time: number })[] = [];
    private lags: number[] = [];
    // how much higher than written the last right notes were
    private octaves: number[] = [];

    // for another piece
    reset = (isRound = false): void =>
    {
        this.isRound = isRound;
        this.expected = [];
        this.startAgain();
    }

    startAgain = (): void =>
    {
        this.counts = { right: 0, wrong: 0, missed: 0, unsure: 0 };
        this.mistakes = [];
        this.chords = {};
        ++this.version;
    }

    // whether there are notes that have not been decided yet
    isWaiting = (): boolean => this.expected.length > 0;

    // In order, and at least as early as notes can be played
    expect = (note: ExpectedNote): void =>
    {
        this.expected.push(note);
    }

    // What has not come yet will not come at the time it was expected
    pause = (now: number): void =>
    {
        this.expected = this.expected.filter(({ at }) => at <= now);
    }

    hear = (readings: (Reading & { time: number })[]): void =>
    {
        this.sound.push(...readings);
    }

    play = (note: PlayedNote): void =>
    {
        this.played.push(note);
        this.lastPlayed.push(note.at);
    }

    private lag = (): number =>
    {
        if (this.lags.length < 3)
        {
            return usualLag;
        }
        const sorted = [...this.lags].sort((a, b) => a - b);
        return Math.min(longestLag, Math.max(shortestLag, sorted[Math.floor(sorted.length / 2)]));
    }

    private octave = (): number =>
        this.octaves.length < 3 ? 0 : [...this.octaves].sort((a, b) => a - b)[Math.floor(this.octaves.length / 2)];

    // Which of the played notes the first expected one is, or -1. It depends on all the others: they are in the same order
    private match = (): number =>
    {
        const { expected, played } = this;
        const lag = this.lag();
        // from each expected and played note to the end
        const best = Array.from({ length: expected.length + 1 }, (_, i) => Array.from({ length: played.length + 1 }, (__, j) =>
            (expected.length - i) * cost.missed + (played.length - j) * cost.extra));
        const pair = (i: number, j: number) =>
        {
            const isRight = isSameNote(expected[i].tone, played[j].tone);
            const distance = Math.abs(played[j].at - expected[i].at - lag);
            return distance > (isRight ? reach : wrongReach) ? Infinity
                : (isRight ? 0 : cost.wrong) + cost.late * distance / reach + best[i + 1][j + 1];
        };
        for (let i = expected.length - 1; i >= 0; --i)
        {
            for (let j = played.length - 1; j >= 0; --j)
            {
                best[i][j] = Math.min(pair(i, j), best[i + 1][j] + cost.missed, best[i][j + 1] + cost.extra);
            }
        }
        for (let j = 0; j < played.length; ++j)
        {
            if (pair(0, j) <= best[0][j])
            {
                return j;
            }
            if (best[1][j] + cost.missed <= best[0][j])
            {
                return -1;
            }
        }
        return -1;
    }

    // Whether there was a sound that could have been this note. The same note twice can be heard as a long one
    private isUnsure = ({ at, length, tone }: ExpectedNote): boolean =>
    {
        const from = at + this.lag();
        const heard = this.sound.filter(({ time }) => time >= from && time < from + Math.min(length, 0.4));
        const possible = heard.filter(one => one.loudness > 0 && (one.tone === null || isSameNote(Math.round(one.tone), tone)));
        return possible.length > 0 && possible.length >= heard.length * 0.4;
    }

    // What is known by now, in order
    decide = (now: number): Verdict[] =>
    {
        const verdicts: Verdict[] = [];
        while (this.expected.length > 0)
        {
            const note = this.expected[0];
            const age = now - note.at - this.lag();
            if (age < waitRight)
            {
                break;
            }
            const index = this.match();
            const played = index >= 0 ? this.played[index] : null;
            const isRight = played !== null && isSameNote(played.tone, note.tone);
            if (!isRight && age < waitOthers)
            {
                break;
            }
            this.expected.shift();
            if (played)
            {
                this.played.splice(0, index + 1);
            }
            if (played && isRight)
            {
                this.lags = this.lags.concat(played.at - note.at).slice(-lagsKept);
                this.octaves = this.octaves.concat(Math.round((played.tone - note.tone) / 12)).slice(-octavesKept);
            }
            const isPlaying = this.lastPlayed.some(at => at > note.at - playingFor && at <= note.at + this.lag());
            const result = isRight ? 'right' : played ? 'wrong' : this.isUnsure(note) ? 'unsure' : isPlaying || this.isRound ? 'missed' : 'skipped';
            verdicts.push({ note, result, played: played && !isRight ? nameOf(played.tone - note.transpose, note.name) : null,
                distance: played && !isRight ? played.tone - note.tone - 12 * this.octave() : 0 });
        }
        verdicts.forEach(this.count);

        // what is too old for anything that is still to come
        const oldest = (this.expected.length > 0 ? Math.min(now, this.expected[0].at) : now) + this.lag() - reach;
        this.played = this.played.filter(({ at }) => at >= oldest - 0.5);
        this.lastPlayed = this.lastPlayed.filter(at => at > oldest - playingFor - 1);
        this.sound = this.sound.filter(({ time }) => time > oldest - 1);
        return verdicts;
    }

    private count = (verdict: Verdict): void =>
    {
        const { note, result } = verdict;
        if (result === 'skipped')
        {
            return;
        }
        ++this.version;
        ++this.counts[result];
        if (result === 'unsure')
        {
            return;
        }
        if (result !== 'right')
        {
            this.mistakes = [verdict].concat(this.mistakes).slice(0, mistakesKept);
        }
        if (note.chord)
        {
            const chord = this.chords[note.chord] = this.chords[note.chord] || { right: 0, total: 0 };
            ++chord.total;
            chord.right += result === 'right' ? 1 : 0;
        }
    }

    // The chords with the most mistakes, the worst first
    weakest = (count: number): { name: string, right: number, total: number }[] =>
    {
        return Object.keys(this.chords).map(name => ({ name, ...this.chords[name] }))
            .filter(({ right, total }) => total >= enoughNotes && right / total < wellKnown)
            .sort((a, b) => a.right / a.total - b.right / b.total)
            .slice(0, count);
    }
}

export default Judge;
