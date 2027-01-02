import * as React from 'react';
import Scroller, { RoundStatus } from './Scroller'
import PainterNote from './PainterNote'
import SimpleSlider from './SimpleSlider'
import { Button, Checkbox, FormControlLabel, MuiThemeProvider } from '@material-ui/core'
import './App.css';
import { FaPlay, FaPause, FaRedoAlt } from 'react-icons/fa';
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
import ScriptRunner, { ScriptError } from './script/ScriptRunner';
import { ParseError } from './pattern/types';
import { bass, Clef } from './clefs';

type AppState = {
    // The user's own settings, the ones that the text has, and the ones of these that were changed for now.
    // See settings()
    own: PracticeSettings,
    pinned: Partial<PracticeSettings>,
    changed: Partial<PracticeSettings>,
    showOptions: boolean,
    options: Omit<Options, 'swing' | 'backbeats'>,
    checking: boolean | null,   // what the user plays. null: only while practising
    microphone: boolean,        // on, or asked for
    isListening: boolean,       // the microphone is ready
    roundWaits: boolean,        // for the microphone
    listenAttempt: number,      // to ask for the microphone again
    playing: boolean,
    text: string,
    textError: ParseError | null,
    scriptError: ScriptError | null,
    playedSound: string,        // of the text that is playing: see soundOf
    showSyntax: boolean,
    painter: PainterNote | null,
    bars: number | null,        // of the round that is playing or has just finished
    roundStatus: RoundStatus | null
}


// What counts now: the text decides before the user's own settings, and what was changed since before the text
const settingsOf = ({ own, pinned, changed }: AppState): PracticeSettings => ({ ...own, ...pinned, ...changed });

class App extends React.Component<{},AppState>
{   
    private patternBox = React.createRef<HTMLTextAreaElement>();
    private cursorPlaced = false;
    private runner: ScriptRunner | null = null;
    // the last one that could be played
    private piece: Piece | null = null;
    // whether the music that is being prepared starts as soon as it is ready
    private starts = false;
    private sound = new Sound();
    private judge = new Judge();

    constructor(props: any)
    {
        super(props);
        this.state = 
        {
            own: { tempo: 50, swing: 0, metronome: false, backbeats: false, playNotes: false, playChords: false, hideNotes: false, practice: false, bars: 8 },
            pinned: {},
            changed: {},
            showOptions: false,
            options: { instrument: 0, voice: 0, chordVoice: 0, volumes: normalVolumes, zoom: 1 },
            checking: null,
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
            playedSound: ''
        }
    }

    private clef = (): Clef => instruments[this.state.options.instrument].clef;

    private settings = (): PracticeSettings => settingsOf(this.state);

