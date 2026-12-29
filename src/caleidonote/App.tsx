import * as React from 'react';
//import 'rc-slider/assets/index.css';
import Scroller from './Scroller'
import PainterNote from './PainterNote'
import SimpleSlider from './SimpleSlider'
import { Button, TextField } from '@material-ui/core'
import './App.css';
import { FaPlay, FaPause } from 'react-icons/fa';
import PatternGenerator from './PatternGenerator';
import PatternLibrary from './PatternLibrary';
import Cheatsheet from './Cheatsheet';
import { insertSnippet, Snippet } from './insertSnippet';
import { examples, NamedPattern, scriptExamples } from './savedPatterns';
import { cheatsheet, scriptCheatsheet } from './syntaxExamples';
import ScriptRunner, { ScriptError } from './script/ScriptRunner';
import { parsePattern } from './pattern/parsePattern';
import { ParseError } from './pattern/types';

type AppState = {
    zoom: number,
    speed: number,
    playing: boolean,
    patternText: string,
    patternError: ParseError | null,
    isScript: boolean,          // which one is in the box and playing
    scriptText: string,
    scriptError: ScriptError | null,
    showSyntax: boolean,
    painter: PainterNote | null
}


class App extends React.Component<{},AppState>
{   
    private patternBox = React.createRef<HTMLTextAreaElement>();
    private cursorPlaced = false;
    private runner: ScriptRunner | null = null;

    constructor(props: any)
    {
        super(props);
        this.state = 
        {
            zoom: 1,
            speed: 70,
            playing: true,
            painter: null,
            showSyntax: false,
            isScript: false,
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
    private runScript = () =>
    {
        this.stopScript();
        this.setState({ scriptError: null });
        const runner: ScriptRunner = new ScriptRunner(this.state.scriptText,
            () => this.setState({ painter: new PainterNote(new PatternGenerator(runner.next)) }),
            scriptError => this.setState({ scriptError }));
        this.runner = runner;
    }

    private showScript = () =>
    {
        if (!this.state.isScript)
        {
            this.cursorPlaced = false;
            this.setState({ isScript: true }, this.runScript);
        }
    }

    private showPattern = () =>
    {
        if (this.state.isScript)
        {
            this.cursorPlaced = false;
            this.stopScript();
            this.setPattern(this.state.patternText);
        }
    }

    private onLoad = ({ text, kind }: NamedPattern) =>
    {
        this.cursorPlaced = false;
        if (kind === 'script')
        {
            this.setState({ isScript: true, scriptText: text }, this.runScript);
        }
        else
        {
            this.stopScript();
            this.setPattern(text);
        }
    }

    private onTogglePlay = () =>
    {
        this.setState({playing:!this.state.playing});
    }

    private onSpeedChange = (event:any, value:number) => {
        this.setState({ speed: value });
    };

    private onZoomChange = (event:any, value:number) => {
        this.setState({ zoom: value });
    };

    private setPattern = (text: string) => {
        this.setState({ ...this.readPattern(text), isScript: false } as AppState);
    }

    private onPatternChange = (event:React.ChangeEvent<HTMLInputElement>) => {
        if (this.state.isScript)
        {
            this.setState({ scriptText: event.target.value });
        }
        else
        {
            this.setPattern(event.target.value);
        }
    }

    private onKeyDown = (event: React.KeyboardEvent) => {
        if (this.state.isScript && event.key === 'Enter' && (event.ctrlKey || event.metaKey))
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
        if (this.state.isScript && snippet.kind === 'pattern')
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
            this.setState((this.state.isScript ? { scriptText: after } : this.readPattern(after)) as AppState,
                () => box.setSelectionRange(cursor, cursor));
        }
    }

    render()
    {
        const { patternText, patternError, painter, showSyntax, isScript, scriptText, scriptError } = this.state;
        const error = isScript
            ? scriptError && (scriptError.line ? `Line ${scriptError.line}: ` : '') + scriptError.message
            : patternError && `Line ${patternError.line}, column ${patternError.column}: ${patternError.message}`;
        return (
            <div>
                <Button variant="contained" color="primary" onClick={this.onTogglePlay} aria-label={this.state.playing?"Pause":"Play"}>{this.state.playing?<FaPause/>:<FaPlay/>}</Button>
                <SimpleSlider name= "Speed" vertical={false} min={10} max={1000} value={this.state.speed} onChange={this.onSpeedChange}/>
                <SimpleSlider name="zoom" vertical={false} min={0.1} max={3} value={this.state.zoom} onChange={this.onZoomChange}/>
                {/* below the sliders: its height follows the zoom, and would move them during a drag */}
                {painter && <Scroller zoom={this.state.zoom} speed={this.state.speed} playing={this.state.playing} painter={painter}/>}
                <div className="editor">
                    <div className="editorColumn">
                        <div className="modes">
                            <Button size="small" variant={isScript ? "text" : "outlined"} aria-pressed={!isScript} onClick={this.showPattern}>Pattern</Button>
                            <Button size="small" variant={isScript ? "outlined" : "text"} aria-pressed={isScript} onClick={this.showScript}>Script</Button>
                            {isScript && <Button size="small" variant="contained" color="primary" className="run" title="Ctrl+Enter" onClick={this.runScript}>Run</Button>}
                        </div>
                        <TextField
                            className="pattern"
                            label={isScript ? "Script" : "Pattern"}
                            fullWidth
                            multiline
                            rows={4}
                            rowsMax={isScript ? 24 : 12}
                            variant="outlined"
                            value={isScript ? scriptText : patternText}
                            onChange={this.onPatternChange}
                            onFocus={this.onPatternFocus}
                            onKeyDown={this.onKeyDown}
                            inputRef={this.patternBox}
                            error={error !== null}
                            helperText={error || (isScript ? "Press Run (Ctrl+Enter) to play your changes" : " ")}
                            inputProps={{ spellCheck: false, autoCapitalize: "off", autoCorrect: "off" }}
                        />
                        <Button size="small" color="primary" onClick={this.onToggleSyntax} aria-expanded={showSyntax}>
                            {showSyntax ? "Hide syntax" : "Syntax"}
                        </Button>
                        <PatternLibrary text={isScript ? scriptText : patternText} isScript={isScript} canSave={isScript || patternError === null} onLoad={this.onLoad}/>
                    </div>
                    {showSyntax && <Cheatsheet sections={isScript ? scriptCheatsheet : cheatsheet} onPick={this.onPickSnippet}/>}
                </div>
            </div>
        );
    }
}

export default App
