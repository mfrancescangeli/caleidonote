import * as React from 'react';
import Scroller, { RoundStatus } from './Scroller'
import PainterNote from './PainterNote'
import SimpleSlider from './SimpleSlider'
import { Button, Checkbox, FormControlLabel, MuiThemeProvider } from '@material-ui/core'
import './App.css';
import { FaPlay, FaPause } from 'react-icons/fa';
import PatternGenerator, { patternSource } from './PatternGenerator';
import { addBars } from './addBars';
import PatternLibrary from './PatternLibrary';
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
import { Exercise, exerciseScript, readExercise, writeExercise } from './exercise';
import { theme } from './theme';
import { insertSnippet, Snippet } from './insertSnippet';
import { examples, exerciseExamples, NamedPattern, scriptExamples } from './savedPatterns';
import { cheatsheet, scriptCheatsheet } from './syntaxExamples';
import ScriptRunner, { ScriptError } from './script/ScriptRunner';
import { parsePattern } from './pattern/parsePattern';
import { ParseError, Pattern } from './pattern/types';
import { bass, Clef, treble } from './clefs';

type Mode = 'pattern' | 'script' | 'exercise';

type AppState = {
    bpm: number,
    metronome: boolean,
    playNotes: boolean,
    playChords: boolean,
    showOptions: boolean,
    options: Options,
    practice: Practice,
    isListening: boolean,       // the microphone is ready
    roundWaits: boolean,        // for the microphone
    listenAttempt: number,      // to ask for the microphone again
    playing: boolean,
    patternText: string,
    patternError: ParseError | null,
    mode: Mode,                 // what is shown and playing
    scriptText: string,
    exercise: Exercise,
    scriptError: ScriptError | null,    // of an exercise too, since it plays as a script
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
    // the last ones that could be played
    private pattern: Pattern | null = null;
    private code = '';
    private sound = new Sound();
    private judge = new Judge();

    constructor(props: any)
    {
        super(props);
        this.state = 
        {
            bpm: 50,
            metronome: false,
            playNotes: false,
            playChords: false,
            showOptions: false,
            options: { instrument: 0, voice: 0, chordVoice: 0, swing: 0, backbeats: false, volumes: normalVolumes, zoom: 1 },
            practice: { hideNotes: false, microphone: false, length: 8 },
            isListening: false,
            roundWaits: false,
            listenAttempt: 0,
            playing: true,
            painter: null,
            bars: null,
            roundStatus: null,
            showSyntax: false,
            mode: 'pattern',
            exercise: readExercise(exerciseExamples[0].text),
            scriptText: scriptExamples[0].text,
            scriptError: null,
            ...this.readPattern(examples[0].text, treble)
        }
    }

    private clef = (): Clef => instruments[this.state.options.instrument].clef;

    // While the text has a mistake the last good pattern keeps playing. Another one ends the round
    private readPattern(patternText: string, clef = this.clef()):
        Pick<AppState, 'patternText' | 'patternError'> & { painter?: PainterNote, bars?: null, roundStatus?: null }
    {
        const result = parsePattern(patternText);
        if (result.ok)
        {
            this.pattern = result.pattern;
        }
        return result.ok
            ? { patternText, patternError: null, painter: new PainterNote(new PatternGenerator(addBars(patternSource(result.pattern)), undefined, clef)),
                bars: null, roundStatus: null }
            : { patternText, patternError: result.error };
    }

    componentWillUnmount()
    {
        this.stopScript();
    }

    private stopScript = () =>
    {
        if (this.runner)
        {
            this.runner.stop();
            this.runner = null;
        }
    }

    // What was playing goes on until the script has some music. Unlike patterns, scripts do not run
    // while they are being typed: they start again from something new every time
    // bars: to play a round of it
    private run = (code: string, bars: number | null = null) =>
    {
        this.stopScript();
        this.code = code;
        this.setState({ scriptError: null });
        const runner: ScriptRunner = new ScriptRunner(code,
            () => this.setState({ painter: new PainterNote(new PatternGenerator(addBars(runner.next), undefined, this.clef())),
                bars, roundStatus: null, ...(bars === null ? {} : { playing: true }) } as AppState),
            scriptError => this.setState({ scriptError }));
        this.runner = runner;
    }

    private runScript = () =>
    {
        this.run(this.state.scriptText);
    }

    private showScript = () =>
    {
        if (this.state.mode !== 'script')
        {
            this.openScript(this.state.scriptText);
        }
    }

    private openScript = (scriptText: string) =>
    {
        this.cursorPlaced = false;
        this.setState({ mode: 'script', scriptText }, this.runScript);
    }

    private showExercise = () =>
    {
        if (this.state.mode !== 'exercise')
        {
            this.setExercise(this.state.exercise);
        }
    }

    private setExercise = (exercise: Exercise) =>
    {
        this.setState({ mode: 'exercise', exercise });
        this.run(exerciseScript(exercise));
    }

    // To see how it is made, and change more than its numbers
    private exerciseToScript = () =>
    {
        this.openScript(exerciseScript(this.state.exercise));
    }

    private showPattern = () =>
    {
        if (this.state.mode !== 'pattern')
        {
            this.cursorPlaced = false;
            this.stopScript();
            this.setPattern(this.state.patternText);
        }
    }

    private onLoad = ({ text, kind }: NamedPattern) =>
    {
        if (kind === 'script')
        {
            this.openScript(text);
        }
        else if (kind === 'exercise')
        {
            this.setExercise(readExercise(text));
        }
        else
        {
            this.cursorPlaced = false;
            this.stopScript();
            this.setPattern(text);
        }
    }

    private onTogglePlay = () =>
    {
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
        this.setState({ bpm: Math.round(value) });
    };

    // Browsers only allow sound after a click, and this is one
    private onSoundChange = (change: Partial<Pick<AppState, 'metronome' | 'playNotes' | 'playChords'>>) => {
        this.sound.start();
        this.setState(change as AppState);
    };

    private onToggleOptions = () => {
        this.setState(({ showOptions }) => ({ showOptions: !showOptions }));
    };

    private onOptionsChange = (change: Partial<Options>) => {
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
        if (this.state.mode !== 'pattern')
        {
            this.run(this.code, bars);
        }
        else if (this.pattern)
        {
            this.setState({ painter: new PainterNote(new PatternGenerator(addBars(patternSource(this.pattern)), undefined, this.clef())),
                bars, roundStatus: null, ...(bars === null ? {} : { playing: true }) } as AppState);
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

    private onPracticeChange = (change: Partial<Practice>) => {
        if (change.microphone === false)
        {
            // a round is only for being judged
            if (this.state.bars !== null || this.state.roundWaits)
            {
                this.stopRound();
            }
            this.setState({ isListening: false });
        }
        if (change.microphone)
        {
            // playing along needs one, and it can still be turned off
            this.onSoundChange({ metronome: true });
        }
        this.setState(({ practice }) => ({ practice: { ...practice, ...change } }));
    }

    // It turns on the microphone too, and waits for it
    private onStartRound = () => {
        const { practice, isListening } = this.state;
        if (isListening)
        {
            this.startRound(practice.length);
            return;
        }
        // it can only be done during a click
        this.sound.start();
        if (!practice.microphone)
        {
            this.onPracticeChange({ microphone: true });
        }
        this.setState(({ listenAttempt }) => ({ roundWaits: true, listenAttempt: listenAttempt + 1 }));
    }

    private onListening = (isListening: boolean) => {
        const { roundWaits, practice } = this.state;
        this.setState({ isListening, roundWaits: false });
        if (isListening && roundWaits)
        {
            this.startRound(practice.length);
        }
    }

    private onRound = (roundStatus: RoundStatus) => {
        this.setState({ roundStatus, ...(roundStatus.isOver ? { playing: false } : {}) } as AppState);
    }

    private setPattern = (text: string) => {
        this.setState({ ...this.readPattern(text), mode: 'pattern' } as AppState);
    }

    private onPatternChange = (text: string) => {
        if (this.state.mode === 'script')
        {
            this.setState({ scriptText: text });
        }
        else
        {
            this.setPattern(text);
        }
    }

    private onKeyDown = (event: React.KeyboardEvent) => {
        if (this.state.mode === 'script' && event.key === 'Enter' && (event.ctrlKey || event.metaKey))
        {
            event.preventDefault();
            this.runScript();
        }
    }

    private onPatternFocus = () => {
        this.cursorPlaced = true;
    }

    private onToggleSyntax = () => {
        this.setState({ showSyntax: !this.state.showSyntax });
    }

    private onPickSnippet = (snippet: Snippet) => {
        if (this.state.mode === 'script' && snippet.kind === 'pattern')
        {
            this.onLoad({ name: '', text: snippet.text, kind: 'script' });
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
        box.focus();
        box.setSelectionRange(edit.start, edit.end);
        // Typing it in for the user keeps the browser's undo working, unlike setting the value
        if (!document.execCommand('insertText', false, edit.text))
        {
            const cursor = edit.start + edit.text.length;
            const after = text.slice(0, edit.start) + edit.text + text.slice(edit.end);
            this.setState((this.state.mode === 'script' ? { scriptText: after } : this.readPattern(after)) as AppState,
                () => box.setSelectionRange(cursor, cursor));
        }
    }

    render()
    {
        const { patternText, patternError, painter, showSyntax, mode, scriptText, scriptError, exercise,
            metronome, playNotes, playChords, showOptions, options, practice, bars, roundStatus } = this.state;
        const isScript = mode === 'script';
        const error = mode !== 'pattern'
            ? scriptError && (scriptError.line ? `Line ${scriptError.line}: ` : '') + scriptError.message
            : patternError && `Line ${patternError.line}, column ${patternError.column}: ${patternError.message}`;
        const text = isScript ? scriptText : patternText;
        const modeButton = (name: string, itsMode: Mode, show: () => void) =>
            <Button variant={mode === itsMode ? "outlined" : "text"} aria-pressed={mode === itsMode} onClick={show}>{name}</Button>;
        const soundSwitch = (name: string, isOn: boolean, change: (on: boolean) => Parameters<App['onSoundChange']>[0]) =>
            <FormControlLabel
                className="soundSwitch"
                control={<Checkbox color="primary" checked={isOn} onChange={event => this.onSoundChange(change(event.target.checked))}/>}
                label={name}
            />;
        return (
            <MuiThemeProvider theme={theme}>
                <PatternLibrary
                    text={mode === 'exercise' ? writeExercise(exercise) : text}
                    kind={mode === 'pattern' ? undefined : mode}
                    canSave={mode !== 'pattern' || patternError === null}
                    onLoad={this.onLoad}
                />
                <div className="controls">
                    <Button variant="contained" color="primary" onClick={this.onTogglePlay} aria-label={this.state.playing?"Pause":"Play"}>{this.state.playing?<FaPause/>:<FaPlay/>}</Button>
                    <SimpleSlider name="Speed" min={20} max={240} step={1} value={this.state.bpm} shown={`${this.state.bpm} BPM`} onChange={this.onBpmChange}/>
                    {soundSwitch('Metronome', metronome, on => ({ metronome: on }))}
                    {soundSwitch('Notes', playNotes, on => ({ playNotes: on }))}
                    {soundSwitch('Chords', playChords, on => ({ playChords: on }))}
                    <Button className="optionsButton" color="primary" onClick={this.onToggleOptions} aria-expanded={showOptions} aria-controls="options">
                        Options {showOptions ? "\u25b4" : "\u25be"}
                    </Button>
                </div>
                {showOptions && <OptionsPanel options={options} isOn={{ metronome, notes: playNotes, chords: playChords }} onChange={this.onOptionsChange}/>}
                <section className="panel practice" aria-label="Practice">
                    <PracticeBar practice={practice} bars={bars} round={roundStatus} isWaiting={this.state.roundWaits}
                        onChange={this.onPracticeChange} onStart={this.onStartRound} onStop={this.stopRound}/>
                    {practice.microphone && <HearingPanel key={this.state.listenAttempt} judge={this.judge}
                        piece={mode === 'exercise' ? writeExercise(exercise) : text} length={practice.length}
                        bars={bars} round={roundStatus} bpm={this.state.bpm} onListening={this.onListening}
                        transpose={instruments[options.instrument].semitones}
                        isBass={instruments[options.instrument].clef === bass} hearsApp={this.state.playing && (playNotes || playChords)}/>}
                </section>
                {/* below the options: its height follows the zoom, and would move them during a drag */}
                {painter && <Scroller zoom={options.zoom} bpm={this.state.bpm} playing={this.state.playing} painter={painter}
                    sound={this.sound} metronome={metronome} backbeats={options.backbeats}
                    playNotes={playNotes} playChords={playChords} swing={swings[options.swing]}
                    voice={voices[options.voice]} chordVoice={chordVoices[options.chordVoice]}
                    bars={bars} onRound={this.onRound}
                    judge={practice.microphone ? this.judge : null} hideNotes={practice.hideNotes} transpose={instruments[options.instrument].semitones}/>}
                <div className="editorBar">
                    {modeButton('Pattern', 'pattern', this.showPattern)}
                    {modeButton('Script', 'script', this.showScript)}
                    {modeButton('Exercise', 'exercise', this.showExercise)}
                    {isScript && <Button variant="contained" color="primary" title="Ctrl+Enter" onClick={this.runScript}>Run</Button>}
                    {mode === 'exercise'
                        ? <Button className="syntaxButton" color="primary" onClick={this.exerciseToScript}>Open as script</Button>
                        : <Button className="syntaxButton" color="primary" onClick={this.onToggleSyntax} aria-expanded={showSyntax}>
                            {showSyntax ? "Hide syntax" : "Syntax"}
                        </Button>}
                </div>
                {mode === 'exercise' ? <ExercisePanel exercise={exercise} error={error} onChange={this.setExercise}/> : <CodeEditor
                    label={isScript ? "Script" : "Pattern"}
                    text={text}
                    isScript={isScript}
                    error={error}
                    hint={isScript ? "Press Run (Ctrl+Enter) to play your changes" : "Changes play as you type"}
                    inputRef={this.patternBox}
                    onChange={this.onPatternChange}
                    onFocus={this.onPatternFocus}
                    onKeyDown={this.onKeyDown}
                />}
                {showSyntax && mode !== 'exercise' && <Cheatsheet sections={isScript ? scriptCheatsheet : cheatsheet} isScript={isScript} onPick={this.onPickSnippet}/>}
            </MuiThemeProvider>
        );
    }
}

export default App
