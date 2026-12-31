import { Voice, voices } from './voices';

// The sound stopped for a while, or goes to another device: start again from the new time
const farOff = 0.05;
const correction = 0.05;
// Later than this it is better not to hear it
const tooLate = 0.03;
const longestLatency = 1;

const middleC = 261.63;
// All in seconds
const cutOff = 0.01;        // how quickly everything stops
const gap = 0.02;           // so that repeated notes can be told apart

// What has a volume of its own, from 0 to 100
export type Channel = 'metronome' | 'notes' | 'chords';
export type Volumes = { [channel in Channel]: number };
export const normalVolumes: Volumes = { metronome: 70, notes: 70, chords: 70 };

// A square is closer to how loud it seems. 1 is the normal volume, and the highest one is about 2
const gainOf = (volume: number) => Math.pow(volume / 70, 2);

// Up to here sound is left as it is. More is squeezed under 1: everything loud together would crackle
const linear = 0.6;
const highest = 8;
function limit(x: number): number
{
    const size = Math.abs(x);
    return size <= linear ? x : Math.sign(x) * (linear + (1 - linear) * Math.tanh((size - linear) / (1 - linear)));
}
// what a WaveShaper needs: the results for inputs from -1 to 1, so sound has to be made smaller before it
const limitCurve = Float32Array.from({ length: 4097 }, (_, i) => limit((i / 2048 - 1) * highest));

// The clicks of the metronome, the notes and the chords, on time.
// Browsers only allow sound after a click or a key, so start() has to be called from one
export class Sound
{
    // everything goes through these, and stops with them
    private outputs: { [channel in Channel]?: GainNode } = {};
    private limiter: AudioNode | null = null;
    private volumes = normalVolumes;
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

    // How long it takes for a sound to be heard after its time, in seconds. With Bluetooth it can be a quarter of
    // a second, so what has to be heard at some time must be given earlier than that. 0 if the browser does not know
    latency = (): number =>
    {
        const { outputLatency = 0, baseLatency = 0 } = (this.context || {}) as { outputLatency?: number, baseLatency?: number };
        return Math.min(longestLatency, outputLatency + baseLatency);
    }

    // When to start a sound that has to be heard at this time of the page. null if it is too late for it.
    // The time of the sound card goes forward by small steps, so a single reading would make clicks uneven
    private startFor = (seconds: number, context: AudioContext): number | null =>
    {
        const reading = context.currentTime - window.performance.now()/1000 - this.latency();
        const isFar = this.offset === null || Math.abs(reading - this.offset) > farOff;
        this.offset = isFar ? reading : this.offset as number + (reading - (this.offset as number)) * correction;
        const start = seconds + this.offset;
        return start < context.currentTime - tooLate ? null : Math.max(context.currentTime, start);
    }

    // null if nothing can be heard on time yet.
    // At first the sound card says that it is running, but its time does not move for up to half a second.
    // What is given then would be late, so it is left out
    private ready = (channel: Channel): { context: AudioContext, output: GainNode } | null =>
    {
        const { context } = this;
        if (!context || context.state !== 'running' || context.currentTime === 0)
        {
            return null;
        }
        if (!this.limiter)
        {
            const smaller = context.createGain();
            smaller.gain.value = 1 / highest;
            const shaper = context.createWaveShaper();
            shaper.curve = limitCurve;
            smaller.connect(shaper);
            shaper.connect(context.destination);
            this.limiter = smaller;
        }
        let output = this.outputs[channel];
        if (!output)
        {
            output = context.createGain();
            output.gain.value = gainOf(this.volumes[channel]);
            output.connect(this.limiter);
            this.outputs[channel] = output;
        }
        return { context, output };
    }

    // Also for what is already sounding
    setVolumes = (volumes: Volumes): void =>
    {
        this.volumes = volumes;
        (Object.keys(this.outputs) as Channel[]).forEach(channel =>
        {
            const output = this.outputs[channel];
            if (output && this.context)
            {
                output.gain.setTargetAtTime(gainOf(volumes[channel]), this.context.currentTime, cutOff);
            }
        });
    }

