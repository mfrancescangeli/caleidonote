import Metronome from './Metronome';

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
    }
    resume() {}
    createOscillator()
    {
        return { frequency: {}, connect() {}, stop() {}, start: time => this.starts.push(time) };
    }
    createGain()
    {
        return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
    }
}

let metronome;
beforeEach(() =>
{
    window.AudioContext = FakeContext;
    now = jest.spyOn(window.performance, 'now').mockReturnValue(10000);
    metronome = new Metronome();
    metronome.start();
});
afterEach(() =>
{
    now.mockRestore();
    delete window.AudioContext;
});

it('leaves out the beats before the time of the sound card moves', () =>
{
    metronome.click(10.1, true);
    now.mockReturnValue(10450);
    sound.currentTime = 0.02;
    metronome.click(10.55, false);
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
        metronome.click(time + 0.1, false);
    }
    sound.starts.slice(1).forEach((start, i) => expect(Math.abs(start - sound.starts[i] - 0.5)).toBeLessThan(0.001));
});

it('starts again from the new time if the sound stopped for a while', () =>
{
    sound.currentTime = 1;
    metronome.click(10.1, false);
    now.mockReturnValue(20000);
    sound.currentTime = 3;
    metronome.click(20.1, false);
    expect(sound.starts[1]).toBeCloseTo(3.1);
});
