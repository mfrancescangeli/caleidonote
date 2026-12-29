// The sound stopped for a while, for example: start again from the new time
const farOff = 0.1;
const correction = 0.05;

// Clicks on time. Browsers only allow sound after a click or a key, so start() has to be called from one
export class Metronome
{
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

    // at: in the time of the page, in seconds, and a little ahead. It is the sound card that waits for it
    click = (at: number, accent: boolean): void =>
    {
        const { context } = this;
        // at first it says that it is running, but its time does not move for up to half a second.
        // A click given then would be late, so that beat is left out
        if (!context || context.state !== 'running' || context.currentTime === 0)
        {
            return;
        }
        const start = Math.max(context.currentTime, this.toSoundTime(at, context));
        const end = start + 0.05;
        const oscillator = context.createOscillator();
        const volume = context.createGain();
        oscillator.frequency.value = accent ? 1600 : 1000;
        volume.gain.setValueAtTime(accent ? 0.5 : 0.3, start);
        volume.gain.exponentialRampToValueAtTime(0.001, end);
        oscillator.connect(volume);
        volume.connect(context.destination);
        oscillator.start(start);
        oscillator.stop(end);
    }
}

export default Metronome;
