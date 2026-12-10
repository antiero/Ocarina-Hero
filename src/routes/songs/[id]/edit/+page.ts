import { validateSong, type Song } from '#lib/engine/songs.ts';
import { KEYS, load as loadStore } from '#lib/engine/store.ts';
import type { PageLoad } from './$types';

// User songs live in localStorage, so these pages come from the 404.html fallback.
export const prerender = false;

export const load: PageLoad = ({ params }) => {
	const raw = loadStore<unknown[]>(KEYS.mySongs, [], Array.isArray);
	const mine: Song[] = [];
	for (const item of raw) {
		const res = validateSong(item);
		if (typeof res !== 'string') mine.push(res);
	}
	return { song: mine.find((s) => s.id === params.id) ?? null };
};
