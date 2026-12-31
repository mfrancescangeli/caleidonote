import { mod } from './PaintElements/Utils';

export const flat = '\u266d';
export const sharp = '\u266f';

const withFlats = ['C', 'D\u266d', 'D', 'E\u266d', 'E', 'F', 'F\u266f', 'G', 'A\u266d', 'A', 'B\u266d', 'B'];
const withSharps = ['C', 'C\u266f', 'D', 'D\u266f', 'E', 'F', 'F\u266f', 'G', 'G\u266f', 'A', 'A\u266f', 'B'];

export const signOf = (alt: number): string => alt === 0 ? '' : alt < 0 ? flat : sharp;

// tone: in semitones above middle C. like: another name, to use the same sign
export const nameOf = (tone: number, like = ''): string => (like.includes(sharp) ? withSharps : withFlats)[mod(tone, 12)];

// degree: C is 0, and B is 6
export const nameOfDegree = (degree: number, alt: number): string => 'CDEFGAB'[mod(degree, 7)] + signOf(alt);
