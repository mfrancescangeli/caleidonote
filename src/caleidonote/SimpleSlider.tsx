import * as React from 'react';
import Slider, { SliderProps } from '@material-ui/lab/Slider';

type Props = SliderProps & { name: string };

// A slider with its name on the left
const SimpleSlider: React.FunctionComponent<Props> = ({ name, ...props }) =>
    <div className="slider">
        <span id={`slider${name}`}>{name}</span>
        <Slider {...props} aria-labelledby={`slider${name}`}/>
    </div>;

export default SimpleSlider;
