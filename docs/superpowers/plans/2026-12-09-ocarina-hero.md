# Ocarina Hero Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a private SvelteKit site that:
- plays the HORI NSX-261 ocarina (WebHID) through its own Web Audio voices and Web MIDI;
- teaches the 12 songs in HORI's book with a fingering guide that waits for the player;
- runs a live set in stage mode, including song triggers.

**Architecture:**
- **Engine:** plain TypeScript modules in `src/lib/engine/`, each unit-tested with Vitest:
  - `fingering`, `hid`, `performer`, `midi`, `voice`, `songs`, `practice`, `follow`, `motif`, `record`.
  - One app-wide `session` wires them up: HID report → performer → MIDI + voice.
  - The session is driven by HID report events, never by `requestAnimationFrame`.
- **Svelte 5 routes:** they only render session state.
- **Data:** stored in `localStorage`.
- **Build:** `adapter-static`. Fonts are bundled, so the site runs offline.

**Tech Stack:**
- SvelteKit 2, Svelte 5 (runes), TypeScript, Vite.
- `@sveltejs/adapter-static`.
- Vitest with jsdom, and Playwright (Chromium) for smoke tests with a simulated ocarina.
- `@fontsource/cinzel` and `@fontsource/cormorant-garamond` (OFL).
- Node 24, npm 11.

**Spec:** `docs/superpowers/specs/2026-12-09-ocarina-hero-design.md`. Read it first.

**Reference:** `docs/reference/`:
- `prototype-webhid-midi.html`: a working prototype of the HID parsing, fingering table, performer and MIDI;
- `pad_map.json`;
- `hori-fingering-chart.pdf`, `hori-sheet-music.pdf`;
- the mockups: `visual-style.html` (option 1 "Temple bronze"), `practice-layout-v2.html` (layout A),
  `stage-mode.html`.

## Global Constraints

- **Target:** desktop Chrome on macOS only. HID filter `{ vendorId: 0x0f0d, productId: 0x0303 }`.
- **HID report:** ID 1. In `event.data`, pad bits are byte 30 (bits 0–7) and byte 31 low nibble (bits 8–11).
  PLAY is byte 32, mask `0x04`, active-low.
- **Pad bits:**
  `small_right 0, right_middle 1, right_ring 2, right_pinky 3, right_thumb 4, right_index 5, small_left 6,
  left_thumb 7, left_index 8, left_middle 9, left_ring 10, left_pinky 11`.
- **Written pitch:** Low C = MIDI 60. The range is 57–81. The global octave setting adds `12 × octave`,
  with a default of 0.
- **Defaults:**
  - settle 30 ms (range 0–80), legato on, velocity 100;
  - MIDI channel 1, trigger channel 16;
  - trigger note = 60 + book index (0-based), sent as a note-off 100 ms after its note-on.
- **No network at runtime:** no CDN fonts, no remote audio, no analytics.
- **Original art only:** no Nintendo or HORI logos, emblems, characters or artwork. Song titles from
  HORI's book are allowed.
