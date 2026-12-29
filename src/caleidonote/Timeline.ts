// A beat of the music. time: in crotchets from the beginning. x: where it is written, in score units.
// accent: the first one of a bar. backbeat: 2 and 4, or the like in other bars
export type Beat = { time: number, x: number, accent: boolean, backbeat?: boolean };

// A note as it is heard: tied notes are only one. time and duration: in crotchets. tone: semitones above middle C.
// open: it is tied to a note that is not laid out yet, so it can become longer
export type SoundingNote = { time: number, duration: number, tone: number, open: boolean };

// The score starts moving before the first note arrives, at this distance for each crotchet
const leadInDistance = 80;
const leadInBeats = 12;

const tolerance = 1/64;

const harmonicMean = (a: number, b: number) => 2 * a * b / (a + b);

// Where the score has to be at any time. Music is not written in proportion to its length, so the score cannot
// slide at the same speed all the time: it is in the right place at every beat, and changes speed smoothly between them
export class Timeline
{
    private beats: Beat[] = [];
    private first: Beat | null = null;

    add = (beats: Beat[]): void =>
    {
        if (!this.first && beats.length > 0)
        {
            const first = this.first = beats[0];
            for (let i = leadInBeats; i > 0; --i)
            {
                this.beats.push({ time: first.time - i, x: first.x - i * leadInDistance, accent: false });
            }
        }
        this.beats.push(...beats);
    }

    applyOffset = (offset: number): void =>
    {
        this.beats.forEach(beat => { beat.x += offset; });
    }

    // The time to start from, to have this x in the right place. null if there is no music yet
    startAt = (x: number): number | null =>
    {
        return this.first && this.first.time - Math.min(leadInBeats - 2, Math.max(0, (this.first.x - x) / leadInDistance));
    }

    // null if it takes more beats to know. Time only goes forward: what is past is forgotten
    positionAt = (time: number): number | null =>
    {
        const { beats } = this;
        while (beats.length > 3 && beats[2].time <= time)
        {
            beats.shift();
        }
        if (beats.length < 4)
        {
            return null;
        }
        // from b to c; the ones around them give the speed at both ends
        const [a, b, c, e] = beats;
        const speed = (from: Beat, to: Beat) => (to.x - from.x) / (to.time - from.time);
        const length = c.time - b.time;
        const start = harmonicMean(speed(a, b), speed(b, c)) * length;
        const end = harmonicMean(speed(b, c), speed(c, e)) * length;
        const t = (time - b.time) / length;
        const s = 1 - t;
        return b.x * (1 + 2*t) * s*s + start * t * s*s + c.x * t*t * (3 - 2*t) - end * t*t * s;
    }

    // The beat that this time is in. null if it takes more beats to know.
    // The length is 0 if it is past and forgotten: more beats would never help
    beatAt = (time: number): { start: number, length: number } | null =>
    {
        const next = this.beats.findIndex(beat => beat.time > time + tolerance);
        if (next < 1)
        {
            return next === 0 ? { start: time, length: 0 } : null;
        }
        return { start: this.beats[next - 1].time, length: this.beats[next].time - this.beats[next - 1].time };
    }

    // Only the beats of the music, not the ones before it
    between = (after: number, until: number): Beat[] =>
    {
        const { first } = this;
        return first ? this.beats.filter(({ time }) => time >= first.time && time > after && time <= until) : [];
    }
}

export default Timeline;
