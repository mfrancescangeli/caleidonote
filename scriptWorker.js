// Runs a user's script away from the page, so that a loop that never ends cannot freeze it.
// It only decides what to play, and sends it as plain data: writing it as music is up to the page.
// See src/caleidonote/script/README.md. This file is not compiled: it must be plain JavaScript.
//
// From the page: { type: 'start', url, library } with the script and how to play exercises, then { type: 'more' } whenever it needs music.
// To the page: { type: 'ready' }, then one { type: 'music', items, error? } for each request.
(function (scope)
{
    const ticksPerSixteenth = 4;
    const itemsPerRequest = 100;
    const maxItemsPerRun = 5000;
    const optionNames = ['meter', 'signature', 'key', 'mode', 'move', 'transpose'];

    let scriptUrl = '';
    let settings;       // what set() changed
    let loop;           // the function given to forever()
    let inLoop = false;
    let playExercise;
    let items = [];
    let itemsInRun = 0;
    let pass = 0;       // how many times it started again
    // the last note, if it is tied to the next bar: { note, moved }
    let openTie = null;

    // ---- Reading what the script gives

    // Lists can be written as one string with spaces
    function toList(value, what)
    {
        const list = typeof value === 'string' ? value.trim().split(/\s+/).filter(word => word) : value;
        if (!Array.isArray(list) || list.length === 0)
        {
            throw new Error(what + ' needs a list, like \'C D E\' or [\'C\', \'D\', \'E\']');
        }
        return list;
    }

    // The same for notes, which can also be music, like '"C" CD E4 |': only its notes count, and the ones that
    // are held by a tie count once
    function toNotes(value, what)
    {
        const text = typeof value !== 'string' ? '' : value.replace(/^\s*L\s*:.*$/gm, '').replace(/^\s*\w+\s*=/gm, '')
            .replace(/"[^"]*"|\|\]?|\(\d/g, ' ');
        if (!/^(?:\s|(?:(?:\^{1,2}|_{1,2})?[A-Ga-g][,']*|z)[\d/]*-?)+$/.test(text))
        {
            return toList(value, what);
        }
        const found = text.match(/(?:\^{1,2}|_{1,2})?[A-Ga-g][,']*[\d/]*-?/g) || [];
        return toList(found.filter((note, i) => i === 0 || !found[i - 1].endsWith('-')).map(note => note.replace(/[\d/-]/g, '')), what);
    }

    // [value, weight] for each choice. An object gives the weights: { 'x4': 3, 'x2x2': 1 }
    function toChoices(value, what)
    {
        if (value && typeof value === 'object' && !Array.isArray(value))
        {
            const choices = Object.keys(value).map(key => [key, value[key]]);
            if (choices.some(([, weight]) => typeof weight !== 'number' || !(weight >= 0)))
            {
                throw new Error(what + ' needs a number for each choice, like { \'x4\': 3, \'x2x2\': 1 }');
            }
            return choices.filter(([, weight]) => weight > 0);
        }
        return toList(value, what).map(choice => [choice, 1]);
    }

    function choose(choices)
    {
        let left = Math.random() * choices.reduce((sum, [, weight]) => sum + weight, 0);
        const found = choices.find(([, weight]) => (left -= weight) < 0);
        return (found || choices[choices.length - 1])[0];
    }

    function parseMeter(text)
    {
        const m = /^(\d{1,2})\/(2|4|8|16)$/.exec(text);
        if (!m || Number(m[1]) === 0)
        {
            throw new Error('Expected a meter like \'4/4\' or \'6/8\', found "' + text + '"');
        }
        return { count: Number(m[1]), unit: Number(m[2]) };
    }

    const barTicks = ({ count, unit }) => count * 16 * ticksPerSixteenth / unit;

    // others: what can be there besides the usual ones
    function readOptions(options, others = [])
    {
        if (options === undefined)
        {
            return {};
        }
        if (!options || typeof options !== 'object')
        {
            throw new Error('The options go between braces, like { transpose: 3 }');
        }
        const unknown = Object.keys(options).find(name => !optionNames.includes(name) && !others.includes(name));
        if (unknown)
        {
            throw new Error('Unknown option "' + unknown + '". There are: ' + optionNames.concat(others).join(', '));
        }
        if (options.meter !== undefined)
        {
            parseMeter(options.meter);
        }
        return options;
    }

    // ---- Rhythms

    // The real length of a tuplet compared to the written one: 3 in the time of 2, and so on
    function tupletRatio(size)
    {
        return size === 2 ? 3/2 : size === 4 || size === 8 ? 3/4 : Math.pow(2, Math.floor(Math.log2(size))) / size;
    }

    // 'x2x1z' to { notes, ticks, tuplets }. The lengths work as in patterns, and start from a semiquaver
    function parseRhythm(text)
    {
        if (typeof text !== 'string' || !text)
        {
            throw new Error('Expected a rhythm like \'x2x2\', found ' + JSON.stringify(text));
        }
        const fail = message => { throw new Error(message + ' in the rhythm "' + text + '"'); };
        const notes = [];
        const tuplets = [];
        let ticks = 0;
        let current = ticksPerSixteenth;
        let tuplet = null;
        let i = 0;
        while (i < text.length)
        {
            const rest = text.slice(i);
            const start = /^\(([2-9])/.exec(rest);
            const m = /^([xz])(\d*)(\/*)(\d*)(-?)/.exec(rest);
            if (start)
            {
                if (tuplet)
                {
                    fail('A tuplet cannot start inside another one');
                }
                tuplet = { size: Number(start[1]), missing: Number(start[1]), start: ticks, written: 0 };
                i += start[0].length;
                continue;
            }
            if (!m)
            {
                fail('Unexpected "' + text[i] + '"');
            }
            const [all, letter, times, slashes, divisor, tie] = m;
            if (times || slashes)
            {
                if (divisor && slashes.length !== 1)
                {
                    fail('Expected a length like 2, /2 or 3/2');
                }
                current = ticksPerSixteenth * (times ? Number(times) : 1)
                    / (divisor ? Number(divisor) : Math.pow(2, slashes.length));
            }
            if (!(current >= 1) || current % 1 !== 0)
            {
                fail('"' + all + '" is too short');
            }
            if (letter === 'z' && tie)
            {
                fail('A rest cannot have a tie');
            }
            notes.push({ rest: letter === 'z', ticks: current, tuplet: tuplet && { id: tuplets.length, size: tuplet.size }, tied: !!tie });
            i += all.length;
            if (!tuplet)
            {
                ticks += current;
                continue;
            }
            tuplet.written += current;
            if (--tuplet.missing === 0)
            {
                const length = Math.round(tuplet.written * tupletRatio(tuplet.size) * 1000) / 1000;
                if (length % 1 !== 0)
                {
                    fail('The tuplet does not add up to a length that can be written');
                }
                tuplets.push({ start: tuplet.start, ticks: length });
                ticks += length;
                tuplet = null;
            }
        }
        if (tuplet)
        {
            fail('The tuplet needs ' + tuplet.missing + ' more note(s) or rest(s)');
        }
        if (notes.some((note, n) => note.tied && n + 1 < notes.length && notes[n + 1].rest))
        {
            fail('A tie must lead to a note');
        }
        return { notes, ticks, tuplets };
    }

    // ---- Notes and chords
    // A pitch is { degree, alt }, as in the page: degrees are letters (C is 0, c is 7), alt is in semitones

    const majorScale = [0, 2, 4, 5, 7, 9, 11];
    const letters = 'CDEFGAB';
    const mod = (n, by) => ((n % by) + by) % by;
    const toneOf = ({ degree, alt }) => Math.floor(degree / 7) * 12 + majorScale[mod(degree, 7)] + alt;
    const spell = (tone, degree) => ({ degree, alt: tone - toneOf({ degree, alt: 0 }) });

    function toNote({ degree, alt })
    {
        const octave = Math.floor(degree / 7);
        const letter = letters[mod(degree, 7)];
        return (alt < 0 ? '_' : '^').repeat(Math.abs(alt)) + (octave > 0 ? letter.toLowerCase() : letter)
            + (octave > 0 ? '\'' : ',').repeat(octave > 0 ? octave - 1 : -octave);
    }

    function toPitch(note)
    {
        const m = typeof note === 'string' && /^(\^{1,2}|_{1,2})?([A-Ga-g])([,']*)$/.exec(note);
        if (!m)
        {
            throw new Error('Expected a note like C, ^F or b\', found ' + JSON.stringify(note));
        }
        const upper = m[2].toUpperCase();
        const octaves = m[3].split('').reduce((sum, c) => sum + (c === '\'' ? 1 : -1), m[2] === upper ? 0 : 1);
        const sign = m[1] || '';
        return { degree: letters.indexOf(upper) + 7 * octaves, alt: sign[0] === '_' ? -sign.length : sign.length };
    }

    const ionian = majorScale;
    const dorian = [0, 2, 3, 5, 7, 9, 10];
    const mixolydian = [0, 2, 4, 5, 7, 9, 10];
    const locrian = [0, 1, 3, 5, 6, 8, 10];
    const melodicMinor = [0, 2, 3, 5, 7, 9, 11];
    const lydianAugmented = [0, 2, 4, 6, 8, 9, 11];
    const augmented = [0, 2, 4, 6, 8, 9, 10];
    const triad = [0, 2, 4];
    const seventh = [0, 2, 4, 6];

    // For each name that a chord can have: the scale to play on it, and which steps of it are the chord
    const chordTypes = {};
    [
        [' maj', ionian, triad],
        ['maj7 M7', ionian, seventh],
        ['maj9', ionian, [0, 1, 2, 4, 6]],
        ['m min -', dorian, triad],
        ['m6 -6', dorian, [0, 2, 4, 5]],
        ['m7 min7 -7', dorian, seventh],
        ['mMaj7 mmaj7', melodicMinor, seventh],
        ['aug +', lydianAugmented, triad],
        ['aug7 +7', augmented, seventh],
        ['aug9 +9', augmented, [0, 1, 2, 4, 6]],
        ['augMaj7 augmaj7', lydianAugmented, seventh],
        ['dim', locrian, triad],
        ['dim7', [0, 2, 3, 5, 6, 8, 9], seventh],
        ['hdim m7b5', locrian, seventh],
        ['sus4', mixolydian, [0, 3, 4]],
        ['6', ionian, [0, 2, 4, 5]],
        ['7', mixolydian, seventh],
        ['7b5', [0, 2, 4, 5, 6, 8, 10], seventh],
        ['9', mixolydian, [0, 1, 2, 4, 6]],
        ['11', mixolydian, [0, 1, 3, 4, 6]],
    ].forEach(([names, scale, steps]) => names.split(' ').forEach(name => { chordTypes[name] = { scale, steps }; }));

    // scale: only if it is not the usual one of this type
    function makeChord(rootPitch, type, scale = chordTypes[type].scale)
    {
        const pitches = scale.map((tone, step) => spell(toneOf(rootPitch) + tone, rootPitch.degree + step));
        const inChord = chordTypes[type].steps.map(step => pitches[step]);
        return {
            name: letters[mod(rootPitch.degree, 7)] + (rootPitch.alt < 0 ? 'b' : '#').repeat(Math.abs(rootPitch.alt)) + type,
            notes: inChord.map(toNote),
            scale: pitches.map(toNote),
            type
        };
    }

    // The name of the root that gives the fewest sharps and flats; flats if it is the same
    function bestRoot(tone, type)
    {
        const cost = pitch => chordTypes[type].scale.reduce((sum, t, step) =>
            sum + Math.abs(spell(tone + t, pitch.degree + step).alt), pitch.alt > 0 ? 0.5 : 0);
        return [0, 1, 2, 3, 4, 5, 6, 7].map(degree => spell(tone, degree)).filter(({ alt }) => Math.abs(alt) <= 1)
            .reduce((best, pitch) => cost(pitch) < cost(best) ? pitch : best);
    }

    function parseChord(text, semitones = 0)
    {
        const m = /^([A-G])([#b]?)(.*)$/.exec(text);
        if (!m || !Object.prototype.hasOwnProperty.call(chordTypes, m[3]))
        {
            throw new Error('Unknown chord "' + text + '". Expected something like Dm7, G7 or Bbmaj7');
        }
        const pitch = { degree: letters.indexOf(m[1]), alt: m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0 };
        return makeChord(semitones === 0 ? pitch : bestRoot(mod(toneOf(pitch) + semitones, 12), m[3]), m[3]);
    }

    const isChord = value => !!value && typeof value === 'object' && Array.isArray(value.notes) && Array.isArray(value.scale);

    function toChord(value)
    {
        if (isChord(value))
        {
            return value;
        }
        if (typeof value === 'string')
        {
            return parseChord(value);
        }
        throw new Error('Expected a chord like \'Dm7\', found ' + JSON.stringify(value));
    }

    // The chords of one bar: one, or several that share it
    const toChordBar = value => (Array.isArray(value) ? value : [value]).map(toChord);

    // 'Dm7 G7' is two bars, 'Dm7 G7 | Cmaj7' too: with bar lines, the chords between them share the bar.
    // In music, like '"Dm7" DFAc | "G7" B4 |', only the chords count
    function parseChords(text, semitones)
    {
        text = text.includes('"') ? text.match(/"[^"]*"|\|/g).join(' ').replace(/"/g, '') : text;
        const bars = text.includes('|') ? text.split('|').filter(part => part.trim()) : toList(text, 'chords');
        const result = bars.map(part => part.trim().split(/\s+/).map(name => parseChord(name, semitones)));
        return result.map(inBar => inBar.length === 1 ? inBar[0] : inBar);
    }

    // Where each beat starts. The same beats as in src/caleidonote/script/writeBar.ts
    function beatStarts({ count, unit })
    {
        const unitTicks = 16 * ticksPerSixteenth / unit;
        let beats;
        if (unit <= 4)
        {
            beats = Array(count * 4 / unit).fill(4 * ticksPerSixteenth);
        }
        else if (count % 3 === 0)
        {
            beats = Array(count / 3).fill(3 * unitTicks);
        }
        else if (count === 5)
        {
            beats = [3 * unitTicks, 2 * unitTicks];
        }
        else
        {
            beats = Array(Math.floor(count / 2)).fill(2 * unitTicks);
            if (count % 2 === 1)
            {
                beats[Math.max(0, beats.length - 1)] = count === 1 ? unitTicks : 3 * unitTicks;
            }
        }
        let at = 0;
        return beats.map(beat => (at += beat) - beat);
    }

    // Chords that share a bar, spread over its beats
    function placeChords(chords, meter)
    {
        const starts = beatStarts(meter);
        if (chords.length > starts.length)
        {
            throw new Error(chords.length + ' chords do not fit in the ' + starts.length + ' beats of a bar');
        }
        return chords.map((chord, i) => ({ at: starts[Math.floor(i * starts.length / chords.length)], chord }));
    }

    // The lowest and highest notes, in semitones
    function parseRange(range)
    {
        const ends = toList(range, 'range').map(toPitch).map(toneOf);
        if (ends.length !== 2 || ends[1] - ends[0] < 12)
        {
            throw new Error('range needs its lowest and highest notes, at least an octave apart, like \'C c\\\'\'');
        }
        return ends;
    }

    // All the octaves of some notes, inside a range
    function inRange(notes, low, high)
    {
        const result = [];
        notes.map(toPitch).forEach(({ degree, alt }) =>
        {
            for (let octave = -4; octave <= 6; ++octave)
            {
                const pitch = { degree: mod(degree, 7) + 7 * octave, alt };
                const tone = toneOf(pitch);
                if (tone >= low && tone <= high)
                {
                    result.push({ pitch, tone });
                }
            }
        });
        return result;
    }

    // The first note of a key like 'C' or 'Am', and the semitones of its scale from there
    function parseKey(key)
    {
        const m = /^([A-G][#b]?)(m?)$/.exec(key);
        if (!m)
        {
            throw new Error('Expected a key like \'C\' or \'Am\', found ' + JSON.stringify(key));
        }
        return { first: toPitch(parseChord(m[1]).notes[0]), isMinor: m[2] !== '', scale: m[2] ? [0, 2, 3, 5, 7, 8, 10] : majorScale };
    }

    // The first chord with only the notes that are also in the second, or as it is if there are none
    function inCommon(chord, other)
    {
        const place = note => mod(toneOf(toPitch(note)), 12);
        const notes = chord.notes.filter(note => other.notes.some(n => place(n) === place(note)));
        return notes.length > 0 ? Object.assign({}, chord, { notes }) : chord;
    }

    // ---- Melodies on chords

    // Notes on a beat, or held over one, belong to the chord. The last note before each of them can lead
    // into it, and the others go there by the scale. It knows the next chord, so it leads into the next bar too
    class Line
    {
        constructor(source, options)
        {
            const { range = 'B, b', approach = 0.8, chromatic = 0.5 } = options;
            const unknown = Object.keys(options).find(name => !['range', 'approach', 'chromatic'].includes(name));
            if (unknown)
            {
                throw new Error('Unknown option "' + unknown + '" for line. There are: range, approach, chromatic');
            }
            [this.low, this.high] = parseRange(range);
            this.approach = approach;
            this.chromatic = chromatic;
            this.source = typeof source === 'function' ? source
                : typeof source === 'string' ? () => parseChords(source) : () => source;
            this.bars = [];
            this.last = null;       // the last note
            this.up = 0;            // where it was going
            this.target = null;     // the first note of the next bar, if something leads into it
        }

        // The chords of a bar: 0 is this one, 1 the next one
        chordsOf(bar)
        {
            while (this.bars.length <= bar)
            {
                const more = this.source();
                const bars = typeof more === 'string' ? parseChords(more) : Array.isArray(more) ? more : [more];
                if (bars.length === 0)
                {
                    throw new Error('line needs at least one chord');
                }
                this.bars.push(...bars.map(toChordBar));
            }
            return this.bars[bar];
        }

        inside(notes)
        {
            return inRange(notes, this.low, this.high);
        }

        // Near the last note, and more often in the same direction. steps: how many notes there are to get there
        chooseTarget(chord, steps)
        {
            const all = this.inside(chord.notes);
            if (!this.last)
            {
                const middle = (this.low + this.high) / 2;
                return choose(all.map(note => [note, 1 / (1 + Math.abs(note.tone - middle))]));
            }
            const distance = note => Math.abs(note.tone - this.last.tone);
            const others = all.filter(note => distance(note) > 0);
            const near = others.filter(note => distance(note) <= Math.min(12, 5 + 2 * steps));
            const nearest = others.reduce((best, note) => distance(note) < distance(best) ? note : best);
            return choose((near.length > 0 ? near : [nearest]).map(note =>
                [note, (Math.sign(note.tone - this.last.tone) === this.up ? 1.5 : 1) / (2 + distance(note))]));
        }

        chooseApproach(target, chord)
        {
            const steps = this.inside(chord.scale).filter(({ tone }) => tone !== target.tone && Math.abs(tone - target.tone) <= 2);
            const semitones = semitonesAround(target.pitch).map(pitch => ({ pitch, tone: toneOf(pitch) }))
                .filter(({ tone }) => tone >= this.low && tone <= this.high);
            const notes = steps.length === 0 || Math.random() < this.chromatic ? semitones : steps;
            const others = notes.filter(({ tone }) => !this.last || tone !== this.last.tone);
            return choose((others.length > 0 ? others : notes).map(note => [note, 1]));
        }

        // A note of the scale on the way to another one, that is some notes away
        chooseStep(goal, chord, notesLeft)
        {
            const scale = this.inside(chord.scale);
            const from = this.last || goal;
            // not too far to get there without a leap: there is always a note 3 or 4 semitones closer
            const near = scale.filter(({ tone }) => tone !== from.tone && Math.abs(tone - from.tone) <= 4
                && Math.abs(tone - goal.tone) <= 3 * notesLeft + 2);
            return choose((near.length > 0 ? near : scale).map(note =>
            {
                // how far it would still have to go for each note left
                const left = Math.abs(note.tone - goal.tone) / notesLeft;
                return [note, (note.tone === goal.tone && notesLeft === 1 ? 0.05 : 1) / (1 + left * left)];
            }));
        }

        add(note, result)
        {
            this.up = this.last ? Math.sign(note.tone - this.last.tone) : 0;
            this.last = note;
            result.push(toNote(note.pitch));
        }

        // onsets: { at, ticks } for each note. tied: the last one is held over the next bar.
        // Gives the notes, and the chords to write
        nextBar(onsets, meter, tied)
        {
            const placed = placeChords(this.chordsOf(0), meter);
            const chordAt = at => placed.filter(p => p.at <= at).pop().chord;
            const starts = beatStarts(meter);
            const result = [];

            // from the last note to a target, through the onsets in between
            const lead = (between, target) => between.forEach(({ at }, i) =>
            {
                const chord = chordAt(at);
                const left = between.length - i;
                this.add(left === 1 && Math.random() < this.approach
                    ? this.chooseApproach(target, chord) : this.chooseStep(target, chord, left), result);
            });

            let between = [];
            onsets.forEach((onset, i) =>
            {
                const beat = starts.find(start => start > onset.at - 0.01 && start < onset.at + onset.ticks - 0.01);
                const held = tied && i === onsets.length - 1;
                if (beat === undefined && !held)
                {
                    between.push(onset);
                    return;
                }
                const planned = i === 0 && onset.at === 0 ? this.target : null;
                // a held note is already in the next chord, and also in this one if it is on a beat and they share any
                const chord = !held ? chordAt(beat) : beat === undefined ? this.chordsOf(1)[0]
                    : inCommon(chordAt(beat), this.chordsOf(1)[0]);
                const target = planned || this.chooseTarget(chord, between.length);
                lead(between, target);
                this.add(target, result);
                between = [];
            });
            this.target = null;
            if (between.length > 0)
            {
                this.target = this.chooseTarget(this.chordsOf(1)[0], between.length);
                lead(between, this.target);
            }
            this.bars.shift();
            return { notes: result, chords: placed };
        }
    }

    // A semitone below and one above, with the name that is easiest to read: D# goes to E, and Ab to G
    function semitonesAround(pitch)
    {
        return [-1, 1].map(by =>
        {
            const tone = toneOf(pitch) + by;
            const next = spell(tone, pitch.degree + by);
            const same = spell(tone, pitch.degree);
            return Math.abs(same.alt) < Math.abs(next.alt) ? same : next;
        });
    }

    // ---- What the script can use

    // When each note starts and how long it lasts, with the tied ones as one.
    // held: the first one is still the last of the bar before, so it does not count
    function findOnsets(parts, held)
    {
        const onsets = [];
        let at = 0;
        let tied = held;
        parts.forEach(part => part.notes.forEach(note =>
        {
            const ticks = note.tuplet ? note.ticks * tupletRatio(note.tuplet.size) : note.ticks;
            if (tied)
            {
                if (onsets.length > 0)
                {
                    onsets[onsets.length - 1].ticks += ticks;
                }
            }
            else if (!note.rest)
            {
                onsets.push({ at: Math.round(at * 1000) / 1000, ticks });
            }
            tied = note.tied;
            at += ticks;
        }));
        return onsets;
    }

    // What changes the notes on their way to the page
    const movedBy = ({ transpose, key, mode, move }) => JSON.stringify([transpose, key, mode, move]);

    function emit(item)
    {
        if (loop && !inLoop)
        {
            throw new Error('Nothing can be played after forever: it never ends');
        }
        if (++itemsInRun > maxItemsPerRun)
        {
            throw new Error('This plays too much at once. To repeat without an end, use forever(() => { ... })');
        }
        items.push(Object.assign(item, { line: lineOf(new Error()), pass }));
    }

    const api =
    {
        // One of a list, or of the names in { name: weight }
        pick: list => choose(toChoices(list, 'pick')),

        // true once every so often: chance(0.25) is one time out of four
        chance: probability => Math.random() < probability,

        // A whole number, both ends included
        random: (from, to) => from + Math.floor(Math.random() * (to - from + 1)),

        shuffle: list =>
        {
            const result = toList(list, 'shuffle').slice();
            for (let i = result.length - 1; i > 0; --i)
            {
                const j = Math.floor(Math.random() * (i + 1));
                [result[i], result[j]] = [result[j], result[i]];
            }
            return result;
        },

        // The results of calling what() a number of times
        times: (count, what) =>
        {
            if (typeof what !== 'function')
            {
                throw new Error('times needs a function, like times(4, () => pick(rhythms))');
            }
            return Array.from({ length: count }, (_, i) => what(i));
        },

        // The notes of some music, as a list
        notesOf: music => toNotes(music, 'notesOf'),

        // A function that gives one note at a time, never more than some places away in the list
        walk: (notes, furthest = 2) =>
        {
            const list = toNotes(notes, 'walk');
            let at = -1;
            return () =>
            {
                const near = list.map((_, i) => i).filter(i => at < 0 || (i !== at && Math.abs(i - at) <= furthest));
                at = near.length > 0 ? near[Math.floor(Math.random() * near.length)] : at;
                return list[at];
            };
        },

        // Rhythms chosen at random that fill exactly one bar
        fillBar: (rhythms, options) =>
        {
            const meter = parseMeter(Object.assign({}, settings, readOptions(options)).meter);
            const total = barTicks(meter);
            const choices = toChoices(rhythms, 'fillBar').map(([text, weight]) => ({ text, weight, rhythm: parseRhythm(text) }));
            // a tuplet is only readable where a note as long as all of it could start
            const fits = ({ rhythm }, at) => at + rhythm.ticks <= total
                && rhythm.tuplets.every(({ start, ticks }) => (at + start) % ticks === 0);
            const startsWithRest = ({ rhythm }) => rhythm.notes[0].rest;
            const endsTied = ({ rhythm }) => rhythm.notes[rhythm.notes.length - 1].tied;
            // where one can be and still get to the end; also if the one before is tied, since that leads to a note
            const good = { free: Array(total + 1).fill(false), tied: Array(total + 1).fill(false) };
            good.free[total] = good.tied[total] = true;
            const goesOn = (choice, at, tied) => fits(choice, at) && !(tied && startsWithRest(choice))
                && good[endsTied(choice) ? 'tied' : 'free'][at + choice.rhythm.ticks];
            for (let at = total - 1; at >= 0; --at)
            {
                good.free[at] = choices.some(choice => goesOn(choice, at, false));
                good.tied[at] = choices.some(choice => goesOn(choice, at, true));
            }
            let tied = !!openTie && good.tied[0];
            if (!good.free[0])
            {
                throw new Error('These rhythms cannot fill a bar of ' + meter.count + '/' + meter.unit);
            }
            const result = [];
            for (let at = 0; at < total;)
            {
                const now = at;
                const wasTied = tied;
                const text = choose(choices.filter(choice => goesOn(choice, now, wasTied))
                    .map(choice => [choice.text, choice.weight]));
                result.push(text);
                const chosen = choices.find(choice => choice.text === text);
                at += chosen.rhythm.ticks;
                tied = endsTied(chosen);
            }
            return result;
        },

        // One bar. Its last note can be tied to the next one, with the option tie or with x4-. notes: a list, repeated if it is short, a function that gives one note at a time, or a line
        bar: (rhythm, notes = 'B', options) =>
        {
            const used = Object.assign({}, settings, readOptions(options, ['chord', 'tie']));
            const meter = parseMeter(used.meter);
            const parts = toList(rhythm, 'bar').map(parseRhythm);
            const length = parts.reduce((sum, part) => sum + part.ticks, 0);
            if (length !== barTicks(meter))
            {
                throw new Error('This bar is ' + length / ticksPerSixteenth + ' sixteenths long, but '
                    + used.meter + ' needs ' + barTicks(meter) / ticksPerSixteenth
                    // fillBar has already chosen the rhythm by the time bar gets its options
                    + (used.meter !== settings.meter ? '. To change the meter for fillBar too, use set({ meter: \'' + used.meter + '\' }) before' : ''));
            }

            const all = [].concat(...parts.map(part => part.notes));
            const last = all[all.length - 1];
            last.tied = last.tied || (!!used.tie && !last.rest);
            if (all.some((note, n) => note.tied && n + 1 < all.length && all[n + 1].rest))
            {
                throw new Error('A tie must lead to a note, not to a rest');
            }
            const moved = movedBy(used);
            if (openTie && all[0].rest)
            {
                throw new Error('The bar before ends with a tie, so this one cannot start with a rest');
            }
            if (openTie && openTie.moved !== moved)
            {
                throw new Error('The bar before ends with a tie, so this one needs the same transpose, key, mode and move');
            }

            let placed = [];
            if (notes instanceof Line)
            {
                const planned = notes.nextBar(findOnsets(parts, !!openTie), meter, last.tied);
                notes = planned.notes.length > 0 ? planned.notes : 'B';
                placed = planned.chords;
            }
            if (used.chord !== undefined)
            {
                placed = placeChords(typeof used.chord === 'string'
                    ? toList(used.chord, 'chord').map(toChord) : toChordBar(used.chord), meter);
            }

            const list = typeof notes === 'function' ? null : toNotes(notes, 'bar');
            let count = 0;
            let tiedNote = openTie && openTie.note;
            const events = [];
            parts.forEach((part, p) => part.notes.forEach(({ rest, ticks, tuplet, tied }) =>
            {
                const event = { rest, ticks, tied, tuplet: tuplet && { id: p * 100 + tuplet.id, size: tuplet.size } };
                if (!rest)
                {
                    event.note = tiedNote || (list ? list[count % list.length] : notes(count));
                    if (typeof event.note !== 'string' || !/^(\^{1,2}|_{1,2})?[A-Ga-g][,']*$/.test(event.note))
                    {
                        throw new Error('Expected a note like C, ^F or b\', found ' + JSON.stringify(event.note));
                    }
                    count += tiedNote ? 0 : 1;
                    tiedNote = tied ? event.note : null;
                }
                events.push(event);
            }));
            openTie = tiedNote && { note: tiedNote, moved };
            const chords = placed.map(({ at, chord }) => ({ at, name: chord.name }));
            emit({ kind: 'bar', events, chords, meter, options: used });
        },

        // Chords by name, one for each bar: 'Dm7 G7 Cmaj7'. With bar lines, several can share one: 'Dm7 G7 | Cmaj7'
        chords: (names, semitones = 0) =>
        {
            if (typeof names !== 'string')
            {
                throw new Error('chords needs their names, like chords(\'Dm7 G7 Cmaj7\')');
            }
            return parseChords(names, semitones);
        },

        // The notes of a key inside a range, from the lowest
        scaleIn: (key, range = 'C c') =>
        {
            const { first, scale } = parseKey(key);
            const [low, high] = parseRange(range);
            return inRange(scale.map((tone, step) => toNote(spell(toneOf(first) + tone, first.degree + step))), low, high)
                .sort((a, b) => a.tone - b.tone).map(({ pitch }) => toNote(pitch));
        },

        // The seven chords of a key, like 'C' or 'Am', from its first note. They are played with its notes
        chordsIn: (key, size = 4) =>
        {
            if (size !== 3 && size !== 4)
            {
                throw new Error('Chords in a key have 3 or 4 notes');
            }
            const { first, isMinor, scale } = parseKey(key);
            const types = size === 3 ? ['', 'm', 'm', '', '', 'm', 'dim'] : ['maj7', 'm7', 'm7', 'maj7', '7', 'm7', 'm7b5'];
            return scale.map((tone, step) =>
            {
                const own = scale.map((_, i) => scale[(step + i) % 7] + (step + i >= 7 ? 12 : 0) - tone);
                const pitch = spell(toneOf(first) + tone, first.degree + step);
                return makeChord({ degree: mod(pitch.degree, 7), alt: pitch.alt }, types[(step + (isMinor ? 5 : 0)) % 7], own);
            });
        },

        // Any root, with one of these types
        randomChord: (types = 'maj7 m7 7 m7b5') =>
        {
            const type = choose(toChoices(types, 'randomChord'));
            if (!Object.prototype.hasOwnProperty.call(chordTypes, type))
            {
                throw new Error('Unknown type of chord "' + type + '". Expected something like \'maj7 m7 7\'');
            }
            return makeChord(bestRoot(Math.floor(Math.random() * 12), type), type);
        },

        // A melody on chords, for the notes of bars: each bar takes the next one. When they end, they start again.
        // chords: a list, or a function that gives the next ones
        line: (chords, options = {}) =>
        {
            if (typeof chords !== 'function' && typeof chords !== 'string' && !Array.isArray(chords) && !isChord(chords))
            {
                throw new Error('line needs chords, like line(\'Dm7 G7 Cmaj7\')');
            }
            return new Line(chords, options);
        },

        // A note a semitone below or above another one
        approach: note => toNote(choose(semitonesAround(toPitch(note)).map(pitch => [pitch, 1]))),

        // A pattern, once
        play: (text, options) =>
        {
            if (openTie)
            {
                throw new Error('The bar before ends with a tie, which must lead to another bar');
            }
            if (typeof text !== 'string')
            {
                throw new Error('play needs a pattern, like play(\'CDEG\')');
            }
            emit({ kind: 'play', text, options: Object.assign({}, settings, readOptions(options)) });
        },

        // Music made from a few numbers: the page sends how, see src/caleidonote/exercise.ts
        exercise: numbers =>
        {
            const before = Object.assign({}, settings);
            playExercise(numbers);
            // its meter is only for itself
            settings = before;
        },

        // Options for everything that follows
        set: options => { Object.assign(settings, readOptions(options)); },

        // Repeats a function without an end. Without it, the whole script is repeated
        forever: what =>
        {
            if (typeof what !== 'function')
            {
                throw new Error('forever needs a function, like forever(() => { ... })');
            }
            if (loop)
            {
                throw new Error('There can only be one forever');
            }
            loop = what;
        },
    };

    // ---- Running it

    // The line of the script where something happened
    function lineOf(error)
    {
        const stack = String(error && error.stack);
        const at = stack.indexOf(scriptUrl + ':');
        const m = at >= 0 && /^:(\d+)/.exec(stack.slice(at + scriptUrl.length));
        return m ? Number(m[1]) : null;
    }

    function runOnce()
    {
        itemsInRun = 0;
        pass++;
        if (loop)
        {
            inLoop = true;
            loop();
        }
        else
        {
            settings = { meter: '4/4' };
            scope.userScript();
        }
        // a script can prepare things and then call forever, without playing anything before
        if (itemsInRun === 0 && (inLoop || !loop))
        {
            throw new Error('Nothing was played. Use bar(...) or play(...)');
        }
    }

    function sendMusic()
    {
        items = [];
        const message = { type: 'music', items };
        try
        {
            while (items.length < itemsPerRequest)
            {
                runOnce();
            }
        }
        catch (error)
        {
            message.error = { message: String((error && error.message) || error), line: lineOf(error) };
        }
        scope.postMessage(message);
    }

    // Scripts can come from somebody else. They only have to make music, so they do not get the network or what the browser stores
    const notForScripts = ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'WebTransport', 'EventSource', 'importScripts',
        'Worker', 'SharedWorker', 'BroadcastChannel', 'indexedDB', 'caches', 'cookieStore', 'RTCPeerConnection'];
    function lock()
    {
        notForScripts.filter(name => name in scope).forEach(name =>
        {
            for (let owner = scope; owner; owner = Object.getPrototypeOf(owner))
            {
                delete owner[name];
            }
            Object.defineProperty(scope, name, { value: undefined });
        });
    }

    Object.assign(scope, api);
    scope.onmessage = ({ data }) =>
    {
        if (data.type === 'start')
        {
            scriptUrl = data.url;
            const names = Object.keys(api);
            playExercise = new Function(...names, data.library)(...names.map(name => api[name]));
            // Defines userScript. A mistake in the syntax is not caught here: the page gets it, with its line
            const load = scope.importScripts.bind(scope);
            lock();
            load(scriptUrl);
        }
        sendMusic();
    };
    scope.postMessage({ type: 'ready' });
})(self);
