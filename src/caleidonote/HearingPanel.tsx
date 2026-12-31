import * as React from 'react';
import Microphone from './Microphone';
import NoteTracker, { HeardNote } from './NoteTracker';
import Judge from './Judge';
import { RoundStatus } from './Scroller';
import { nameOf } from './noteNames';
import { Button } from '@material-ui/core';

// Middle C is in octave 4
const octaveOf = (tone: number) => Math.floor(tone / 12) + 4;

const remembered = 16;
const lengths = [4, 8, 16, 32];
const roundsKept = 6;
// In cents: closer than this is in tune
const inTune = 10;
// The loudness that fills the bar, and the quietest that shows, in decibels
const loudest = -15;
const quietest = -65;
// In readings, about a third of a second: every note is unclear when it starts
const unclearFor = 20;

type Props = {
    judge: Judge,
    piece: string,          // only rounds of the same one are compared
    bars: number | null,    // of the current round, or null without one
    round: RoundStatus | null,
    bpm: number,
    onStartRound: (bars: number) => void,
    onStopRound: () => void,
    transpose: number,      // semitones from what is written to what is heard
    isBass: boolean,
    hearsApp: boolean       // the app is making sounds too
};
// cents: from the current note. lastTone stays after the note has ended
// isUnclear: there is a sound, but not a note
type State = { isReady: boolean, error: string | null, isSounding: boolean, isUnclear: boolean, last: HeardNote | null, cents: number, notes: HeardNote[],
    length: number,         // of the next round, in bars
    rounds: { share: number, bars: number, bpm: number }[],     // the last ones that were finished
    version: number };      // of what the judge says

// Shows the note that the microphone hears, as it is written for the instrument, and how it goes with the score
class HearingPanel extends React.Component<Props, State>
{
    state: State = { isReady: false, error: null, isSounding: false, isUnclear: false, last: null, cents: 0, notes: [], length: 8, rounds: [], version: -1 };

    private microphone = new Microphone();
    private tracker = new NoteTracker();
    private level = React.createRef<HTMLDivElement>();
    private animation = 0;
    private isGone = false;
    // how many readings in a row were not clear
    private unclear = 0;

    componentDidMount()
    {
        this.microphone.start().then(() =>
        {
            if (!this.isGone)
            {
                this.setState({ isReady: true });
                this.animation = window.requestAnimationFrame(this.step);
            }
        }, error => !this.isGone && this.setState({ error: error.message }));
    }

    componentDidUpdate(prevProps: Props)
    {
        const { round, bars, bpm, piece } = this.props;
        if (piece !== prevProps.piece && this.state.rounds.length > 0)
        {
            this.setState({ rounds: [] });
        }
        const isOver = (status: RoundStatus | null) => status !== null && status.isOver;
        if (bars !== null && isOver(round) && !isOver(prevProps.round))
        {
            const rounds = this.state.rounds.concat({ share: this.share(), bars, bpm }).slice(-roundsKept);
            this.setState({ rounds });
        }
    }

    componentWillUnmount()
    {
        this.isGone = true;
        window.cancelAnimationFrame(this.animation);
        this.microphone.stop();
    }

    private step = () =>
    {
        this.animation = window.requestAnimationFrame(this.step);
        const { judge, isBass } = this.props;
        if (judge.version !== this.state.version)
        {
            this.setState({ version: judge.version });
        }
        const readings = this.microphone.read(isBass);
        if (readings.length === 0)
        {
            return;
        }
        const reading = readings[readings.length - 1];
        if (this.level.current)
        {
            const decibels = 20 * Math.log10(reading.level + 1e-9);
            const part = Math.min(1, Math.max(0, (decibels - quietest) / (loudest - quietest)));
            this.level.current.style.transform = `scaleX(${part})`;
        }
        const added = readings.map(one => this.tracker.hear(one, one.time)).filter(note => note !== null) as HeardNote[];
        const isNew = added.length > 0;
        judge.hear(readings);
        added.forEach(({ tone, since }) => judge.play({ tone, at: since }));
        const { current } = this.tracker;
        const { isSounding, isUnclear, cents, notes } = this.state;
        readings.forEach(({ tone, loudness }) => { this.unclear = tone === null && loudness > 0 ? this.unclear + 1 : 0; });
        if ((this.unclear > unclearFor) !== isUnclear)
        {
            this.setState({ isUnclear: this.unclear > unclearFor });
        }
        if (isNew)
        {
            this.setState({ notes: notes.concat(added).slice(-remembered), last: added[added.length - 1] });
        }
        // a little smoother than what is heard, to be readable
        const heard = current && reading.tone !== null ? Math.max(-50, Math.min(50, (reading.tone - current.tone) * 100)) : null;
        const shown = heard === null ? cents : Math.round(isNew ? heard : cents + (heard - cents) * 0.2);
        if ((current !== null) !== isSounding || shown !== cents)
        {
            this.setState({ isSounding: current !== null, cents: shown });
        }
    }

