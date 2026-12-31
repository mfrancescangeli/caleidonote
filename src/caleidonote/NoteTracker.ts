// A piece of sound: see pitch.ts. tone: in semitones above middle C, with decimals, or null if it is not clear
export type Reading = { tone: number | null, loudness: number };
// since: when it started, in seconds
export type HeardNote = { id: number, tone: number, since: number };

// Quieter than this there is only the noise of the room
export const silence = 0.004;
// in seconds: shorter ones are the noise at the start of a note, or mistakes
const shortest = 0.04;
// a note can be unclear for a moment without ending
const longestGap = 0.08;
// In semitones: a note has to go further than half way before it becomes the next one, so vibrato does not change it
const reach = 0.65;
// The same note is played again if it becomes this much louder, after it had become quieter.
// Without that, it is only a note that grows
const attack = 1.7;
const quieter = 0.7;

// Turns what is heard moment by moment into notes
export class NoteTracker
{
    // the one that is sounding
    current: HeardNote | null = null;
    private count = 0;
    private next: { tone: number, since: number, peak: number } | null = null;
    private lastClear = -Infinity;
    // the loudest of the current note, and the quietest after that
    private peak = 0;
    private dip = 0;

    private hasDipped = () => this.dip < this.peak * quieter;

    // time: in seconds. Gives a note when a new one is heard
    hear = ({ tone, loudness }: Reading, time: number): HeardNote | null =>
    {
        if (tone === null || loudness < silence)
        {
            if (time - this.lastClear > longestGap)
            {
                this.current = null;
                this.next = null;
            }
            return null;
        }
        this.lastClear = time;

        const { current } = this;
        const isSame = current !== null && Math.abs(tone - current.tone) < reach;
        const isAgain = isSame && this.hasDipped() && loudness > this.dip * attack;
        if (isSame && !isAgain)
        {
            this.dip = loudness > this.peak && !this.hasDipped() ? loudness : Math.min(this.dip, loudness);
            this.peak = Math.max(this.peak, loudness);
            this.next = null;
            return null;
        }
        const nearest = Math.round(tone);
        if (!isAgain)
        {
            if (!this.next || this.next.tone !== nearest)
            {
                this.next = { tone: nearest, since: time, peak: 0 };
            }
            this.next.peak = Math.max(this.next.peak, loudness);
            if (time - this.next.since < shortest)
            {
                return null;
            }
        }
        this.peak = Math.max(loudness, isAgain || !this.next ? 0 : this.next.peak);
        this.dip = loudness;
        const since = isAgain || !this.next ? time : this.next.since;
        this.next = null;
        this.current = { id: ++this.count, tone: isAgain && current ? current.tone : nearest, since };
        return this.current;
    }
}

export default NoteTracker;