- **Minimal text (owner's rule):**
  - no paragraphs, blurbs or instructions;
  - labels of one or two words, or icons;
  - one line of help, only where an action is needed (for example "Connect your ocarina").
  - Every UI task ends with a text audit.
- **Feel:** "magical, tasteful Nintendo Zelda": the Temple bronze palette, gold Cinzel headings,
  Cormorant Garamond body, the glossy blue ocarina as the hero, and light and sound for feedback.
- **Sound and MIDI keep working while the window is hidden.** Sound and MIDI never depend on rAF or timers.
  Visual-only animation may use rAF.
- **Note-off guarantee:** every path that stops a sound sends note-off on the channel the note started on:
  - PLAY release,
  - fingering change,
  - song or channel/transpose change,
  - output change,
  - disconnect,
  - `pagehide`,
  - panic.
- This repo is private and is never deployed publicly.

## Review Focus

1. **Unplugging the ocarina mid-note:** the note-off is sent and the voice releases. Replugging resumes
   with no reload. (Task 4, Task 8.)
2. **Switching song, channel or transpose while PLAY is held:** the old note gets a note-off on its
   *original* channel and pitch, and only the new note sounds. (Task 4, Task 13.)
3. **The Chrome window covered by Noodlr** (hidden page, rAF paused): notes and MIDI still flow.
   (Task 8, Task 15.)
4. **Corrupt or old `localStorage`, or a bad import file:** the app loads with defaults and keeps the
   built-in songs. The import is rejected with a one-line error. (Task 7.)
5. **A motif repeated within one song, or rapid next/previous presses:** a "once" trigger fires exactly
   once per arming, and a held pedal note doesn't skip several songs. (Task 12, Task 13.)

---

### Task 1: Scaffold, theme and shell

**Files:**
- Create the project in the repo root (keep `docs/`): `package.json`, `svelte.config.js` (adapter-static,
  `fallback: 'index.html'`), `vite.config.ts` (Vitest: jsdom, `src/**/*.test.ts`), `tsconfig.json`,
  `playwright.config.ts`.
- Create: `src/app.html`, `src/app.css` (theme tokens), `src/routes/+layout.svelte`,
  `src/routes/+layout.ts` (`export const ssr = false; export const prerender = false;`),
  `src/lib/ui/TempleBackdrop.svelte`, `src/routes/+page.svelte` (placeholder home).
- Test: `src/lib/ui/theme.test.ts`.

**Interfaces:**
- Produces:
  - CSS custom properties in `app.css`: `--bronze-0:#0d0904`, `--bronze-1:#24190a`, `--bronze-2:#4a3616`,
    `--gold:#e9c46a`, `--gold-bright:#f3d27a`, `--gold-deep:#c9962f`, `--parch:#f1dfb0`,
    `--muted:#b89a5a`, `--ocarina-blue:#1f4fd1`, `--ok:#38a169`, `--need:#f5b942`, `--lift:#e53e3e`,
    `--font-display:'Cinzel'`, `--font-body:'Cormorant Garamond'`.
  - The `<TempleBackdrop />` component: the radial bronze glow, plus the engraved gold rings and
    chevrons from `visual-style.html` option 1 as one fixed full-viewport SVG at ~0.12 opacity.

- [ ] **Step 1: Scaffold.** Run `npx sv create . --template minimal --types ts --no-add-ons`. Then run
  `npm i -D @sveltejs/adapter-static vitest jsdom @playwright/test` and
  `npm i @fontsource/cinzel @fontsource/cormorant-garamond`.
  Add these scripts: `"test": "vitest run"`, `"e2e": "playwright test"`.
- [ ] **Step 2: Write the failing test** `theme.test.ts`. It reads `src/app.css` as text and asserts:
  - it contains every token above;
  - it contains no `http://` or `https://` URL (the offline rule).
- [ ] **Step 3:** Run `npm test`. Expected: FAIL, because the tokens are missing.
- [ ] **Step 4: Implement:**
  - `app.css`: the tokens, imports of `@fontsource/cinzel/600.css`, `/800.css` and
    `@fontsource/cormorant-garamond/500.css`, `/700.css`, and a `body` set in the body font on
    `--bronze-0`;
  - `TempleBackdrop.svelte`;
  - the layout, which renders the backdrop and `{@render children()}`.
- [ ] **Step 5:** Run `npm test && npm run build`. Expected: PASS, and `build/index.html` exists.
- [ ] **Step 6:** Run `npm run dev` and open it in Chrome. Check: bronze glow, faint engraved rings, no text
  other than a placeholder heading. Check in DevTools → Network → Offline that the fonts still load.
- [ ] **Step 7: Commit:** `git add -A && git commit -m "Scaffold SvelteKit app with Temple bronze theme"`

### Task 2: Fingering table

**Files:**
- Create: `src/lib/engine/fingering.ts`.
- Test: `src/lib/engine/fingering.test.ts`.

**Interfaces:**
- Produces:
  ```ts
  export type PadId = 'left_index'|'left_middle'|'left_ring'|'left_pinky'|'small_left'|'small_right'
    |'right_index'|'right_middle'|'right_ring'|'right_pinky'|'left_thumb'|'right_thumb';
  export const PADS: readonly PadId[];                 // in the order above
  export const PAD_BITS: Record<PadId, number>;        // Global Constraints map
  export type Fingering = { name: string; midi: number; pads: ReadonlySet<PadId>; tag: '' | 'alt' | 'new' | 'soprano' };
  export const FINGERINGS: readonly Fingering[];       // 28 entries, chart order
  export function padsFromMask(mask: number): Set<PadId>;
  export function lookup(mask: number): Fingering | null;
  export function primaryFingering(midi: number): Fingering | null;  // first entry for that pitch
  export function noteName(midi: number): string;      // 'C4', 'A#3'
  export const PAD_LABEL: Record<PadId, string>;       // 'left index' … 'small right', 'left thumb', 'right thumb'
  ```

- [ ] **Step 1: Write the failing tests:**
  - `FINGERINGS.length === 28`, and all masks are unique.
  - Port the table from `prototype-webhid-midi.html` lines 307–336 exactly. Spot-check:
    - LowA 57 = all 12 pads;
    - LowC 60 = all except small_left and small_right;
    - HighB 71 = `left_index, left_pinky, left_thumb, right_thumb`;
    - HighD 74 = `left_pinky, right_thumb`;
    - HighF 77 = no pads;
    - High2A 81 = `right_middle, right_ring`.
  - `lookup(maskOf(['left_pinky','right_thumb']))?.name === 'HighD'`.
  - `lookup(maskOf(['right_middle']))` is `null`.
  - `primaryFingering(75)?.tag === 'new'`, because firmware 0.77's D♯ comes first.
  - `noteName(60) === 'C4'`, `noteName(58) === 'A#3'`.
- [ ] **Step 2:** Run `npx vitest run src/lib/engine/fingering.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `fingering.ts`. Build a `Map<number, Fingering>` keyed by mask.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5: Commit:** `git commit -am "Add HORI fingering table"` (add the new files first).

### Task 3: HID source

**Files:**
- Create: `src/lib/engine/hid.ts`.
- Test: `src/lib/engine/hid.test.ts`.

**Interfaces:**
- Consumes: nothing.
- Produces:
  ```ts
  export type OcarinaFrame = { mask: number; play: boolean; t: number };
  export function parseReport(reportId: number, data: DataView, t: number): OcarinaFrame | null;
  export type HidStatus = 'unsupported' | 'disconnected' | 'connected';
  export interface OcarinaSource {
    status: HidStatus;
    onFrame(cb: (f: OcarinaFrame) => void): () => void;
    onStatus(cb: (s: HidStatus) => void): () => void;
    connect(): Promise<void>;          // shows the Chrome device picker
    reconnect(): Promise<boolean>;     // navigator.hid.getDevices(); no picker
  }
  export function createHidSource(hid?: HID): OcarinaSource;
  ```
  - `t` is `event.timeStamp || performance.now()`.
  - On disconnect, the source emits one final frame `{ mask: 0, play: false }` and then status
    `'disconnected'`.

- [ ] **Step 1: Write the failing tests:**
  - `parseReport(1, dv, 5)` with byte30 = `0b1010_0000`, byte31 = `0x0f` and byte32 = `0x00` gives
    `{ mask: 0x0fa0, play: true, t: 5 }`.
  - byte32 = `0x04` gives `play: false`.
  - Report ID 2 gives `null`, and data shorter than 33 bytes gives `null`.
  - With a fake `HID` object (an EventTarget plus a stub `requestDevice`/`getDevices` returning a fake
    device that dispatches `inputreport`), `onFrame` receives the frames, and dispatching `disconnect`
    gives a final `{ mask: 0, play: false }` frame and then status `'disconnected'`.
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3:** Implement. The status is `'unsupported'` when `navigator.hid` is absent.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5: Commit** `"Add WebHID ocarina source"`.

### Task 4: Performer (the note state machine)

**Files:**
- Create: `src/lib/engine/performer.ts`.
- Test: `src/lib/engine/performer.test.ts`.

**Interfaces:**
- Consumes: `lookup`, `Fingering` (Task 2) and `OcarinaFrame` (Task 3).
- Produces:
  ```ts
  export type NoteEvent =
    | { type: 'on'; midi: number; channel: number; velocity: number; fingering: Fingering; t: number }
    | { type: 'off'; midi: number; channel: number; t: number };
  export type PerformerOptions = { settleMs: number; legato: boolean; velocity: number; channel: number; transpose: number };
  export class Performer {
    constructor(opts: PerformerOptions, emit: (e: NoteEvent) => void);
    frame(f: OcarinaFrame): void;
    setOptions(p: Partial<PerformerOptions>): void;   // channel/transpose change while sounding → stop() first
    stop(t?: number): void;                           // note-off for the sounding note, if any
    readonly sounding: { midi: number; channel: number; fingering: Fingering } | null;
    readonly held: Fingering | null;                  // lookup of the latest mask, regardless of PLAY
    readonly mask: number;
  }
  ```
  - The sounding pitch = `fingering.midi + transpose`, clamped to 0–127.
  - `transpose` already includes the global octave times 12.

- [ ] **Step 1: Write the failing tests.** Port the prototype's simulated sequence, with frames every
  10 ms:
  - C held with PLAY for 100 ms, then D for 100 ms, a 10 ms E, F for 100 ms, then F plus `small_right`
    (unknown) for 100 ms, then release.
  - Expected events: `on C4, on D4, off C4, on F4, off D4, off F4`. The E never sounds, and the
    unknown fingering holds F.
  - With `legato: false`, the D change emits `off C4` before `on D4`.
  - Changing `setOptions({ channel: 2 })` while F4 sounds on channel 1 emits `off F4 ch1` immediately.
    The next frame with PLAY held emits `on F4 ch2`.
  - A frame `{ mask: 0, play: false }` (disconnect) while sounding emits exactly one `off`.
  - `stop()` twice emits one `off`.
  - Every one of the 28 chart fingerings, held 60 ms with PLAY, emits `on` with its `midi`.
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3:** Implement. Use the prototype's `engine()` logic, with the settle timing taken from
  `frame.t`.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5: Commit** `"Add performer state machine"`.

### Task 5: MIDI output

**Files:**
- Create: `src/lib/engine/midi.ts`.
- Test: `src/lib/engine/midi.test.ts`.

**Interfaces:**
- Consumes: `NoteEvent` (Task 4).
- Produces:
  ```ts
  export interface MidiOut {
    status: 'unsupported' | 'off' | 'ready';
    outputs(): { id: string; name: string }[];
    select(id: string | null): void;                 // remembers id in localStorage 'oh.midi.out'; panics the old one first
    enable(): Promise<void>;                         // navigator.requestMIDIAccess(); selects the remembered id, else the first output whose name contains 'IAC', else none
    send(e: NoteEvent): void;
    program(channel: number, program: number): void;
    trigger(channel: number, note: number): void;    // note-on vel 127 now; note-off via Web MIDI timestamp send(bytes, performance.now() + 100), no setTimeout (hidden tabs throttle timers)
    panic(): void;                                   // CC123 on all 16 channels
    onChange(cb: () => void): () => void;            // ports added/removed
  }
  export function createMidiOut(nav?: Navigator): MidiOut;
  ```
  - Channels are 1–16 in the API and 0–15 on the wire.

- [ ] **Step 1: Write the failing tests.** Use a fake MIDI access with one recording output:
  - `send(on C4 ch1 vel 100)` gives `[0x90,60,100]`.
  - `send(off C4 ch2)` gives `[0x81,60,0]`.
  - `program(3, 5)` gives `[0xC2,5]`.
  - `trigger(16, 61)` gives `[0x9F,61,127]`, then `[0x8F,61,0]` sent with a timestamp argument equal to
    `performance.now() + 100` (stub `performance.now`).
  - `panic()` sends 16 messages `[0xB0|c,123,0]`.
  - `select('b')` while `'a'` is selected sends the panic to `'a'` first.
  - A port removed while selected gives `status 'off'` and no throw on `send`.
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5: Commit** `"Add Web MIDI output"`.

### Task 6: Ocarina voices

**Files:**
- Create: `src/lib/engine/voice.ts`, `src/lib/engine/reverb.ts`.
- Test: `src/lib/engine/voice.test.ts`.

**Interfaces:**
- Consumes: `NoteEvent`.
- Produces:
  ```ts
  export type VoiceId = 'sample' | 'warm' | 'glassy' | 'bass';  // 'sample' = OP-1 ocarina sample, the default
  export const VOICES: Record<VoiceId, VoicePreset>;  // VoicePreset shape is the builder's
  export function midiToHz(midi: number): number;
  export interface OcarinaVoice {
    resume(): Promise<void>;                          // call from a user gesture
    play(e: NoteEvent): void;                         // mono, legato glide on 'on' while sounding
    stop(): void;
    setVoice(id: VoiceId): void;
    setEnabled(on: boolean): void;
    setVolume(v: number): void;                       // 0..1
    chime(kind: 'learned' | 'motif'): void;           // short sparkle used for "magic" moments
    playAt(midi: number, whenSec: number, durSec: number, gain?: number): void; // scheduled on AudioContext time (now + whenSec); used by Listen and songbook hover
  }
  export function createVoice(ctx?: AudioContext): OcarinaVoice;
  ```
- **Sound targets** (spec "Sound"):
  - Warm: a breathy sine/triangle blend with filtered noise breath, and a gentle vibrato
    (~5 Hz, ±12 cents) that fades in ~250 ms after onset.
  - Glassy: purer, with a bell-like attack.
  - Bass: one octave down, softer.
  - Reverb: a generated stone-hall impulse response (`reverb.ts`, ~2.5 s decay), with a wet mix of ~0.25.
  - Rhythm comes only from `NoteEvent` times. Use no timers for sound.
  - `chime`: a short rising arpeggio of three or four soft bell notes with reverb, the "secret found"
    feeling, but original.

- [ ] **Step 1: Write the failing tests:**
  - `midiToHz(69) === 440`, and `midiToHz(60)` ≈ 261.63.
  - `Object.keys(VOICES)` equals `['sample','warm','glassy','bass']`.
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5: Listen check.** Add a temporary dev page, `src/routes/dev/voice/+page.svelte`, with
  buttons that play C4–A5 scales in each voice and both chimes. Check by ear: no clicks at note start
  or end, the vibrato comes in late, and glides are smooth. Delete the dev page.
- [ ] **Step 6: Commit** `"Add synthesized ocarina voices and reverb"`.

### Task 7: Songs and storage

**Files:**
- Create: `src/lib/engine/songs.ts`, `src/lib/engine/hori-book.ts`, `src/lib/engine/store.ts`.
- Test: `src/lib/engine/songs.test.ts`.

**Interfaces:**
- Produces:
  ```ts
  export type SongNote = { midi: number; beats: number };          // midi -1 = rest
  export type StageSettings = { channel: number; transpose: number; voice: boolean; program: number | null;
                                triggerNote: number; triggerMode: 'once' | 'every' };
  export type Song = { id: string; title: string; source: 'hori-book' | 'mine';
                       timeSignature: [number, number]; bpm: number; notes: SongNote[];
                       phrases?: number[]; stage?: Partial<StageSettings> };
  export const HORI_BOOK: readonly Song[];                         // 12, book order
  export function pitches(song: Song): number[];                   // notes without rests
  export function stageSettings(song: Song, bookIndex: number | null): StageSettings; // fills defaults
  export function validateSong(x: unknown): Song | string;         // string = one-line error
  // store.ts: versioned localStorage with safe fallback
  export function load<T>(key: string, fallback: T, guard: (x: unknown) => x is T): T;
  export function save<T>(key: string, value: T): void;
  export const KEYS: { mySongs: 'oh.songs.v1'; progress: 'oh.progress.v1'; settings: 'oh.settings.v1'; setlist: 'oh.setlist.v1'; stage: 'oh.stage.v1' };
  // KEYS.stage: Record<songId, Partial<StageSettings>>, overrides for any song (book songs are constants)
  export function exportAll(): string;                              // JSON of mySongs+progress+settings+setlist
  export function importAll(json: string): true | string;
  ```
  - The `stageSettings` defaults: `channel 1, transpose 0, voice true, program null,
    triggerNote 60 + bookIndex (or 72 for My songs), triggerMode 'once'`.

- [ ] **Step 1: Write the failing tests:**
  - `HORI_BOOK.map(s => s.title)` equals, in order: Zelda's Lullaby, Song of Time, Sun's Song, Song of
    Storms, Epona's Song, Saria's Song, Minuet of Forest, Bolero of Fire, Serenade of Water, Requiem of
    Spirit, Nocturne of Shadow, Prelude of Light.
  - `pitches` for each song (D=62, F=65, A=69, B=71, D′=74):
    - Lullaby `71,74,69,71,74,69`
    - Time `69,62,65,69,62,65`
    - Sun `69,65,74,69,65,74`
    - Storms `62,65,74,62,65,74`
    - Epona `74,71,69,74,71,69`
    - Saria `65,69,71,65,69,71`
    - Minuet `62,74,71,69,71,69`
    - Bolero `65,62,65,62,69,65,69,65`
    - Serenade `62,65,69,69,71`
    - Requiem `62,65,62,69,65,62`
    - Nocturne `71,69,69,62,71,69,65`
    - Prelude `74,69,74,69,71,74`
  - Built-in song ids, in order: `zeldas-lullaby, song-of-time, suns-song, song-of-storms, eponas-song,
    sarias-song, minuet-of-forest, bolero-of-fire, serenade-of-water, requiem-of-spirit,
    nocturne-of-shadow, prelude-of-light`.
  - Every built-in song uses only `{62,65,69,71,74}`, and each `primaryFingering` exists.
  - The time signatures match the PDF: Lullaby 3/4, Time 4/4, Sun 3/4, Storms 3/4, Epona 3/4,
    Saria 2/4, Minuet 3/4, Bolero 3/4, Serenade 3/4, Requiem 4/4, Nocturne 4/4, Prelude 4/4.
  - `validateSong({})` returns a string.
  - A note outside 57–81 returns a string that names the note.
  - `load` with corrupt JSON in `localStorage` returns the fallback and doesn't throw.
  - `importAll('{"nope":1}')` returns a string, and the existing data is unchanged.
  - `importAll(exportAll())` returns `true` (round trip).
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3:** Implement. Transcribe each song's **rhythm** (`beats`, rests, ties merged into one
  note) and `bpm` from `docs/reference/hori-sheet-music.pdf`. Default `bpm` is 90 where the sheet gives
  no tempo. Built-in songs have no `phrases`, because each is one phrase.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5: Commit** `"Add HORI book songs and local storage"`.

### Task 8: Session wiring, ocarina diagram and home

**Files:**
- Create: `src/lib/session.svelte.ts`, `src/lib/ui/Ocarina.svelte`, `src/lib/ui/StatusBar.svelte`,
  `src/lib/engine/settings.ts`.
- Modify: `src/routes/+layout.svelte`, `src/routes/+page.svelte`.
- Test: `src/lib/engine/settings.test.ts`, `tests/e2e/sim-ocarina.ts`, `tests/e2e/play.spec.ts`.

**Interfaces:**
- Consumes: Tasks 2–7.
- Produces:
  ```ts
  // settings.ts
  export type Settings = { channel: number; octave: -1|0|1|2; settleMs: number; legato: boolean;
                           velocity: number; voice: VoiceId; voiceOn: boolean; volume: number; triggerChannel: number;
                           triggerScope: 'current' | 'any';
                           pedal: { kind: 'note' | 'cc'; number: number; channel: number } | null };
  export const DEFAULT_SETTINGS: Settings;   // channel 1, octave 0, settle 30, legato true, velocity 100, voice 'sample',
                                             // voiceOn true, volume 0.8, triggerChannel 16, triggerScope 'current', pedal null
                                             // (the MIDI output choice lives in midi.ts under 'oh.midi.out', not here)
  // session.svelte.ts (singleton, created once in +layout)
  export const session: {
    hid: HidStatus; midi: MidiOut['status'];
    mask: number; play: boolean; held: Fingering | null; sounding: { midi: number; fingering: Fingering } | null;
    settings: Settings;
    update(p: Partial<Settings>): void;          // persists; applies to performer/voice/midi
    setSongContext(c: { channel: number; transpose: number; voice: boolean } | null): void; // stage per-song overrides
    onNote(cb: (e: NoteEvent) => void): () => void;   // for practice/stage/record listeners
    connect(): Promise<void>; enableMidi(): Promise<void>; panic(): void;
  };
  ```
  - `Ocarina.svelte` props:
    `{ size?: number; states?: Partial<Record<PadId, 'cover'|'ok'|'need'|'lift'|'touch'>> }`.
    It's an original glossy blue-and-silver SVG: the shape and gradients from `visual-style.html`,
    with pads at the positions used there. States animate as soft glows (CSS transitions only):
    - `cover` = gold;
    - `ok` = green glow;
    - `need` = amber pulsing ring;
    - `lift` = red ring;
    - `touch` = blue-white, used in free play to show live touches.
  - The `pagehide` listener calls `session.panic()` and `voice.stop()`.
  - Listeners that compare against songs (practice, stage, record) use **written pitch**:
    `e.fingering.midi` on `'on'` events, never `e.midi`, which includes transpose and octave.

- [ ] **Step 1: Write the failing test.** `settings.test.ts`: `DEFAULT_SETTINGS` has the values above,
  and a stored settings object missing new keys merges with the defaults.
- [ ] **Step 2:** Run the test. Expected: FAIL. Then implement `settings.ts`. Expected: PASS.
- [ ] **Step 3: Write the e2e helper and spec.**
  - `sim-ocarina.ts` injects via `page.addInitScript` a fake `navigator.hid`, whose `getDevices()`
    returns one device with VID/PID, and a fake `navigator.requestMIDIAccess` with a recording output
    `'IAC Bus 1'`.
  - It exposes `window.__sim.frame(pads: string[], play: boolean)`, which dispatches an `inputreport`
    with the bytes from Global Constraints and a `timeStamp` that grows by 10 ms per call.
  - It also exposes `window.__sim.sent`, the recorded MIDI bytes.
  - `play.spec.ts`:
    1. On load, the page auto-reconnects and shows the connected status.
    2. After clicking the MIDI toggle, holding HighD with PLAY for 6 frames records `[0x90,74,100]`.
    3. With `document.visibilityState` overridden to `'hidden'`, rAF stubbed to never fire and a
       `visibilitychange` dispatched, holding LowD with PLAY records `[0x90,62,100]`.
    4. Unplugging (dispatching `disconnect`) records `[0x80,62,0]`.
- [ ] **Step 4:** Run `npx playwright install chromium && npm run e2e`. Expected: FAIL.
- [ ] **Step 5: Implement:**
  - `session.svelte.ts`, using `$state`. HID frames call `performer.frame` directly, and NoteEvents go
    to `midi.send` and `voice.play`. Run `hid.reconnect()` on start.
  - `Ocarina.svelte` and `StatusBar.svelte`: two small glowing dots, ocarina and MIDI, each with a
    tooltip only. Clicking a dot connects or enables.
  - The home page:
    - **Not connected:** a large `Ocarina` and one line, "Connect your ocarina", as the button
      (WebHID needs a click).
    - **Connected:** three large engraved choices: *Songbook*, *Play*, *Stage*.
- [ ] **Step 6:** Run `npm run e2e && npm test`. Expected: PASS.
- [ ] **Step 7: Check with the real ocarina:**
  - Touching pads lights them on the home ocarina.
  - PLAY sounds the warm voice.
  - With IAC enabled, a MIDI monitor (or Noodlr's MidiMonitor node) shows the notes.
- [ ] **Step 8: Text audit.** Count the visible words on the home page in both states: no more than 8
  besides song titles.
- [ ] **Step 9: Commit** `"Wire session, ocarina diagram and home"`.

### Task 9: Practice (layout A, waits for you)

**Files:**
- Create: `src/lib/engine/practice.ts`, `src/routes/practice/[id]/+page.svelte`,
  `src/routes/practice/[id]/+page.ts`, `src/lib/ui/NoteLane.svelte`, `src/lib/ui/Sparkle.svelte`.
- Test: `src/lib/engine/practice.test.ts`.

**Interfaces:**
- Consumes: `Song`, `pitches` (Task 7), `primaryFingering`, `PadId`, `padsFromMask` (Task 2),
  `session.onNote`, `session.mask` and `voice.chime` (Tasks 6 and 8).
- Produces:
  ```ts
  export function padStates(target: Fingering, mask: number): Record<PadId, 'cover'|'ok'|'need'|'lift'|null>;
  export class PracticeRun {
    constructor(song: Song, from?: number, to?: number);   // phrase range over pitches()
    readonly index: number; readonly done: boolean; readonly clean: boolean;  // clean = no wrong notes so far
    target(): Fingering | null;
    played(midi: number): 'advance' | 'wrong' | 'ignored';  // compares written pitch (ignores transpose/octave)
  }
  export function markLearned(songId: string): void;      // KEYS.progress
  export function learned(): Set<string>;
  ```
  - `padStates` before any pad is touched: pads in the target are `'cover'`, others are `null`.
  - Once any pad is touched: target pads touched are `'ok'`, target pads untouched are `'need'`, and
    touched pads not in the target are `'lift'`.

- [ ] **Step 1: Write the failing tests:**
  - For target HighB and a mask with `left_index, left_pinky, left_thumb, right_middle` touched:
    `ok` for those three, `need` for `right_thumb`, `lift` for `right_middle`.
  - For the Song of Storms run: `played(62)` gives `advance`, `played(64)` gives `wrong` (index
    unchanged, `clean` false), then `played(65)`, `played(74)` … through the end give `done`.
  - A run completed with no `wrong` has `clean === true`.
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3: Implement** the module and the page.
  - **Top:** the song title in Cinzel gold, and a small `n / m` phrase dot row when the song has
    phrases.
  - **`NoteLane`:** round gold-rimmed note tokens. Done tokens dim, and the current one is larger and
    glowing, as in the mockup.
  - **Centre:** a large `Ocarina` with `padStates`, and the big note name beside it. A hint line names
    the single pad that's off, for example "left ring", and only appears when exactly one pad is off.
  - **Bottom:** icon buttons only: ♪ (Listen: plays the song in time through `voice.playAt`, at the
    song's `bpm`), ↺ (restart) and ← (songbook).
  - **Finishing:**
    - A clean finish calls `voice.chime('learned')`, shows a `Sparkle` burst on the ocarina, and calls
      `markLearned`.
    - A finish with mistakes shows a soft "Again" (↺).
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5:** In e2e, add `practice.spec.ts`. Open `/practice/song-of-storms` and play the 6
  pitches with sim frames. Expect a `[data-learned]` attribute to appear.
- [ ] **Step 6: Check by eye** against `practice-layout-v2.html` option A, in Temple bronze. Text audit:
  at most the title, the note name, one hint line, and button tooltips.
- [ ] **Step 7: Commit** `"Add practice screen"`.

### Task 10: Songbook

**Files:**
- Create: `src/routes/songbook/+page.svelte`, `src/lib/ui/SongCard.svelte`.
- Test: `tests/e2e/songbook.spec.ts`.

**Interfaces:**
- Consumes: `HORI_BOOK`, the My songs list from `load(KEYS.mySongs, …)`, and `learned()`.

- [ ] **Step 1: Write the failing e2e test.** The songbook shows 12 book cards in book order. After
  `markLearned('zeldas-lullaby')` is set in storage, that card has `[data-learned]`. Clicking a card
  goes to `/practice/<id>`.
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - A grid of engraved stone/gold cards. Each card shows the title, a tiny row of the song's
    fingering diagrams (five-note motif glyphs), and a gold glow when learned. A hover plays the motif
    softly.
  - The book songs come first. Then a divider glyph and the My songs cards, with a `+` card that opens
    `/songs/new`.
  - No descriptions.
- [ ] **Step 4:** Run the test. Expected: PASS. Text audit: titles only, plus the `+`.
- [ ] **Step 5: Commit** `"Add songbook"`.

### Task 11: Free play and settings

**Files:**
- Create: `src/routes/play/+page.svelte`, `src/routes/settings/+page.svelte`, `src/lib/ui/Dial.svelte`
  (an engraved knob or toggle).
- Test: `tests/e2e/settings.spec.ts`.

**Interfaces:**
- Consumes: `session` (Task 8), `exportAll`/`importAll` (Task 7), `VOICES` (Task 6).

- [ ] **Step 1: Write the failing e2e test:**
  - On `/settings`, choosing output `'IAC Bus 1'`, channel 3 and octave +1, then playing LowC, records
    `[0x92,72,100]`.
  - Reloading keeps those settings.
  - Importing a bad file shows a single error line, and the songbook still has 12 songs.
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **`/play`:** a very large `Ocarina` showing live `touch` states, the sounding note in huge Cinzel
    gold with a soft bloom on each new note, four voice glyphs, a MIDI dot and a volume dial.
    Nothing else.
  - **`/settings`:**
    - grouped engraved panels with one-word headings: *MIDI* (output, channel, trigger channel, pedal
      learn), *Sound* (voice, volume, built-in voice on/off), *Feel* (octave, settle, legato, velocity),
      *Pads* (a live `Ocarina` where touched pads glow: the "check my pads" test), and *Data* (export,
      import, panic);
    - controls use labels, not sentences;
    - the IAC tip appears only when there are no MIDI outputs: "Enable IAC Driver in Audio MIDI Setup".
- [ ] **Step 4:** Run the test. Expected: PASS. Text audit.
- [ ] **Step 5: Commit** `"Add free play and settings"`.

### Task 12: Motif triggers and the stage follower

**Files:**
- Create: `src/lib/engine/motif.ts`, `src/lib/engine/follow.ts`.
- Test: `src/lib/engine/motif.test.ts`, `src/lib/engine/follow.test.ts`.

**Interfaces:**
- Consumes: `Song`, `pitches`, `stageSettings` (Task 7).
- Produces:
  ```ts
  // motif.ts. Input is written pitch (before transpose).
  export class MotifWatcher {
    constructor(songs: { id: string; pitches: number[]; mode: 'once' | 'every' }[]);
    arm(songId?: string): void;                  // re-arms 'once' songs (all, or one)
    played(midi: number, t: number): string[];   // ids that fired on this note
  }
  // follow.ts. Never stalls.
  export class StageFollower {
    constructor(pitches: number[], lookahead?: number);  // default 4
    readonly index: number;                      // next expected note
    played(midi: number): void;                  // match at index..index+lookahead-1 → index = match+1; else ignore
    nudge(delta: 1 | -1): void;
    reset(): void;
  }
  ```
  - A song fires when the last N played pitches equal its pitches (N = the song's length).
  - `'once'` disarms after firing until `arm`. `'every'` fires on each completion.
  - De-bounce: the same song can't fire twice within 400 ms, or on overlapping matches that share notes.

- [ ] **Step 1: Write the failing tests:**
  - **`MotifWatcher`, Storms in `'once'` mode:**
    - `62,65,74,62,65,74` fires on the 6th note only.
    - Playing it again fires nothing.
    - After `arm('song-of-storms')`, it fires again.
  - **`MotifWatcher`, Storms in `'every'` mode:** the same input played twice, 1 s apart, fires twice.
  - **Overlapping motifs:** with Time (`69,62,65,69,62,65`) and Storms both watched, `69,62,65,69,62,65`
    fires only Time.
  - **Wrong notes:** `62,65,64,74` fires nothing.
  - **`StageFollower`, Nocturne:**
    - `played(71)` gives index 1.
    - `played(62)` jumps to 4: matched at position 3, within 4 ahead.
    - `played(77)` is ignored.
    - `nudge(-1)` gives 3.
    - Index never exceeds the length.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Commit** `"Add motif triggers and stage follower"`.

### Task 13: Stage mode

**Files:**
- Create: `src/routes/stage/+page.svelte`, `src/lib/ui/Setlist.svelte`, `src/lib/ui/Flourish.svelte`,
  `src/lib/ui/SongStageSettings.svelte`.
- Test: `tests/e2e/stage.spec.ts`.

**Interfaces:**
- Consumes: `session.setSongContext`, `session.onNote`, `midi.program`, `midi.trigger`, `MotifWatcher`,
  `StageFollower`, `stageSettings` merged with the `KEYS.stage` overrides (edited by
  `SongStageSettings`), and `KEYS.setlist` (an ordered array of song ids; the default is all 12 book
  songs).
- **Behaviour:**
  - Entering stage mode requests full screen, and Escape exits.
  - **The current song:**
    - calls `setSongContext({ channel, transpose, voice })`;
    - sends `program` if it's set;
    - re-arms that song in `MotifWatcher`;
    - resets the follower.
  - **Next or previous song:** Arrow → or ←, or the learned pedal. A pedal note-on advances once; its
    note-off and repeats inside 300 ms are ignored. A song switch first stops the sounding note via
    `setSongContext`.
  - **Triggers:**
    - `'current'` mode (the default) watches only the current song.
    - `'any'` mode (`settings.triggerScope`, toggled on the stage status line) watches all 12.
    - On fire: `midi.trigger(triggerChannel, triggerNote)`, `voice.chime('motif')`, and a `Flourish`,
      a gold ring burst with the song title engraved for 1.5 s, animated with CSS only.
  - **Layout:** as in `stage-mode.html`:
    - the setlist on the left (drag to reorder; a gear opens `SongStageSettings`);
    - the centre has the title, a huge note, the next-fingering mini-`Ocarina` as the cue, and the
      motif tokens ticking off via `StageFollower`;
    - a slim status line at the top.
  - **Narrow windows:** below 700 px wide the setlist hides, and only the title, note, cue and tokens
    show.

- [ ] **Step 1: Write the failing e2e test** with the simulated ocarina:
  1. With the setlist `[song-of-storms, sarias-song]` and Storms overrides `{ channel: 2, program: 5 }` in
     `KEYS.stage`,
     entering `/stage` records `[0xC1,5]`.
  2. Playing D F D′ D F D′ records note-ons on channel 2, then the trigger `[0x9F,63,127]`. Storms is
     book index 3, so the note is 60 + 3.
  3. Playing it again records no second trigger.
  4. Holding PLAY on F and pressing → records `[0x81,65,0]` before any channel-1 note.
  5. A pedal note-on/off pair (pedal learned as note 64, ch 10) sent twice within 300 ms advances once.
  6. With the viewport at 600 px wide, `[data-setlist]` is hidden.
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5: Check by eye and with the real rig:**
  - Full-screen, at reading distance: the note is readable from ~2 m.
  - Noodlr is open and covering the window: playing still sounds and sends MIDI.
  - A Noodlr node on channel 16 reacts to a trigger.
- [ ] **Step 6:** Text audit: titles, note names and the status line only.
- [ ] **Step 7: Commit** `"Add stage mode with setlist and triggers"`.

### Task 14: My songs (record and edit)

**Files:**
- Create: `src/lib/engine/record.ts`, `src/routes/songs/new/+page.svelte`,
  `src/routes/songs/[id]/edit/+page.svelte`, `src/routes/songs/[id]/edit/+page.ts`.
- Test: `src/lib/engine/record.test.ts`, `tests/e2e/mysongs.spec.ts`.

**Interfaces:**
- Consumes: `NoteEvent` via `session.onNote`, and `Song`/`validateSong`/`save` (Task 7).
- Produces:
  ```ts
  export function quantize(events: { midi: number; on: number; off: number }[], bpm: number, grid?: 0.25 | 0.5 | 1): SongNote[];
  // gaps ≥ half a grid become rests; durations round to grid, min one grid
  export function parseNoteText(text: string): SongNote[] | string;
  // 'C D E F G' → quarter notes; letters without a digit are octave 4 (C=60 … A=69, B=71, matching the book);
  // accepts 'C#', 'Bb', octave digits ('D5'), ':2' beat suffix ('A:2'), '-' rest; error string names the bad token
  ```

- [ ] **Step 1: Write the failing tests:**
  - **`quantize`** at bpm 120, grid 0.5, with D at 0–480 ms, F at 500–990 ms and D′ at 1000–2000 ms:
    `[{62,1},{65,1},{74,2}]`. A 600 ms gap between notes inserts `{-1, 1}`.
  - **`parseNoteText`:**
    - `'D F D5'` gives midis `62,65,74`;
    - `'A:2 B'` gives `[{69,2},{71,1}]`;
    - `'H'` gives an error containing `H`.
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3: Implement** the module and the pages.
  - **Record:** a big gold ● button. Recording starts on the first PLAY. A gentle metronome pulse is
    optional (a dial sets the BPM). ■ stops.
  - **Edit:** the note tokens in a lane. Click a token to change its length (cycles ♪, ♩, 𝅗𝅥), or delete
    it. There's a title field and a text-entry toggle for `parseNoteText`.
  - Saving validates and returns to the songbook.
- [ ] **Step 4:** Run the e2e test: record D F D′ with the sim at 120 BPM, save as "Storm Riff", and it
  appears in the songbook and practises.
- [ ] **Step 5: Commit** `"Add My songs recorder and editor"`.

### Task 15: Magic polish, offline check and the full smoke test

**Files:**
- Modify: the UI components from Tasks 8–14 as needed, plus `src/app.css`.
- Create: `tests/e2e/smoke.spec.ts`, `README.md` (setup only: `npm i`, `npm run dev`, enable IAC, a
  Chrome-only note).

- [ ] **Step 1: Write the failing smoke test.** With the simulated ocarina:
  1. Home, then Songbook, then practise Zelda's Lullaby to learned.
  2. Then stage mode: play the Lullaby, and expect a trigger on ch 16 note 60.
  3. With the window hidden (the same overrides as Task 8), notes still record.
  4. Fail on any `console.error` and on any request to a non-localhost origin
     (`page.on('request')`).
- [ ] **Step 2:** Run `npm run e2e`. Expected: FAIL until the gaps are fixed. Fix them.
- [ ] **Step 3: Magic pass**, CSS and Web Audio only:
  - page transitions as a soft gold fade (View Transitions API);
  - note tokens shimmer as they complete;
  - the ocarina has a subtle idle breathing glow when connected;
  - a learned song's card gets a slow gold sheen;
  - everything respects `prefers-reduced-motion`.
- [ ] **Step 4: Full text audit.** List every visible string in the app. Remove sentences, and keep
  labels to two words at most. The only allowed full lines are "Connect your ocarina", the IAC tip and
  the import error.
- [ ] **Step 5:** Run `npm run build`, serve `build/` locally with Wi-Fi off, and play a full set with
  the real ocarina into Noodlr: no stuck notes, and triggers fire.
- [ ] **Step 6:** Run `npm test && npm run e2e`. Expected: all PASS.
- [ ] **Step 7: Commit** `"Polish, offline check and smoke test"`.
