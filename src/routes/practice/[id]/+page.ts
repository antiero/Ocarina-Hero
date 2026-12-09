import { HORI_BOOK, validateSong, type Song } from '#lib/engine/songs.ts';
import { KEYS, load as loadStore } from '#lib/engine/store.ts';
import type { PageLoad } from './$types';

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