    // how many of the notes were right, up to 100
    private share = (): number =>
    {
        const { right, wrong, missed } = this.props.judge.counts;
        return Math.round(100 * right / Math.max(1, right + wrong + missed));
    }

    private renderRound = () =>
    {
        const { bars, round, onStartRound, onStopRound } = this.props;
        const { length, rounds } = this.state;
        if (bars !== null && !(round && round.isOver))
        {
            return <div className="round">
                <span>{!round || round.count > 0 ? 'Get ready\u2026' : `Bar ${round.bar} of ${bars}`}</span>
                <Button size="small" color="primary" onClick={onStopRound}>Stop</Button>
            </div>;
        }
        // only the ones of the same length can be compared
        const alike = rounds.filter(one => one.bars === length);
        return <>
            <div className="round">
                <span>Play a round of</span>
                {lengths.map(one => <Button key={one} size="small" variant={one === length ? 'outlined' : 'text'} aria-pressed={one === length}
                    onClick={() => this.setState({ length: one })}>{one}</Button>)}
                <span>bars</span>
                <Button size="small" variant="contained" color="primary" onClick={() => onStartRound(length)}>{bars === null ? 'Start' : 'Play again'}</Button>
            </div>
            {alike.length > 1 && <span>Your rounds of {length} bars: {alike.map(({ share, bpm }) => `${share}% at ${bpm} BPM`).join(', ')}</span>}
        </>;
    }

    private renderResults = () =>
    {
        const { judge, transpose, bars, round } = this.props;
        const { right, wrong, missed, unsure } = judge.counts;
        const judged = right + wrong + missed;
        if (judged === 0)
        {
            const { notes } = this.state;
            return bars !== null && !(round && round.isOver) ? null : <>
                <span>Or play along with the score: notes turn <b className="right">green</b> if they are right,
                    {' '}<b className="wrong">red</b> with what you played if they are wrong, and <b className="missed">orange</b> if you missed them</span>
                <div className="lastNotes">{notes.map(({ id, tone }) => <b key={id}>{nameOf(tone - transpose)}</b>)}</div>
            </>;
        }
        const weakest = judge.weakest(3);
        return <>
            <div>
                <b className="share">{this.share()}%</b>
                <span><b className="right">{right} right</b>, <b className="wrong">{wrong} wrong</b>, <b className="missed">{missed} missed</b>
                    {unsure > 0 && `, ${unsure} not sure`}</span>
                {round && round.isOver && <span className="total">{`${right} of ${judged} notes in ${bars} bars`}</span>}
                {bars === null && <Button size="small" color="primary" onClick={judge.startAgain}>Count from here</Button>}
            </div>
            <span>{judge.mistakes.length > 0 ? 'Last mistakes: ' + judge.mistakes.map(({ note, played }) =>
                (played ? `${played} instead of ${note.name}` : `missed ${note.name}`) + (note.chord && ` on ${note.chord}`)).join(', ')
                : 'No mistakes so far'}</span>
            {weakest.length > 0 && <span>To work on: {weakest.map(({ name, right, total }) => `${name} (${right} of ${total} right)`).join(', ')}</span>}
        </>;
    }

    render()
    {
        const { transpose, hearsApp } = this.props;
        const { isReady, error, isSounding, isUnclear, last, cents } = this.state;
        if (error || !isReady)
        {
            return <section className="panel hearing" aria-label="Microphone">
                <p className={error ? 'wrong' : ''} role="status">{error || 'Allow the microphone when the browser asks\u2026'}</p>
            </section>;
        }
        const written = last && last.tone - transpose;
        const tuning = Math.abs(cents) <= inTune ? 'in tune' : `${Math.abs(cents)} cents ${cents > 0 ? 'high' : 'low'}`;
        return (
            <section className="panel hearing" aria-label="Microphone">
                <div className={isSounding ? 'heardNote' : 'heardNote past'}>
                    {written === null ? '\u2013' : <>{nameOf(written)}<small>{octaveOf(written)}</small></>}
                </div>
                <div className="heardDetails">
                    <div className="tuning" title="How far from the note it is"><i style={{ left: `${50 + cents}%`, opacity: isSounding ? 1 : 0.3 }}/></div>
                    <span>{isSounding ? tuning : isUnclear ? 'A sound, but no clear note' : 'Listening\u2026'}
                        {last && transpose % 12 !== 0 && `, sounds ${nameOf(last.tone)}`}</span>
                    <div className="level" title="How loud it is"><div ref={this.level}/></div>
                    {this.microphone.name && <small className="microphoneName" title={this.microphone.name}>{this.microphone.name}</small>}
                </div>
                <div className="heardNotes">
                    {this.renderRound()}
                    {this.renderResults()}
                    {hearsApp && <span>Use headphones, or it will hear the app too</span>}
                </div>
            </section>
        );
    }
}

export default HearingPanel;
