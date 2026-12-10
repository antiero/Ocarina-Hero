import { HORI_BOOK, validateSong, type Song } from '#lib/engine/songs.ts';
import { KEYS, load as loadStore } from '#lib/engine/store.ts';
import type { EntryGenerator, PageLoad } from './$types';

// Built-in songs get their own page; user songs fall back to 404.html.
export const entries: EntryGenerator = () => HORI_BOOK.map((s) => ({ id: s.id }));

function loadMySongs(): Song[] {
	const raw = loadStore<unknown[]>(KEYS.mySongs, [], Array.isArray);
	const out: Song[] = [];
	for (const item of raw) {
		const res = validateSong(item);
		if (typeof res !== 'string') out.push(res);
	}
	return out;
}

export const load: PageLoad = ({ params }) => {
	const song =
		HORI_BOOK.find((s) => s.id === params.id) ??
		loadMySongs().find((s) => s.id === params.id) ??
		null;
	return { song };
};
