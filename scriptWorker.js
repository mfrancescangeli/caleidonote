// Runs a user's script away from the page, so that a loop that never ends cannot freeze it.
// It only decides what to play, and sends it as plain data: writing it as music is up to the page.
// See src/caleidonote/script/README.md. This file is not compiled: it must be plain JavaScript.
//
// From the page: { type: 'start', url } with the script, then { type: 'more' } whenever it needs music.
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
    let items = [];
    let itemsInRun = 0;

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

    function readOptions(options)
    {
        if (options === undefined)
        {
            return {};
        }
        if (!options || typeof options !== 'object')
        {
            throw new Error('The options go between braces, like { transpose: 3 }');
        }
        const unknown = Object.keys(options).find(name => !optionNames.includes(name));
        if (unknown)
        {
            throw new Error('Unknown option "' + unknown + '". There are: ' + optionNames.join(', '));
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
            if (letter === 'z' && (tuplet || tie))
            {
                fail(tuplet ? 'Rests inside a tuplet are not supported yet' : 'A rest cannot have a tie');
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
            fail('The tuplet needs ' + tuplet.missing + ' more note(s)');
        }
        if (notes.some((note, n) => note.tied && (n + 1 === notes.length || notes[n + 1].rest)))
        {
            fail('A tie must lead to a note');
        }
        return { notes, ticks, tuplets };
    }

    // ---- What the script can use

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
        items.push(Object.assign(item, { line: lineOf(new Error()) }));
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

        // A function that gives one note at a time, never more than some places away in the list
        walk: (notes, furthest = 2) =>
        {
            const list = toList(notes, 'walk');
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
            // where one can be and still get to the end
            const good = Array(total + 1).fill(false);
            good[total] = true;
            for (let at = total - 1; at >= 0; --at)
            {
                good[at] = choices.some(choice => fits(choice, at) && good[at + choice.rhythm.ticks]);
            }
            if (!good[0])
            {
                throw new Error('These rhythms cannot fill a bar of ' + meter.count + '/' + meter.unit);
            }
            const result = [];
            for (let at = 0; at < total;)
            {
                const now = at;
                const text = choose(choices.filter(choice => fits(choice, now) && good[now + choice.rhythm.ticks])
                    .map(choice => [choice.text, choice.weight]));
                result.push(text);
                at += choices.find(choice => choice.text === text).rhythm.ticks;
            }
            return result;
        },

        // One bar. notes: a list, repeated if it is short, or a function that gives one note at a time
        bar: (rhythm, notes = 'B', options) =>
        {
            const used = Object.assign({}, settings, readOptions(options));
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

            const list = typeof notes === 'function' ? null : toList(notes, 'bar');
            let count = 0;
            let tiedNote = null;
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
            emit({ kind: 'bar', events, meter, options: used });
        },

        // A pattern, once
        play: (text, options) =>
        {
            if (typeof text !== 'string')
            {
                throw new Error('play needs a pattern, like play(\'CDEG\')');
            }
            emit({ kind: 'play', text, options: Object.assign({}, settings, readOptions(options)) });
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

    Object.assign(scope, api);
    scope.onmessage = ({ data }) =>
    {
        if (data.type === 'start')
        {
            scriptUrl = data.url;
            // Defines userScript. A mistake in the syntax is not caught here: the page gets it, with its line
            scope.importScripts(scriptUrl);
        }
        sendMusic();
    };
    scope.postMessage({ type: 'ready' });
})(self);
