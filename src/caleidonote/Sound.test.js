import Sound from './Sound';
import { chordVoices, voices } from './voices';

// A sound card whose time is set by the test
let sound;
let now;
class FakeContext
{
    constructor()
    {
        sound = this;
        this.state = 'running';
        this.currentTime = 0;
        this.starts = [];
        this.oscillators = [];
        this.gains = [];
    }
    resume() {}
    createBiquadFilter()
    {
        return { frequency: {}, connect: () => {} };
    }
    createWaveShaper()
    {
        return { connect: () => {} };
    }
    createOscillator()
    {
        const oscillator = {
            frequency: {}, detune: {}, connect() {}, stop(time) { this.end = time; },
            start: time => { oscillator.at = time; this.starts.push(time); }
        };
        this.oscillators.push(oscillator);
        return oscillator;
    }
    createGain()
    {
        const node = {
            gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime: jest.fn() },
            connect: to => { node.to = to; }
        };
        this.gains.push(node);
        return node;
    }
}

let player;
beforeEach(() =>
{
    window.AudioContext = FakeContext;
    now = jest.spyOn(window.performance, 'now').mockReturnValue(10000);
    player = new Sound();
    player.start();
});
afterEach(() =>
{
    now.mockRestore();
    delete window.AudioContext;
});

it('leaves out the beats before the time of the sound card moves', () =>
{
    player.click(10.1, true);
    now.mockReturnValue(10450);
    sound.currentTime = 0.02;
    player.click(10.55, false);
    expect(sound.starts.length).toBe(1);
    expect(sound.starts[0]).toBeCloseTo(0.12);
});

it('is even, although the time of the sound card moves by steps', () =>
{
    for (let beat = 0; beat < 40; ++beat)
    {
        const time = 10 + beat * 0.5;
        now.mockReturnValue(time * 1000);
        // up to 10 ms behind
        sound.currentTime = 1 + beat * 0.5 - (beat * 7 % 11) / 1000;
        player.click(time + 0.1, false);
    }
    sound.starts.slice(1).forEach((start, i) => expect(Math.abs(start - sound.starts[i] - 0.5)).toBeLessThan(0.001));
});

it('starts again from the new time if the sound stopped for a while', () =>
{
    sound.currentTime = 1;
    player.click(10.1, false);
    now.mockReturnValue(20000);
    sound.currentTime = 3;
    player.click(20.1, false);
    expect(sound.starts[1]).toBeCloseTo(3.1);
});

it('plays notes at their pitch, for their length', () =>
{
    sound.currentTime = 1;
    player.note(10.1, 0.5, 9);
    player.note(10.6, 1, -3);
    const [a, , , low] = sound.oscillators;
    expect(a.frequency.value).toBeCloseTo(440, 0);
    expect(low.frequency.value).toBeCloseTo(220, 0);
    expect([a.at, low.at].map(t => Math.round(t * 1000))).toEqual([1100, 1600]);
    // a little after its end, to become silent
    expect(a.end).toBeGreaterThan(1.58);
    expect(a.end).toBeLessThan(1.9);
});

it('stops everything, and can go on afterwards', () =>
{
    sound.currentTime = 1;
    player.note(10.1, 4, 0);
    const output = sound.gains.find(node => node.gain.value === 1);
    player.stop();
    expect(output.gain.setTargetAtTime).toHaveBeenCalledWith(0, 1, expect.any(Number));
    player.stop();
    player.click(10.2, false);
    const last = sound.gains[sound.gains.length - 1];
    expect(last.to).not.toBe(output);
});

it('changes one volume at a time, also of what is already sounding', () =>
{
    sound.currentTime = 1;
    player.click(10.1, false);
    player.note(10.1, 4, 0);
    const [clicks, notes] = sound.gains.filter(node => node.gain.value === 1);
    player.setVolumes({ metronome: 70, notes: 35, chords: 0 });
    expect(notes.gain.setTargetAtTime).toHaveBeenLastCalledWith(0.25, 1, expect.any(Number));
    expect(clicks.gain.setTargetAtTime).toHaveBeenLastCalledWith(1, 1, expect.any(Number));
    // the volume is kept for what starts later
    player.note(10.2, 1, 0, 1, false, 'chords');
    expect(sound.gains.some(node => node.gain.value === 0)).toBe(true);
});

it('can stop the notes and go on with the chords', () =>
{
    sound.currentTime = 1;
    player.note(10.1, 4, 0);
    player.note(10.1, 4, 0, 1, false, 'chords');
    const [notes, chords] = sound.gains.filter(node => node.gain.value === 1);
    player.stop(['notes']);
    expect(notes.gain.setTargetAtTime).toHaveBeenCalledTimes(1);
    expect(chords.gain.setTargetAtTime).not.toHaveBeenCalled();
});

it('plays every voice at the right pitch', () =>
{
    sound.currentTime = 1;
    [...voices, ...chordVoices].forEach(voice =>
    {
        sound.oscillators = [];
        player.note(10.1, 1, 9, 1, false, 'notes', voice);
        expect(sound.oscillators.length).toBe(voice.waves.length);
        sound.oscillators.forEach((o, i) => expect(o.frequency.value / voice.waves[i].times).toBeCloseTo(440, 0));
        expect(voice.waves.some(wave => wave.times === 1)).toBe(true);
    });
});

it('gives sounds earlier if they take time to be heard', () =>
{
    sound.currentTime = 1;
    sound.outputLatency = 0.23;
    sound.baseLatency = 0.01;
    expect(player.latency()).toBeCloseTo(0.24);
    player.click(10.5, false);
    expect(sound.starts[0]).toBeCloseTo(1.26);
});

it('leaves out what would be heard late', () =>
{
    sound.currentTime = 1;
    sound.outputLatency = 0.24;
    player.click(10.1, false);
    expect(sound.starts).toEqual([]);
    player.click(10.23, false);
    expect(sound.starts).toEqual([1]);
});

it('follows a change of device', () =>
{
    sound.currentTime = 1;
    player.click(10.5, false);
    sound.outputLatency = 0.24;
    player.click(10.5, false);
    expect(sound.starts.map(t => Math.round(t * 100))).toEqual([150, 126]);
});
