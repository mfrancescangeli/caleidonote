import { noteSpacing } from './spacing';

it('gives longer notes more room, but not in proportion', () =>
{
    const spaces = [16, 8, 4, 2, 1].map(denominator => noteSpacing(denominator, 0));
    expect(spaces[0]).toBe(3);
    spaces.slice(1).forEach((s, i) =>
    {
        expect(s).toBeGreaterThan(spaces[i] * 1.2);
        expect(s).toBeLessThan(spaces[i] * 1.6);
    });
});

it('counts dots and tuplets', () =>
{
    expect(noteSpacing(4, 1)).toBeGreaterThan(noteSpacing(4, 0));
    expect(noteSpacing(4, 1)).toBeLessThan(noteSpacing(2, 0));
    expect(noteSpacing(4, 0, { id: 1, size: 3 })).toBeLessThan(noteSpacing(4, 0));
});

it('never puts notes on top of each other', () =>
{
    expect(noteSpacing(64, 0)).toBeGreaterThan(2);
});
