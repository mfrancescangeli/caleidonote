import { GlyphName } from './PaintElements/glyphs';

// glyph is drawn at y, in staff spaces from the middle line.
// The music is written for a treble clef: in another one it moves by whole octaves, both as written and as heard,
// to stay on the staff. steps: how far that takes each note, and the key signature, on the staff.
// Two octaves lower in bass clef is only one line lower
export type Clef = { name: string, glyph: GlyphName, y: number, octaves: number, steps: number };

export const treble: Clef = { name: 'Treble clef', glyph: 'gClef', y: 1, octaves: 0, steps: 0 };
export const bass: Clef = { name: 'Bass clef', glyph: 'fClef', y: -1, octaves: -2, steps: -2 };
