import { chordTypes } from './music';

// Number of typing mistakes between two words: a letter added, left out, changed,
// or swapped with the next one
function distance(a: string, b: string): number
{
    const d: number[][] = [];
    for (let i = 0; i <= a.length; ++i)
    {
        d.push([i]);
        for (let j = 1; j <= b.length; ++j)
        {
            if (i === 0)
            {
                d[0].push(j);
                continue;
            }
            const same = a[i - 1] === b[j - 1];
            let best = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (same ? 0 : 1));
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
            {
                best = Math.min(best, d[i - 2][j - 2] + 1);
            }
            d[i].push(best);
        }
    }
    return d[a.length][b.length];
}

// The word that was probably meant, or null if none is close enough
export function closest(word: string, candidates: string[]): string | null
{
    const typed = word.toLowerCase();
    const sameLetters = candidates.find(c => c.toLowerCase() === typed);
    if (sameLetters !== undefined)
    {
        return sameLetters;
    }
    // almost anything is close to a very short word
    if (typed.length < 3)
    {
        return null;
    }
    let best: string | null = null;
    let bestDistance = Math.floor(typed.length / 3) + 1;
    for (const candidate of candidates)
    {
        const mistakes = distance(typed, candidate.toLowerCase());
        if (mistakes < bestDistance)
        {
            best = candidate;
            bestDistance = mistakes;
        }
    }
    return best || candidates.find(c => c.toLowerCase().startsWith(typed)) || null;
}

// Text to add to an error message
export function didYouMean(suggestion: string | null): string
{
    return suggestion ? `. Did you mean "${suggestion}"?` : '';
}

export function closestChord(text: string): string | null
{
    if (text.toLowerCase() === 'auto')
    {
        return 'auto';
    }
    const m = /^([A-Ga-g])([#b]?)(.*)$/.exec(text);
    if (!m)
    {
        return null;
    }
    const root = m[1].toUpperCase() + m[2];
    // M is major and m minor, so upper and lower case cannot be treated as the same here
    const type = m[3].replace(/^M(?!aj)/, 'maj').replace(/^dom/, '');
    if (chordTypes.hasOwnProperty(type))
    {
        return root + type;
    }
    // a different number is a different chord, not a typing mistake
    const digits = type.replace(/\D/g, '');
    const names = Object.keys(chordTypes).filter(name => !digits || name.replace(/\D/g, '') === digits);
    const found = closest(type, names);
    return found && root + found;
}
