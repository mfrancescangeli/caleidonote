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
import { examples } from './savedPatterns';
import { parsePattern } from './pattern/parsePattern';
import { ParseError } from './pattern/types';

type AppState = {
    zoom: number,
    speed: number,
    playing: boolean,
    patternText: string,
    patternError: ParseError | null,
    painter: PainterNote | null
}


class App extends React.Component<{},AppState>
{   
    constructor(props: any)
    {
        super(props);
        this.state = 
        {
            zoom: 1,
            speed: 70,
            playing: true,
            painter: null,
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

    render()
    {
        const { patternText, patternError, painter } = this.state;
        return (
            <div>
                <Button variant="contained" color="primary" onClick={this.onTogglePlay} aria-label={this.state.playing?"Pause":"Play"}>{this.state.playing?<FaPause/>:<FaPlay/>}</Button>
                <SimpleSlider name= "Speed" vertical={false} min={10} max={1000} value={this.state.speed} onChange={this.onSpeedChange}/>
                <SimpleSlider name="zoom" vertical={false} min={0.1} max={3} value={this.state.zoom} onChange={this.onZoomChange}/>
                {/* below the sliders: its height follows the zoom, and would move them during a drag */}
                {painter && <Scroller zoom={this.state.zoom} speed={this.state.speed} playing={this.state.playing} painter={painter}/>}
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
                    error={patternError !== null}
                    helperText={patternError ? `Line ${patternError.line}, column ${patternError.column}: ${patternError.message}` : " "}
                    inputProps={{ spellCheck: false, autoCapitalize: "off", autoCorrect: "off" }}
                />
                <PatternLibrary text={patternText} canSave={patternError === null} onLoad={this.setPattern}/>
            </div>
        );
    }
}

export default App