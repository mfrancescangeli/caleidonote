import * as React from 'react';
import Scroller, { RoundStatus } from './Scroller'
import PainterNote from './PainterNote'
import SimpleSlider from './SimpleSlider'
import { Button, Checkbox, FormControlLabel, MuiThemeProvider } from '@material-ui/core'
import './App.css';
import { FaPlay, FaPause } from 'react-icons/fa';
import PatternGenerator, { patternSource, Source } from './PatternGenerator';
import { addBars } from './addBars';
import LibraryBar from './LibraryBar';
import Cheatsheet from './Cheatsheet';
import CodeEditor from './CodeEditor';
import ExercisePanel from './ExercisePanel';
import Sound, { normalVolumes } from './Sound';
import { swings } from './jazz';
import { chordVoices, instruments, voices } from './voices';
import HearingPanel from './HearingPanel';
import Judge from './Judge';
import OptionsPanel, { Options } from './OptionsPanel';
import PracticeBar, { Practice } from './PracticeBar';
import { Exercise, exerciseScript, findExercise, writeExercise } from './exercise';
import { hasCode, Piece, readPiece, soundOf, splitPiece } from './piece';
import { maxTempo, minTempo, PracticeKey, practiceKeys, PracticeSettings, readPracticeSettings, writePracticeSetting } from './practiceSettings';
import Pin, { Changes } from './Pin';
import { theme } from './theme';
import { Edit, insertSnippet, Snippet } from './insertSnippet';
import { examples } from './savedPatterns';
import { cheatsheet, codeCheatsheet } from './syntaxExamples';
import ScriptRunner, { ScriptError } from './script/ScriptRunner';
import { ParseError } from './pattern/types';
import { bass, Clef } from './clefs';

// The code without the numbers of its exercise
function withoutExercise(code: string): string
{
    const found = findExercise(code);
    return found ? `${code.slice(0, found.start)}exercise()${code.slice(found.end)}` : code;
}

// How long to wait, in milliseconds, before the code plays music that is being typed
const typingPause = 500;

type AppState = {
    // The user's own settings, the ones that the text has, and the ones of these that were changed for now.
    // See settings()
    own: PracticeSettings,
    pinned: Partial<PracticeSettings>,
    changed: Partial<PracticeSettings>,
    showOptions: boolean,
    options: Omit<Options, 'swing' | 'backbeats'>,
    microphone: boolean,
    isListening: boolean,       // the microphone is ready
    roundWaits: boolean,        // for the microphone
    listenAttempt: number,      // to ask for the microphone again
    playing: boolean,
    text: string,
    textError: ParseError | null,
    scriptError: ScriptError | null,
    runCode: string | null,     // the code that was run last
    showSyntax: boolean,
    painter: PainterNote | null,
    bars: number | null,        // of the round that is playing or has just finished
    roundStatus: RoundStatus | null
}


class App extends React.Component<{},AppState>
{   
    private patternBox = React.createRef<HTMLTextAreaElement>();
    private cursorPlaced = false;
    private runner: ScriptRunner | null = null;
    // the last one that could be played, and its text: see soundOf
    private piece: Piece | null = null;
    private playingSound = '';
    private typing: number | undefined;
    private sound = new Sound();
    private judge = new Judge();

    constructor(props: any)
    {
        super(props);
        this.state = 
        {
            own: { tempo: 50, swing: 0, metronome: false, backbeats: false, playNotes: false, playChords: false, hideNotes: false, bars: 8 },
            pinned: {},
            changed: {},
            showOptions: false,
            options: { instrument: 0, voice: 0, chordVoice: 0, volumes: normalVolumes, zoom: 1 },
            microphone: false,
            isListening: false,
            roundWaits: false,
            listenAttempt: 0,
            playing: true,
            painter: null,
            bars: null,
            roundStatus: null,
            showSyntax: false,
            text: examples[0].text,
            textError: null,
            scriptError: null,
            runCode: null
        }
    }

    private clef = (): Clef => instruments[this.state.options.instrument].clef;

    // What counts now: the text decides before the user's own settings, and what was changed since before the text
    private settings = (): PracticeSettings => ({ ...this.state.own, ...this.state.pinned, ...this.state.changed });

