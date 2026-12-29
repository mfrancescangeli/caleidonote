import { exerciseScript, levels, maxBeats, maxLevel, minBeats } from './exercise';
import { repetitions } from './script/runForTests';

const easiest = { rhythm: 1, notes: 1, keys: 1, range: 1, beats: 4, signature: true };
const hardest = { rhythm: 5, notes: 5, keys: 5, range: 5, beats: 4, signature: true };

// each level with all of the others easy, and hard
[easiest, hardest].forEach((others, hard) => Object.keys(levels).forEach(level =>
    it(`plays every level of ${level} with the others ${hard ? 'hard' : 'easy'}`, () =>
    {
        for (let value = 1; value <= maxLevel; ++value)
        {
            expect(repetitions(exerciseScript({ ...others, [level]: value })).length).toBeGreaterThanOrEqual(100);
        }
    })));

it('plays any number of beats', () =>
{
    for (let beats = minBeats; beats <= maxBeats; ++beats)
    {
        [1, 2, 3, 4, 5].forEach(rhythm =>
            expect(repetitions(exerciseScript({ ...hardest, rhythm, beats }))[0].meter).toEqual({ count: beats, unit: 4 }));
    }
});
