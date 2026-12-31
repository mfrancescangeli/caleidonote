import { findPitch, frequencyOf, halve, loudness, toneOf } from './pitch';
import { Reading, Room } from './NoteTracker';

// Less clear than this, it says that it does not know. The breath in the sound of a flute makes it a lot less clear
const clearEnough = 0.7;
// In Hz. What is above the notes is mostly breath, and what is below is the rumble of the room: without them notes are
// much clearer. The clicks of the metronome are above too, so they are not heard: see Sound.tick
const above = 2500;
const below = 60;
const belowBass = 30;
// In semitones above middle C. Lower notes take longer to be recognised, so it only looks for them if they are needed
const lowest = -22;         // the D below the low E of a guitar
const lowestInBass = -34;   // the D below the low E of a bass
const highest = 38;

const reasons: { [name: string]: string } =
{
    NotAllowedError: 'The microphone is blocked. Allow it for this page in the browser, then turn it on again',
    NotFoundError: 'No microphone found',
    NotReadableError: 'The microphone cannot be used: maybe another app has it',
};

// It listens this often, in seconds, even if the page is slower than that
const step = 0.015;
// What the browser remembers, in samples: a third of a second. If the page stops for longer, some is lost
const memory = 16384;

// What it hears never leaves this page
export class Microphone
{
    private context: AudioContext | null = null;
    private stream: MediaStream | null = null;
    private analyser: AnalyserNode | null = null;
    private rumble: BiquadFilterNode[] = [];
    private room = new Room();
    // its name, to know which one it is
    name = '';
    private samples = new Float32Array(memory);
    // in the time of the sound card
    private heardUntil = 0;
    private isStopped = false;

    // It can take long, since the browser asks first. If it does not work, the message of the error says why
    start = async (): Promise<void> =>
    {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
        {
            throw new Error('This browser cannot use the microphone here');
        }
        let stream: MediaStream;
        try
        {
            // these are made for speech, and spoil music
            stream = await navigator.mediaDevices.getUserMedia(
                { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
        }
        catch (error)
        {
            throw new Error(reasons[error.name] || 'The microphone does not work');
        }
        if (this.isStopped)
        {
            stream.getTracks().forEach(track => track.stop());
            return;
        }
        this.stream = stream;
        this.name = stream.getAudioTracks()[0].label;
        const context = this.context = new ((window as any).AudioContext || (window as any).webkitAudioContext)() as AudioContext;
        this.analyser = context.createAnalyser();
        this.analyser.fftSize = memory;
        // it is not connected to the output, so it is not heard
        const filter = (type: BiquadFilterType, frequency: number) =>
        {
            const node = context.createBiquadFilter();
            node.type = type;
            node.frequency.value = frequency;
            return node;
        };
        this.rumble = [filter('highpass', below), filter('highpass', below)];
        const nodes = [...this.rumble, filter('lowpass', above), filter('lowpass', above), this.analyser];
        nodes.reduce((from: AudioNode, to: AudioNode) => from.connect(to), context.createMediaStreamSource(stream));
        context.resume();
    }

    stop = (): void =>
    {
        this.isStopped = true;
        if (this.stream)
        {
            this.stream.getTracks().forEach(track => track.stop());
        }
        if (this.context)
        {
            this.context.close();
        }
        this.stream = this.context = this.analyser = null;
    }

    // What it has heard since the last time, moment by moment. time: in seconds, in the time of the page.
    // level: how loud it is, even if it is only noise
    read = (isBass: boolean): (Reading & { time: number, level: number })[] =>
    {
        const { context, analyser, samples } = this;
        if (!context || !analyser)
        {
            return [];
        }
        const now = context.currentTime;
        const toPageTime = window.performance.now() / 1000 - now;
        const size = isBass ? 4096 : 2048;
        this.rumble.forEach(({ frequency }) => { frequency.value = isBass ? belowBass : below; });
        this.heardUntil = Math.max(this.heardUntil, now - (memory - size) / context.sampleRate);
        if (this.heardUntil + step > now)
        {
            return [];
        }
        analyser.getFloatTimeDomainData(samples);
        const readings = [];
        while (this.heardUntil + step <= now)
        {
            this.heardUntil += step;
            const end = memory - Math.round((now - this.heardUntil) * context.sampleRate);
            const piece = samples.subarray(end - size, end);
            const pitch = isBass
                ? findPitch(halve(piece), context.sampleRate / 2, frequencyOf(lowestInBass), frequencyOf(highest))
                : findPitch(piece, context.sampleRate, frequencyOf(lowest), frequencyOf(highest));
            const tone = pitch && pitch.clarity >= clearEnough ? toneOf(pitch.frequency) : null;
            const level = loudness(piece);
            readings.push({ tone, level, loudness: this.room.isSound(level, tone !== null) ? level : 0, time: this.heardUntil + toPageTime });
        }
        return readings;
    }
}

export default Microphone;