    componentDidMount()
    {
        this.open(this.state.text);
    }

    componentWillUnmount()
    {
        this.stopScript();
    }

    private stopScript = () =>
    {
        window.clearTimeout(this.typing);
        if (this.runner)
        {
            this.runner.stop();
            this.runner = null;
        }
    }

    // bars: to play a round of it
    private play = (piece: Piece, bars: number | null = null) =>
    {
        this.stopScript();
        this.piece = piece;
        this.setState({ scriptError: null, runCode: piece.code });
        const show = (source: Source) =>
            this.setState({ painter: new PainterNote(new PatternGenerator(addBars(source), undefined, this.clef())),
                bars, roundStatus: null, ...(bars === null ? {} : { playing: true }) } as AppState);
        if (piece.code === null)
        {
            show(patternSource(piece.pattern));
            return;
        }
        // what was playing goes on until the code has some music
        const runner: ScriptRunner = new ScriptRunner(piece.code, () => show(runner.next),
            scriptError => this.setState({ scriptError }), { ...piece.pattern, music: piece.music });
        this.runner = runner;
    }

    // While the text has a mistake, the last good one keeps playing
    private playText = (text: string) =>
    {
        const result = readPiece(text);
        this.setState({ textError: result.ok ? null : result.error });
        if (result.ok)
        {
            this.playingSound = soundOf(text);
            this.play(result.piece);
        }
    }

    private run = () =>
    {
        this.playText(this.state.text);
    }

    private open = (text: string) =>
    {
        this.cursorPlaced = false;
        this.setState({ text, pinned: readPracticeSettings(splitPiece(text).head).values, changed: {} });
        this.playText(text);
    }

    private onLoad = (text: string) =>
    {
        this.open(text);
        this.startSound(text);
    }

    // Browsers want a click or a key for it, so if the text turns something on, that has to be used
    private startSound = (text: string) =>
    {
        const { metronome, playNotes, playChords } = { ...this.state.own, ...readPracticeSettings(splitPiece(text).head).values };
        if (metronome || playNotes || playChords)
        {
            this.sound.start();
        }
    }

    // Where its exercise is in the whole text
    private foundExercise = () =>
    {
        const { text } = this.state;
        const { code } = splitPiece(text);
        const found = findExercise(code || '');
        const codeStart = text.length - (code || '').length;
        return found && { ...found, start: codeStart + found.start, end: codeStart + found.end };
    }

    // From the sliders. They change only its numbers, so it does not wait for Run
    private setExercise = (exercise: Exercise) =>
    {
        const found = this.foundExercise();
        if (found)
        {
            const { text } = this.state;
            const after = text.slice(0, found.start) + writeExercise(exercise) + text.slice(found.end);
            this.setState({ text: after });
            this.playText(after);
        }
    }

    // All of its code instead of the numbers. It is typed in, so that the browser can undo it
    private openExercise = () =>
    {
        const found = this.foundExercise();
        const box = this.patternBox.current;
        if (found && box)
        {
            const { text } = this.state;
            const script = exerciseScript(found.exercise);
            const isAlone = (splitPiece(text).code || '').trim().replace(/;$/, '') === text.slice(found.start, found.end);
            const end = isAlone && text[found.end] === ';' ? found.end + 1 : found.end;
            // braces keep its names apart from the ones of the other code
            this.typeIn(box, { start: found.start, end, text: isAlone ? script : `{\n${script.replace(/^(?=.)/gm, '  ')}\n}` });
            this.run();
        }
    }

    private onTextChange = (text: string) =>
    {
        this.readPins(text);
        this.startSound(text);
        this.setState({ text });
        window.clearTimeout(this.typing);
        const result = readPiece(text);
        this.setState({ textError: result.ok ? null : result.error });
        if (!result.ok || soundOf(text) === this.playingSound)
        {
            return;
        }
        if (result.piece.code === null)
        {
            this.playText(text);
        }
        // Code does something at every letter, so it waits for Run. Music can play without it, if the code is the same,
        // and so can the numbers of an exercise
        else if (withoutExercise(result.piece.code) === withoutExercise(this.state.runCode || ''))
        {
            this.typing = window.setTimeout(() => this.playText(text), typingPause);
        }
    }

