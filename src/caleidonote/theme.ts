import { createMuiTheme } from '@material-ui/core/styles';

// The score stays black on white, like paper, in the dark page. The other colours are at the top of App.css
export const paper = '#ffffff';
export const ink = '#000000';
// How notes were played. On paper, so darker than in the page
export const marks = { right: '#17803d', wrong: '#c81e1e', missed: '#c26a00' };

export const theme = createMuiTheme({
    palette: {
        type: 'dark',
        primary: { main: '#f0937a', contrastText: '#241511' },
        background: { default: '#151418', paper: '#26232b' },
        text: { primary: '#f1ece2', secondary: '#b3acba' },
    },
    typography: {
        useNextVariants: true,
        fontFamily: 'inherit',
        button: { textTransform: 'none', fontSize: 15 },
    },
});