    componentDidMount()
    {
        // unless there was a draft to open: see LibraryBar
        this.setState({}, () => this.piece || this.open(this.state.text));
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

    // In practice mode it gets ready for a round, and waits for Play. starts: not to wait for it, or to play even if it was paused
    private play = (piece: Piece, starts = false) =>
    {
        this.stopScript();
        this.piece = piece;
        this.starts = starts;
        this.setState({ scriptError: null });
        const show = (source: Source) =>
        {
            const painter = new PainterNote(new PatternGenerator(addBars(source), undefined, this.clef()));
            this.setState(state =>
            {
                const { practice, bars } = settingsOf(state);
                return { painter, bars: practice ? bars : null, roundStatus: null, playing: this.starts || (!practice && state.playing),
                    ...(practice ? {} : this.withoutPractice(state)) } as AppState;
            });
        };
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
    private playText = (text: string, starts = false) =>
    {
        const result = readPiece(text);
        this.setState({ textError: result.ok ? null : result.error });
        if (result.ok)
        {
            this.setState(state => ({ ...this.withSettingsOf(text, state), playedSound: soundOf(text) }));
            this.play(result.piece, starts);
        }
        else if (starts && this.piece)
        {
            this.play(this.piece, true);
        }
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

    // From the sliders
    private setExercise = (exercise: Exercise) =>
    {
        const found = this.foundExercise();
        if (found)
        {
            const { text } = this.state;
            this.onTextChange(text.slice(0, found.start) + writeExercise(exercise) + text.slice(found.end));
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
        }
    }

    // What is typed counts when it is played, and not before: until then nothing changes, not even the music that is ready
    private onTextChange = (text: string) =>
    {
        const result = readPiece(text);
        this.setState({ text, textError: result.ok ? null : result.error });
    }

    // The settings that the text has count from now on. A control that was moved goes back to the text if its line has changed
    private withSettingsOf = (text: string, { pinned: before, changed: changedBefore }: AppState) =>
    {
        const pinned = readPracticeSettings(splitPiece(text).head).values;
        const changed = { ...changedBefore };
        practiceKeys.filter(key => pinned[key] !== before[key]).forEach(key => delete changed[key]);
        return { pinned, changed };
    }

    // Whether the text has something that is not played yet
    private isTextNew = (): boolean =>
    {
        const { text, playedSound, pinned } = this.state;
        const { values } = readPracticeSettings(splitPiece(text).head);
        return soundOf(text) !== playedSound || practiceKeys.some(key => values[key] !== pinned[key]);
    }

    private onSettingsChange = (change: Partial<PracticeSettings>) =>
    {
        const before = this.settings();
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
        }, () => this.followPractice(before));
    }

    private onUndoChanges = () =>
    {
        const before = this.settings();
        this.setState({ changed: {} }, () => this.followPractice(before));
    }

    // After a control was used: practice mode gets ready or ends, and a round that has not started gets its new length
    private followPractice = (before: PracticeSettings) =>
    {
        const { bars, roundStatus, playing, roundWaits } = this.state;
        const now = this.settings();
        if (before.practice && !now.practice)
        {
            // it goes on from there, without an end
            this.setState(state => ({ bars: null, roundStatus: null, ...this.withoutPractice(state) }));
        }
        else if (now.practice && (!before.practice || (now.bars !== before.bars && !roundStatus && !playing && !roundWaits)) && bars !== now.bars)
        {
            this.writeAgain();
        }
    }

    // The microphone stays on only if it was asked for
    private withoutPractice = ({ checking, microphone, isListening }: AppState) =>
        ({ roundWaits: false, microphone: microphone && checking === true, isListening: isListening && checking === true });

    // It is the same value in the text and in the control, so there is nothing to play again
    private onTogglePin = (key: PracticeKey) =>
    {
        const value = this.settings()[key];
        const isPinned = this.state.pinned[key] !== undefined;
        this.setState(({ own, pinned: pinnedBefore, changed: changedBefore }) =>
        {
            const [pinned, changed] = [{ ...pinnedBefore }, { ...changedBefore }];
            delete changed[key];
            if (isPinned)
            {
                // it stays as it is, but it is the user's own from now on
                delete pinned[key];
                return { pinned, changed, own: { ...own, [key]: value } };
            }
            return { pinned: { ...pinned, [key]: value }, changed, own };
        });
        this.onTextChange(writePracticeSetting(this.state.text, key, isPinned ? null : value));
    }

    private onKeepChanges = () =>
    {
        const { changed } = this.state;
        this.setState(({ pinned }) => ({ pinned: { ...pinned, ...changed }, changed: {} }));
        this.onTextChange((Object.keys(changed) as PracticeKey[])
            .reduce((text, key) => writePracticeSetting(text, key, changed[key]!), this.state.text));
    }

    private onTogglePlay = () =>
    {
        const { playing, roundWaits, roundStatus, text } = this.state;
        if (playing || roundWaits)
        {
            this.starts = false;
            this.setState({ playing: false, roundWaits: false });
            return;
        }
        const { practice } = this.settings();
        if (practice && (roundStatus ? roundStatus.isOver : this.isTextNew()))
        {
            this.replay();
            return;
        }
        this.startSound(text);
        if (!this.waitForMicrophone(practice))
        {
            this.starts = true;
            this.setState({ playing: true });
        }
    }

    // From the beginning, with all that was changed in the text
    private replay = () =>
    {
        const { text } = this.state;
        this.sound.start();
        // with a mistake in the text, what was playing starts again
        const { practice } = settingsOf(readPiece(text).ok ? { ...this.state, ...this.withSettingsOf(text, this.state) } : this.state);
        this.playText(text, !this.waitForMicrophone(practice));
    }

    // In practice mode, whether it is needed and not ready: then the round starts when it is. See onListening
    private waitForMicrophone = (practice: boolean): boolean =>
    {
        if (!practice || this.state.checking === false || this.state.isListening)
        {
            return false;
        }
        this.sound.start();
        this.turnOnMicrophone();
        this.setState(({ listenAttempt }) => ({ roundWaits: true, playing: false, listenAttempt: listenAttempt + 1 }));
        return true;
    }

    // While practising it is checked, unless the user does not want to
    private isChecking = (): boolean =>
    {
        const { checking } = this.state;
        return checking === null ? this.settings().practice : checking;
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
    private writeAgain = () => {
        if (this.piece)
        {
            this.play(this.piece);
        }
    }

    private turnOnMicrophone = () => {
        if (!this.state.microphone)
        {
            this.needMetronome();
            this.setState({ microphone: true });
        }
    }

    // Playing along needs one, and it can still be turned off
    private needMetronome = () => {
        if (this.state.pinned.metronome === undefined)
        {
            this.onSoundChange({ metronome: true });
        }
    }

    private onPracticeChange = ({ checking, length, ...change }: Partial<Practice>) => {
        if (checking !== undefined)
        {
            this.setState({ checking });
            if (checking)
            {
                this.turnOnMicrophone();
            }
            else
            {
                // a round that was waiting for it can be started without it
                this.setState({ microphone: false, isListening: false, roundWaits: false });
            }
        }
        if (change.practice)
        {
            this.needMetronome();
        }
        this.onSettingsChange({ ...change, ...(length === undefined ? {} : { bars: length }) });
    }

    private onListening = (isListening: boolean) => {
        const { roundWaits } = this.state;
        this.setState({ isListening, roundWaits: false });
        if (isListening && roundWaits)
        {
            // if its code has no music yet, it starts when it has
            this.starts = true;
            this.setState({ playing: true });
        }
    }

    private onRound = (roundStatus: RoundStatus) => {
        this.setState({ roundStatus, ...(roundStatus.isOver ? { playing: false } : {}) } as AppState);
    }

    private onKeyDown = (event: React.KeyboardEvent) => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey))
        {
            event.preventDefault();
            this.replay();
        }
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
        const { text, textError, painter, showSyntax, scriptError, playedSound, pinned, changed,
            showOptions, options, microphone, bars, roundStatus, roundWaits } = this.state;
        const { tempo, swing, metronome, backbeats, playNotes, playChords, hideNotes, practice, bars: length } = this.settings();
        const isStarted = this.state.playing || roundWaits;
        const isNew = textError === null && this.isTextNew();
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
                    <Button variant="contained" color="primary" onClick={this.onTogglePlay} aria-label={isStarted ? 'Pause' : 'Play'} title={isStarted ? 'Pause' : 'Play'}>{isStarted ? <FaPause/> : <FaPlay/>}</Button>
                    <Button className="replayButton" variant={isNew ? 'contained' : 'outlined'} color="primary" onClick={this.replay} aria-label="Replay"
                        title="Replay from the beginning, with your changes (Ctrl+Enter)"><FaRedoAlt/></Button>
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
                    <PracticeBar pin={pin} practice={{ practice, hideNotes, checking: this.isChecking(), length }} playing={this.state.playing} bars={bars}
                        round={roundStatus} isWaiting={roundWaits} onChange={this.onPracticeChange}/>
                    {microphone && <HearingPanel key={this.state.listenAttempt} judge={this.judge}
                        piece={playedSound} length={length}
                        bars={bars} round={roundStatus} bpm={tempo} onListening={this.onListening}
                        transpose={instruments[options.instrument].semitones}
                        isBass={instruments[options.instrument].clef === bass} hearsApp={this.state.playing && (playNotes || playChords)}/>}
                </section>
                <Changes pinned={pinned} changed={changed} onBack={this.onUndoChanges} onKeep={this.onKeepChanges}/>
                {/* below the options: its height follows the zoom, and would move them during a drag */}
                {painter && <Scroller zoom={options.zoom} bpm={tempo} playing={this.state.playing} painter={painter}
                    sound={this.sound} metronome={metronome} backbeats={backbeats}
                    playNotes={playNotes} playChords={playChords} swing={swings[swing]}
                    voice={voices[options.voice]} chordVoice={chordVoices[options.chordVoice]}
                    bars={bars} onRound={this.onRound}
                    judge={microphone ? this.judge : null} hideNotes={hideNotes} transpose={instruments[options.instrument].semitones}/>}
                <div className="editorBar">
                    {/* on a phone the other one is far from here */}
                    {isNew && <Button className="editorReplay" variant="contained" color="primary" onClick={this.replay}><FaRedoAlt/>Replay</Button>}
                    <Button className="syntaxButton" color="primary" onClick={this.onToggleSyntax} aria-expanded={showSyntax}>
                        {showSyntax ? "Hide syntax" : "Syntax"}
                    </Button>
                </div>
                {found && <ExercisePanel exercise={found.exercise} onChange={this.setExercise} onOpen={this.openExercise}/>}
                <CodeEditor
                    label="Text"
                    text={text}
                    error={error}
                    hint={isNew ? 'Press Replay (Ctrl+Enter) to hear your changes' : 'Changes wait for Replay (Ctrl+Enter)'}
                    inputRef={this.patternBox}
                    onChange={this.onTextChange}
                    onFocus={this.onPatternFocus}
                    onKeyDown={this.onKeyDown}
                />
                {showSyntax && <Cheatsheet isCode={isCode} onPick={this.onPickSnippet}/>}
            </MuiThemeProvider>
        );
    }
}

export default App
