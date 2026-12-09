import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(process.cwd(), 'src/app.css'), 'utf8');

const tokens: Record<string, string> = {
	'--bronze-0': '#0d0904',
	'--bronze-1': '#24190a',
	'--bronze-2': '#4a3616',
	'--gold': '#e9c46a',
	'--gold-bright': '#f3d27a',
	'--gold-deep': '#c9962f',
	'--parch': '#f1dfb0',
	'--muted': '#b89a5a',
	'--ocarina-blue': '#1f4fd1',
	'--ok': '#38a169',
	'--need': '#f5b942',
	'--lift': '#e53e3e',
	'--font-display': "'Cinzel'",
	'--font-body': "'Cormorant Garamond'"
};

describe('theme tokens', () => {
	for (const [name, value] of Object.entries(tokens)) {
		it(`defines ${name}`, () => {
			expect(css).toContain(`${name}: ${value}`);
		});
	}
	it('has no remote URL (offline rule)', () => {
		expect(css).not.toMatch(/https?:\/\//);
	});
});
