import * as React from 'react';
import Scroller from './Scroller'
import PainterNote from './PainterNote'
import SimpleSlider from './SimpleSlider'
import { Button, Checkbox, FormControlLabel, MuiThemeProvider } from '@material-ui/core'
import './App.css';
import { FaPlay, FaPause } from 'react-icons/fa';
import PatternGenerator from './PatternGenerator';
import PatternLibrary from './PatternLibrary';
import Cheatsheet from './Cheatsheet';
import CodeEditor from './CodeEditor';
import ExercisePanel from './ExercisePanel';
import Sound from './Sound';
import { swings } from './jazz';
import { Exercise, exerciseScript, readExercise, writeExercise } from './exercise';
import { theme } from './theme';
import { insertSnippet, Snippet } from './insertSnippet';
import { examples, exerciseExamples, NamedPattern, scriptExamples } from './savedPatterns';
import { cheatsheet, scriptCheatsheet } from './syntaxExamples';
import ScriptRunner, { ScriptError } from './script/ScriptRunner';
import { parsePattern } from './pattern/parsePattern';
import { ParseError } from './pattern/types';

type Mode = 'pattern' | 'script' | 'exercise';

type AppState = {
    zoom: number,
    bpm: number,
    metronome: boolean,
    playNotes: boolean,
    swing: number,      // which one of swings
    playing: boolean,
    patternText: string,
    patternError: ParseError | null,
    mode: Mode,                 // what is shown and playing
    scriptText: string,
    exercise: Exercise,
    scriptError: ScriptError | null,    // of an exercise too, since it plays as a script
    showSyntax: boolean,
    painter: PainterNote | null
}


class App extends React.Component<{},AppState>
{   
    private patternBox = React.createRef<HTMLTextAreaElement>();
    private cursorPlaced = false;
    private runner: ScriptRunner | null = null;
    private sound = new Sound();

    constructor(props: any)
    {
        super(props);
        this.state = 
        {
            zoom: 1,
            bpm: 50,
            metronome: false,
            playNotes: false,
            swing: 0,
            playing: true,
            painter: null,
            showSyntax: false,
            mode: 'pattern',
            exercise: readExercise(exerciseExamples[0].text),
            scriptText: scriptExamples[0].text,
            scriptError: null,
            ...this.readPattern(examples[0].text)
        }
    }

    // While the text has a mistake the last good pattern keeps playing
    private readPattern(patternText: string): Pick<AppState, 'patternText' | 'patternError'> & { painter?: PainterNote }
    {
        const result = parsePattern(patternText);
        return result.ok
            ? { patternText, patternError: null, painter: new PainterNote(new PatternGenerator(result.pattern)) }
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
    private run = (code: string) =>
    {
        this.stopScript();
        this.setState({ scriptError: null });
        const runner: ScriptRunner = new ScriptRunner(code,
            () => this.setState({ painter: new PainterNote(new PatternGenerator(runner.next)) }),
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
        this.setState({playing:!this.state.playing});
    }

    private onBpmChange = (event:any, value:number) => {
        this.setState({ bpm: Math.round(value) });
    };

    private onMetronomeChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        this.sound.start();
        this.setState({ metronome: event.target.checked });
    };

    private onPlayNotesChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        this.sound.start();
        this.setState({ playNotes: event.target.checked });
    };

    private onSwingChange = (event:any, value:number) => {
        this.setState({ swing: value });
    };

    private onZoomChange = (event:any, value:number) => {
        this.setState({ zoom: value });
    };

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
        const { patternText, patternError, painter, showSyntax, mode, scriptText, scriptError, exercise } = this.state;
        const isScript = mode === 'script';
        const error = mode !== 'pattern'
            ? scriptError && (scriptError.line ? `Line ${scriptError.line}: ` : '') + scriptError.message
            : patternError && `Line ${patternError.line}, column ${patternError.column}: ${patternError.message}`;
        const text = isScript ? scriptText : patternText;
        const modeButton = (name: string, itsMode: Mode, show: () => void) =>
            <Button variant={mode === itsMode ? "outlined" : "text"} aria-pressed={mode === itsMode} onClick={show}>{name}</Button>;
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
                    <FormControlLabel
                        className="soundOption"
                        control={<Checkbox color="primary" checked={this.state.metronome} onChange={this.onMetronomeChange}/>}
                        label="Metronome"
                    />
                    <FormControlLabel
                        className="soundOption"
                        control={<Checkbox color="primary" checked={this.state.playNotes} onChange={this.onPlayNotesChange}/>}
                        label="Play notes"
                    />
                    <SimpleSlider name="Speed" min={20} max={240} step={1} value={this.state.bpm} shown={`${this.state.bpm} BPM`} onChange={this.onBpmChange}/>
                    <SimpleSlider name="Zoom" min={0.1} max={3} value={this.state.zoom} onChange={this.onZoomChange}/>
                    {/* last, so that the others stay where they are */}
                    {this.state.playNotes && <SimpleSlider name="Swing" min={0} max={swings.length - 1} step={1} value={this.state.swing}
                        shown={swings[this.state.swing].name} onChange={this.onSwingChange}/>}
                </div>
                {/* below the sliders: its height follows the zoom, and would move them during a drag */}
                {painter && <Scroller zoom={this.state.zoom} bpm={this.state.bpm} playing={this.state.playing} painter={painter}
                    sound={this.sound} metronome={this.state.metronome} playNotes={this.state.playNotes} swing={swings[this.state.swing]}/>}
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
