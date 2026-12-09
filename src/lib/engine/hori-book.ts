import type { Song, SongNote } from './songs';

const R = -1;
const D = 62, F = 65, A = 69, B = 71, D2 = 74;

const n = (midi: number, beats: number): SongNote => ({ midi, beats });

function song(id: string, title: string, ts: [number, number], notes: SongNote[]): Song {
	return { id, title, source: 'hori-book', timeSignature: ts, bpm: 90, notes };
}

// Rhythm transcribed from HORI's sheet-music book. The sheet gives no tempo, so bpm is 90.
// Beats are quarter notes. Ties are merged into one note.
export const HORI_BOOK: readonly Song[] = [
	song('zeldas-lullaby', "Zelda's Lullaby", [3, 4], [
		n(B, 2), n(D2, 1), n(A, 3), n(B, 2), n(D2, 1), n(A, 3)
	]),
	song('song-of-time', 'Song of Time', [4, 4], [
		n(A, 1), n(D, 2), n(F, 1), n(A, 1), n(D, 2), n(F, 1)
	]),
	song('suns-song', "Sun's Song", [3, 4], [
		n(A, 0.5), n(F, 0.5), n(D2, 1), n(R, 1), n(A, 0.5), n(F, 0.5), n(D2, 1), n(R, 1)
	]),
	song('song-of-storms', 'Song of Storms', [3, 4], [
		n(D, 0.5), n(F, 0.5), n(D2, 2), n(D, 0.5), n(F, 0.5), n(D2, 2)
	]),
	song('eponas-song', "Epona's Song", [3, 4], [
		n(D2, 0.5), n(B, 0.5), n(A, 1.5), n(R, 0.5), n(D2, 0.5), n(B, 0.5), n(A, 1.5), n(R, 0.5)
	]),
	song('sarias-song', "Saria's Song", [2, 4], [
		n(F, 0.5), n(A, 0.5), n(B, 1), n(F, 0.5), n(A, 0.5), n(B, 1)
	]),
	song('minuet-of-forest', 'Minuet of Forest', [3, 4], [
		n(D, 0.5), n(D2, 0.5), n(B, 2), n(A, 0.5), n(B, 0.5), n(A, 2)
	]),
	// The sheet shows this as one bar of four sixteenths, three eighths, a tied eighth pair and an
	// eighth rest (4 beats in 3/4, no inner bar line). Transcribed as printed.
	song('bolero-of-fire', 'Bolero of Fire', [3, 4], [
		n(F, 0.25), n(D, 0.25), n(F, 0.25), n(D, 0.25),
		n(A, 0.5), n(F, 0.5), n(A, 0.5), n(F, 1), n(R, 0.5)
	]),
	song('serenade-of-water', 'Serenade of Water', [3, 4], [
		n(D, 1), n(F, 1), n(A, 1), n(A, 1), n(B, 2)
	]),
	song('requiem-of-spirit', 'Requiem of Spirit', [4, 4], [
		n(D, 1), n(F, 0.5), n(D, 0.5), n(A, 1), n(F, 1), n(D, 3), n(R, 1)
	]),
	song('nocturne-of-shadow', 'Nocturne of Shadow', [4, 4], [
		n(B, 1), n(A, 1), n(A, 0.5), n(D, 0.5), n(B, 0.5), n(A, 0.5), n(F, 3), n(R, 1)
	]),
	song('prelude-of-light', 'Prelude of Light', [4, 4], [
		n(D2, 0.5), n(A, 1.5), n(D2, 0.5), n(A, 0.5), n(B, 0.5), n(D2, 3.5), n(R, 1)
	])
];