    // A control that was moved goes back to the text when its line changes
    private readPins = (text: string) =>
    {
        this.setState(({ pinned: before, changed: changedBefore }) =>
        {
            const pinned = readPracticeSettings(splitPiece(text).head, before).values;
            const changed = { ...changedBefore };
            practiceKeys.filter(key => pinned[key] !== before[key]).forEach(key => delete changed[key]);
            return { pinned, changed };
        });
    }

    // Only how it is practised: the music goes on
    private setPracticeText = (text: string) =>
    {
        this.onTextChange(text);
    }

    private onSettingsChange = (change: Partial<PracticeSettings>) =>
    {
        this.setState(({ own, pinned, changed }) =>
        {
            const after = { own: { ...own }, changed: { ...changed } };
            (Object.keys(change) as PracticeKey[]).forEach(key =>
            {
                Object.assign(pinned[key] === undefined ? after.own : after.changed, { [key]: change[key] });
                if (after.changed[key] === pinned[key])
                {
                    delete after.changed[key];
                }
            });
            return after;
        });
    }

    private onTogglePin = (key: PracticeKey) =>
    {
        const value = this.settings()[key];
        const isPinned = this.state.pinned[key] !== undefined;
        if (isPinned)
        {
            // it stays as it is, but it is the user's own from now on
            this.setState(({ own }) => ({ own: { ...own, [key]: value } }));
        }
        this.setPracticeText(writePracticeSetting(this.state.text, key, isPinned ? null : value));
    }

    private onKeepChanges = () =>
    {
        const { changed } = this.state;
        this.setPracticeText((Object.keys(changed) as PracticeKey[])
            .reduce((text, key) => writePracticeSetting(text, key, changed[key]!), this.state.text));
    }

    private onTogglePlay = () =>
    {
        this.startSound(this.state.text);
        const { bars, roundStatus } = this.state;
        if (bars !== null && roundStatus && roundStatus.isOver)
        {
            // it goes on from there, without an end
            this.setState({ bars: null, roundStatus: null, playing: true });
            return;
        }
        this.setState({playing:!this.state.playing});
    }

    private onBpmChange = (event:any, value:number) => {
        this.onSettingsChange({ tempo: Math.round(value) });
    };

    // Browsers only allow sound after a click, and this is one
    private onSoundChange = (change: Partial<PracticeSettings>) => {
        this.sound.start();
        this.onSettingsChange(change);
    };

    private onToggleOptions = () => {
        this.setState(({ showOptions }) => ({ showOptions: !showOptions }));
    };

    private onOptionsChange = ({ swing, backbeats, ...change }: Partial<Options>) => {
        this.onSettingsChange({ ...(swing === undefined ? {} : { swing }), ...(backbeats === undefined ? {} : { backbeats }) });
        if (change.volumes)
        {
            this.sound.setVolumes(change.volumes);
        }
        const clef = this.clef();
        this.setState(({ options }) => ({ options: { ...options, ...change } }), () =>
        {
            if (this.clef() !== clef)
            {
                this.writeAgain();
            }
        });
    };

    // In another clef. It starts from the beginning, but with the same music as before if there is a mistake in the text
    private writeAgain = (bars: number | null = null) => {
        if (this.piece)
        {
            this.play(this.piece, bars);
        }
    }

    // From the beginning of the music, after a count-in
    private startRound = (bars: number) => {
        this.sound.start();
        this.writeAgain(bars);
    }

    private stopRound = () => {
        this.setState({ bars: null, roundStatus: null, roundWaits: false, playing: false });
    }

    private onPracticeChange = ({ microphone, hideNotes, length }: Partial<Practice>) => {
        if (microphone === false)
        {
            // a round is only for being judged
            if (this.state.bars !== null || this.state.roundWaits)
            {
                this.stopRound();
            }
            this.setState({ isListening: false });
        }
        if (microphone && this.state.pinned.metronome === undefined)
        {
            // playing along needs one, and it can still be turned off
            this.onSoundChange({ metronome: true });
        }
        if (microphone !== undefined)
        {
            this.setState({ microphone });
        }
        this.onSettingsChange({ ...(hideNotes === undefined ? {} : { hideNotes }), ...(length === undefined ? {} : { bars: length }) });
    }

