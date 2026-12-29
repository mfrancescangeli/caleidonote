import * as React from 'react';
import Slider, { SliderProps } from '@material-ui/lab/Slider';

type Props = SliderProps & { name: string, shown?: string };

// A slider with its name on the left and, if it is given, its value on the right
const SimpleSlider: React.FunctionComponent<Props> = ({ name, shown, ...props }) =>
    <div className="slider">
        <span id={`slider${name}`}>{name}</span>
        <Slider {...props} aria-labelledby={`slider${name}`} aria-valuetext={shown}/>
        {shown && <output>{shown}</output>}
    </div>;

export default SimpleSlider;
