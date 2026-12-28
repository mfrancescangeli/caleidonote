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
import { examples } from './savedPatterns';
import { parsePattern } from './pattern/parsePattern';
import { ParseError } from './pattern/types';

type AppState = {
    zoom: number,
    speed: number,
    playing: boolean,
    patternText: string,
    patternError: ParseError | null,
    showSyntax: boolean,
    painter: PainterNote | null
}


class App extends React.Component<{},AppState>
{   
    private patternBox = React.createRef<HTMLTextAreaElement>();
    private cursorPlaced = false;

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
        this.setState(this.readPattern(text) as AppState);
    }

    private onPatternChange = (event:React.ChangeEvent<HTMLInputElement>) => {
        this.setPattern(event.target.value);
    }

    private onPatternFocus = () => {
        this.cursorPlaced = true;
    }

    private onToggleSyntax = () => {
        this.setState({ showSyntax: !this.state.showSyntax });
    }

    private onPickSnippet = (snippet: Snippet) => {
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
            this.setState(this.readPattern(text.slice(0, edit.start) + edit.text + text.slice(edit.end)) as AppState,
                () => box.setSelectionRange(cursor, cursor));
        }
    }

    render()
    {
        const { patternText, patternError, painter, showSyntax } = this.state;
        return (
            <div>
                <Button variant="contained" color="primary" onClick={this.onTogglePlay} aria-label={this.state.playing?"Pause":"Play"}>{this.state.playing?<FaPause/>:<FaPlay/>}</Button>
                <SimpleSlider name= "Speed" vertical={false} min={10} max={1000} value={this.state.speed} onChange={this.onSpeedChange}/>
                <SimpleSlider name="zoom" vertical={false} min={0.1} max={3} value={this.state.zoom} onChange={this.onZoomChange}/>
                {/* below the sliders: its height follows the zoom, and would move them during a drag */}
                {painter && <Scroller zoom={this.state.zoom} speed={this.state.speed} playing={this.state.playing} painter={painter}/>}
                <div className="editor">
                    <div className="editorColumn">
                        <TextField
                            className="pattern"
                            label="Pattern"
                            fullWidth
                            multiline
                            rows={4}
                            rowsMax={12}
                            variant="outlined"
                            value={patternText}
                            onChange={this.onPatternChange}
                            onFocus={this.onPatternFocus}
                            inputRef={this.patternBox}
                            error={patternError !== null}
                            helperText={patternError ? `Line ${patternError.line}, column ${patternError.column}: ${patternError.message}` : " "}
                            inputProps={{ spellCheck: false, autoCapitalize: "off", autoCorrect: "off" }}
                        />
                        <Button size="small" color="primary" onClick={this.onToggleSyntax} aria-expanded={showSyntax}>
                            {showSyntax ? "Hide syntax" : "Syntax"}
                        </Button>
                        <PatternLibrary text={patternText} canSave={patternError === null} onLoad={this.setPattern}/>
                    </div>
                    {showSyntax && <Cheatsheet onPick={this.onPickSnippet}/>}
                </div>
            </div>
        );
    }
}

export default App