    // It turns on the microphone too, and waits for it
    private onStartRound = () => {
        const { microphone, isListening } = this.state;
        if (isListening)
        {
            this.startRound(this.settings().bars);
            return;
        }
        // it can only be done during a click
        this.sound.start();
        if (!microphone)
        {
            this.onPracticeChange({ microphone: true });
        }
        this.setState(({ listenAttempt }) => ({ roundWaits: true, listenAttempt: listenAttempt + 1 }));
    }

    private onListening = (isListening: boolean) => {
        const { roundWaits } = this.state;
        this.setState({ isListening, roundWaits: false });
        if (isListening && roundWaits)
        {
            this.startRound(this.settings().bars);
        }
    }

    private onRound = (roundStatus: RoundStatus) => {
        this.setState({ roundStatus, ...(roundStatus.isOver ? { playing: false } : {}) } as AppState);
    }

    private onKeyDown = (event: React.KeyboardEvent) => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey))
        {
            event.preventDefault();
            this.run();
        }
    }

    // It starts with all of the music, to be changed from there
    private onAddCode = () => {
        const { text } = this.state;
        const { head } = splitPiece(text);
        const after = `${head.replace(/\s+$/, '')}\n---\nplay(music);`;
        this.readPins(after);
        this.setState({ text: after }, () =>
        {
            const box = this.patternBox.current;
            if (box)
            {
                box.focus();
                box.setSelectionRange(after.length, after.length);
            }
        });
        this.playText(after);
    }

    private onPatternFocus = () => {
        this.cursorPlaced = true;
    }

    private onToggleSyntax = () => {
        this.setState({ showSyntax: !this.state.showSyntax });
    }

    private onPickSnippet = (snippet: Snippet) => {
        if (snippet.kind === 'pattern' && hasCode(snippet.text))
        {
            this.open(snippet.text);
            return;
        }
        const box = this.patternBox.current;
        if (!box)
        {
            return;
        }
        const text = box.value;
        const selection = this.cursorPlaced
            ? { start: box.selectionStart, end: box.selectionEnd }
            : { start: text.length, end: text.length };
        const edit = insertSnippet(text, selection, snippet);
        this.typeIn(box, edit);
    }

    private typeIn = (box: HTMLTextAreaElement, edit: Edit) => {
        const text = box.value;
        box.focus();
        box.setSelectionRange(edit.start, edit.end);
        // Typing it in for the user keeps the browser's undo working, unlike setting the value
        if (!document.execCommand('insertText', false, edit.text))
        {
            const cursor = edit.start + edit.text.length;
            const after = text.slice(0, edit.start) + edit.text + text.slice(edit.end);
            this.onTextChange(after);
            this.setState({}, () => box.setSelectionRange(cursor, cursor));
        }
    }

    render()
    {
        const { text, textError, painter, showSyntax, scriptError, runCode, pinned, changed,
            showOptions, options, microphone, bars, roundStatus } = this.state;
        const { tempo, swing, metronome, backbeats, playNotes, playChords, hideNotes, bars: length } = this.settings();
        const practice = { hideNotes, microphone, length };
        const { code, codeLine } = splitPiece(text);
        const isCode = hasCode(text);
        const found = findExercise(code || '');
        const scriptMessage = scriptError &&
            (scriptError.line ? `Line ${codeLine + scriptError.line}: ` : '') + scriptError.message;
        const error = textError ? `Line ${textError.line}, column ${textError.column}: ${textError.message}` : scriptMessage;
        const pin = (key: PracticeKey) => <Pin setting={key} isOn={pinned[key] !== undefined} onToggle={this.onTogglePin}/>;
        const soundSwitch = (name: string, key: 'metronome' | 'playNotes' | 'playChords', isOn: boolean) =>
            <span className="pinnable">
                <FormControlLabel
                    className="soundSwitch"
                    control={<Checkbox color="primary" checked={isOn} onChange={event => this.onSoundChange({ [key]: event.target.checked })}/>}
                    label={name}
                />
                {pin(key)}
            </span>;
        return (
            <MuiThemeProvider theme={theme}>
                <LibraryBar text={text} canSave={textError === null} onLoad={this.onLoad}/>
                <div className="controls">
                    <Button variant="contained" color="primary" onClick={this.onTogglePlay} aria-label={this.state.playing?"Pause":"Play"}>{this.state.playing?<FaPause/>:<FaPlay/>}</Button>
                    <SimpleSlider name="Speed" min={minTempo} max={maxTempo} step={1} value={tempo} shown={`${tempo} BPM`} onChange={this.onBpmChange}/>
                    {pin('tempo')}
                    {soundSwitch('Metronome', 'metronome', metronome)}
                    {soundSwitch('Notes', 'playNotes', playNotes)}
                    {soundSwitch('Chords', 'playChords', playChords)}
                    <Button className="optionsButton" color="primary" onClick={this.onToggleOptions} aria-expanded={showOptions} aria-controls="options">
                        Options {showOptions ? "\u25b4" : "\u25be"}
                    </Button>
                </div>
                {showOptions && <OptionsPanel options={{ ...options, swing, backbeats }} pin={pin} isOn={{ metronome, notes: playNotes, chords: playChords }} onChange={this.onOptionsChange}/>}
                <section className="panel practice" aria-label="Practice">
                    <PracticeBar pin={pin} practice={practice} bars={bars} round={roundStatus} isWaiting={this.state.roundWaits}
                        onChange={this.onPracticeChange} onStart={this.onStartRound} onStop={this.stopRound}/>
                    {microphone && <HearingPanel key={this.state.listenAttempt} judge={this.judge}
                        piece={soundOf(text)} length={length}
                        bars={bars} round={roundStatus} bpm={tempo} onListening={this.onListening}
                        transpose={instruments[options.instrument].semitones}
                        isBass={instruments[options.instrument].clef === bass} hearsApp={this.state.playing && (playNotes || playChords)}/>}
                </section>
                <Changes pinned={pinned} changed={changed} onBack={() => this.setState({ changed: {} })} onKeep={this.onKeepChanges}/>
                {/* below the options: its height follows the zoom, and would move them during a drag */}
                {painter && <Scroller zoom={options.zoom} bpm={tempo} playing={this.state.playing} painter={painter}
                    sound={this.sound} metronome={metronome} backbeats={backbeats}
                    playNotes={playNotes} playChords={playChords} swing={swings[swing]}
                    voice={voices[options.voice]} chordVoice={chordVoices[options.chordVoice]}
                    bars={bars} onRound={this.onRound}
                    judge={microphone ? this.judge : null} hideNotes={hideNotes} transpose={instruments[options.instrument].semitones}/>}
                <div className="editorBar">
                    {isCode
                        ? <Button variant="contained" color="primary" title="Ctrl+Enter" onClick={this.run}>Run</Button>
                        : <Button color="primary" title="To change how the music is played each time, in JavaScript" onClick={this.onAddCode}>Add code</Button>}
                    <Button className="syntaxButton" color="primary" onClick={this.onToggleSyntax} aria-expanded={showSyntax}>
                        {showSyntax ? "Hide syntax" : "Syntax"}
                    </Button>
                </div>
                {found && <ExercisePanel exercise={found.exercise} onChange={this.setExercise} onOpen={this.openExercise}/>}
                <CodeEditor
                    label="Text"
                    text={text}
                    error={error}
                    hint={!isCode ? "Changes play as you type"
                        : withoutExercise(code || '') === withoutExercise(runCode || '') ? "Changes to the music play as you type. For the code, press Run (Ctrl+Enter)"
                        : "Press Run (Ctrl+Enter) to play the new code"}
                    inputRef={this.patternBox}
                    onChange={this.onTextChange}
                    onFocus={this.onPatternFocus}
                    onKeyDown={this.onKeyDown}
                />
                {showSyntax && <Cheatsheet sections={isCode ? codeCheatsheet.concat(cheatsheet) : cheatsheet} onPick={this.onPickSnippet}/>}
            </MuiThemeProvider>
        );
    }
}

export default App
