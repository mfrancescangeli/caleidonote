// The sound stopped for a while, for example: start again from the new time
const farOff = 0.1;
const correction = 0.05;

const middleC = 261.63;
// All in seconds
const attack = 0.005;
const release = 0.04;       // how quickly a note ends
const cutOff = 0.01;        // the same, when everything stops
const gap = 0.02;           // so that repeated notes can be told apart

// The clicks of the metronome and the notes, on time.
// Browsers only allow sound after a click or a key, so start() has to be called from one
export class Sound
{
    // everything goes through here, and stops with it
    private output: GainNode | null = null;
    private context: AudioContext | null = null;
    // what to add to the time of the page to get the one of the sound card, in seconds
    private offset: number | null = null;

    start = (): void =>
    {
        const Context = window.AudioContext || (window as any).webkitAudioContext;
        if (!this.context && Context)
        {
            this.context = new Context();
        }
        if (this.context)
        {
            this.context.resume();
        }
    }

    // The time of the sound card goes forward by small steps, so a single reading would make clicks uneven
    private toSoundTime = (seconds: number, context: AudioContext): number =>
    {
        const reading = context.currentTime - window.performance.now()/1000;
        const isFar = this.offset === null || Math.abs(reading - this.offset) > farOff;
        this.offset = isFar ? reading : this.offset as number + (reading - (this.offset as number)) * correction;
        return seconds + this.offset;
    }

    // null if nothing can be heard on time yet.
    // At first the sound card says that it is running, but its time does not move for up to half a second.
    // What is given then would be late, so it is left out
    private ready = (): { context: AudioContext, output: GainNode } | null =>
    {
        const { context } = this;
        if (!context || context.state !== 'running' || context.currentTime === 0)
        {
            return null;
        }
        if (!this.output)
        {
            this.output = context.createGain();
            this.output.connect(context.destination);
        }
        return { context, output: this.output };
    }

    // at: in the time of the page, in seconds, and a little ahead. It is the sound card that waits for it
    click = (at: number, accent: boolean): void =>
    {
        const ready = this.ready();
        if (!ready)
        {
            return;
        }
        const { context, output } = ready;
        const start = Math.max(context.currentTime, this.toSoundTime(at, context));
        const end = start + 0.05;
        const oscillator = context.createOscillator();
        const volume = context.createGain();
        oscillator.frequency.value = accent ? 1600 : 1000;
        volume.gain.setValueAtTime(accent ? 0.5 : 0.3, start);
        volume.gain.exponentialRampToValueAtTime(0.001, end);
        oscillator.connect(volume);
        volume.connect(output);
        oscillator.start(start);
        oscillator.stop(end);
    }

    // tone: semitones above middle C. at: as in click. A little like an electric piano: the note gets softer
    // while it lasts, and what makes it bright goes away first. The louder it is, the brighter: 1 is normal
    note = (at: number, seconds: number, tone: number, loudness: number = 1, legato: boolean = false): void =>
    {
        const ready = this.ready();
        if (!ready)
        {
            return;
        }
        const { context, output } = ready;
        const start = Math.max(context.currentTime, this.toSoundTime(at, context));
        const end = start + (legato ? seconds : Math.max(seconds - gap, seconds / 2));
        const play = (type: OscillatorType, times: number, level: number, fade: number) =>
        {
            const oscillator = context.createOscillator();
            const volume = context.createGain();
            oscillator.type = type;
            oscillator.frequency.value = middleC * Math.pow(2, tone / 12) * times;
            volume.gain.setValueAtTime(0, start);
            volume.gain.linearRampToValueAtTime(level, start + attack);
            volume.gain.setTargetAtTime(0, start + attack, fade);
            volume.gain.setTargetAtTime(0, end, release);
            oscillator.connect(volume);
            volume.connect(output);
            oscillator.start(start);
            oscillator.stop(end + 6 * release);
        };
        play('triangle', 1, 0.3 * loudness, 1.5);
        play('sine', 2, 0.08 * loudness * loudness, 0.4);
        play('sine', 4, 0.04 * loudness * loudness, 0.12);
    }

    // Also what was given ahead and has not started yet
    stop = (): void =>
    {
        if (this.context && this.output)
        {
            this.output.gain.setTargetAtTime(0, this.context.currentTime, cutOff);
            this.output = null;
        }
    }
}

export default Sound;