    // at: when it has to be heard, in the time of the page, in seconds. It has to be given earlier than that by more
    // than latency(), and it is the sound card that waits
    click = (at: number, accent: boolean): void =>
    {
        const ready = this.ready('metronome');
        if (!ready)
        {
            return;
        }
        const { context, output } = ready;
        const start = this.startFor(at, context);
        if (start === null)
        {
            return;
        }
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

    // The same as click, but very high and without a note: a microphone that listens for notes does not mind it
    tick = (at: number, accent: boolean): void =>
    {
        const ready = this.ready('metronome');
        if (!ready)
        {
            return;
        }
        const { context, output } = ready;
        const start = this.startFor(at, context);
        if (start === null)
        {
            return;
        }
        const seconds = 0.04;
        const buffer = context.createBuffer(1, Math.ceil(seconds * context.sampleRate), context.sampleRate);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; ++i)
        {
            samples[i] = Math.random() * 2 - 1;
        }
        const source = context.createBufferSource();
        source.buffer = buffer;
        const volume = context.createGain();
        volume.gain.setValueAtTime(accent ? 1 : 0.5, start);
        volume.gain.exponentialRampToValueAtTime(0.001, start + seconds);
        const filters = [0, 1].map(() =>
        {
            const filter = context.createBiquadFilter();
            filter.type = 'highpass';
            filter.frequency.value = accent ? 5000 : 7000;
            return filter;
        });
        [...filters, volume, output].reduce((from: AudioNode, to: AudioNode) => from.connect(to), source);
        source.start(start);
    }

    // tone: semitones above middle C. at: as in click. The louder it is, the brighter: 1 is normal
    note = (at: number, seconds: number, tone: number, loudness: number = 1, legato: boolean = false,
        channel: Channel = 'notes', voice: Voice = voices[0]): void =>
    {
        const ready = this.ready(channel);
        if (!ready)
        {
            return;
        }
        const { context, output } = ready;
        const start = this.startFor(at, context);
        if (start === null)
        {
            return;
        }
        const end = start + (legato ? seconds : Math.max(seconds - gap, seconds / 2));
        const { waves, attack, release, filter, steady } = voice;
        const frequency = middleC * Math.pow(2, tone / 12);
        let destination: AudioNode = output;
        if (filter)
        {
            const lowpass = context.createBiquadFilter();
            lowpass.type = 'lowpass';
            lowpass.frequency.value = Math.min(12000, frequency * filter * (steady ? 1 : loudness));
            lowpass.connect(output);
            destination = lowpass;
        }
        waves.forEach(({ type, times, level, fade, detune }, i) =>
        {
            const oscillator = context.createOscillator();
            const volume = context.createGain();
            oscillator.type = type;
            oscillator.frequency.value = frequency * times;
            if (detune)
            {
                oscillator.detune.value = detune;
            }
            volume.gain.setValueAtTime(0, start);
            volume.gain.linearRampToValueAtTime(level * (steady || i === 0 ? loudness : loudness * loudness), start + attack);
            if (fade)
            {
                volume.gain.setTargetAtTime(0, start + attack, fade);
            }
            volume.gain.setTargetAtTime(0, Math.max(end, start + attack), release);
            oscillator.connect(volume);
            volume.connect(destination);
            oscillator.start(start);
            oscillator.stop(end + 6 * release);
        });
    }

    // Also what was given ahead and has not started yet
    stop = (channels: Channel[] = ['metronome', 'notes', 'chords']): void =>
    {
        channels.forEach(channel =>
        {
            const output = this.outputs[channel];
            if (output && this.context)
            {
                output.gain.setTargetAtTime(0, this.context.currentTime, cutOff);
                delete this.outputs[channel];
            }
        });
    }
}

export default Sound;
