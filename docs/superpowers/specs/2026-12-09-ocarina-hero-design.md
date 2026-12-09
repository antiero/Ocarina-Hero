# Ocarina Hero: design

Date: 2026-12-09
Status: approved by the owner on 2026-12-09

## Intent and why

The owner is preparing a **live set of Nintendo music** for an electronic music open mic night at
**We All Play Synth**. They will play a **HORI NSX-261 Electric Ocarina of Time** (USB-C) as the lead
instrument. Ocarina Hero is a **private proof of concept** that does three things for that set:

1. Turns the HORI ocarina into a **MIDI controller** (via WebHID, in Chrome) that drives the rest of the
   rig, most likely **Noodlr Board** (the owner's own app), with Ableton as an option.
2. Gives it **its own ocarina voices**, so it can also sound on its own or layered with the rig.
3. Has a **songbook** to learn and rehearse the songs, and a **stage mode** to perform them.

It is for the owner only. It will **not be published** unless the owner first gets permission from
Nintendo/HORI. That is why it may contain the Zelda songs from HORI's sheet-music book.

## Goals

- Playing the HORI ocarina produces correct notes over MIDI, with no stuck notes, fast enough to perform with.
- The owner can learn each song with a fingering guide that waits for them.
- On the night, one full-screen view runs the set: the setlist, the current note, cues, and song triggers.
- It looks and feels "adjacent" to HORI's product artwork: dark bronze and gold, ancient-temple mood,
  with the blue ocarina as the hero.

## Feel (owner's words, approval note)

"This needs to feel like a magical, tasteful Nintendo Zelda experience: no branding, but a nod to it.
It should not be full of text everywhere."

- **Magic over UI chrome:**
  - motion, light and sound carry the experience (glows, chimes, a flourish when a song is played);
  - labels and explanations don't.
- **Minimal text:**
  - no paragraphs of instructions, no feature blurbs, no marketing copy;
  - prefer icons, the ocarina diagram, note names and short single-word labels;
  - help appears only when needed, such as the first-run connect prompt, and as one short line.
- **A nod, never branding:**
  - Zelda-like touches: an engraved temple mood, a chime and sparkle when a song is learned or
    played, a "Hero" name, song titles from HORI's book;
  - no Nintendo or HORI logos, emblems, characters or art.

## Non-goals (for this proof of concept)

- Public hosting, accounts, cloud sync, share links.
- Browsers other than desktop Chrome/Edge on macOS (WebHID requirement). No on-screen ocarina or
  QWERTY-keyboard fallback.
- Graded public-domain lessons and original "spell" songs (dropped once the site became private).
- Building the ocarina into Noodlr Board (possible later; see Approaches).
- Breath/pressure expression: the HORI sends PLAY as on/off only.
- Velocity sensitivity: velocity is a fixed setting.

## Anti-goals (failure even if it "works")

- A stuck or dropped note during the set. Every path that can stop sound must send note-off
  (PLAY release, song change, output change, disconnect, page unload (`pagehide`), panic).
- Going silent because the window is hidden. On stage, Noodlr may cover the Chrome window, so the
  site **keeps playing when hidden or in the background**: HID reports and Web MIDI keep flowing,
  and the Web Audio voice keeps sounding. Nothing may depend on `requestAnimationFrame` or timers for
  sound or MIDI. This must be tested with the window fully covered. *(Agent's call.)*
- Anything that needs the network at the venue: fonts, sounds and song data are bundled locally.
- Practice that nags or scores: the guide waits, with no timer and no points.
- Reusing Nintendo or HORI artwork, logos or emblems in the UI: the look is original (own ocarina
  drawing, own patterns, open-licence fonts), even though the content is private.

## Constraints and known facts

### Hardware (measured in this project)

- HORI NSX-261, normal mode: USB VID `0x0f0d`, PID `0x0303`, firmware 0.77 (bcdDevice `0x0077`).
- HID input report ID 1, 63 data bytes, about 100 reports per second (PS4-style gamepad descriptor).
- Offsets in WebHID `event.data` (report ID already stripped):
  - pad bits: byte 30 (bits 0–7) and byte 31 low nibble (bits 8–11);
  - PLAY: byte 32, mask `0x04`, **active-low** (0 = pressed).
- Pad bit map (`docs/reference/pad_map.json`, confirmed on the owner's ocarina):
  `small_right 0, right_middle 1, right_ring 2, right_pinky 3, right_thumb 4, right_index 5,
  small_left 6, left_thumb 7, left_index 8, left_middle 9, left_ring 10, left_pinky 11`.
- A bit is 1 while that pad is covered.

### Fingering table

All 28 fingerings from HORI's chart (firmware 0.77), as written pitch with Low C = C4 = MIDI 60. The
table and lookup are in `docs/reference/prototype-webhid-midi.html` (`FINGERINGS`). That code was
verified against simulated reports: all 28 fingerings give the right note.

- The range is Low A (A3, 57) to High2A (A5, 81).
- There are three fingerings for D♯ and two for low D♯.
- An unknown fingering keeps the current note sounding.

### Proven behaviour to keep (from the prototype)

- PLAY down sends note-on for the current fingering.
- A fingering change while PLAY is held changes the note:
  - in legato mode the new note-on goes before the old note-off;
  - this is an option, on by default.
- PLAY up sends note-off.
- **Settle filter:** a new fingering must stay still for N ms (default 30, range 0–80) before the note
  changes. This filters the in-between shapes while fingers move. Tested: a 10 ms transient E
  between D and F produced no E.
- Processing is driven by each HID report and its `timeStamp`, not by `requestAnimationFrame`.
  rAF is throttled in background tabs, which broke an earlier version.
- Web MIDI on macOS cannot create a virtual port: output goes to the **IAC Driver** (enabled in
  Audio MIDI Setup). Noodlr Board (web and Mac app) listens to all MIDI inputs (`midiBus.ts`
  subscribes to every Web MIDI input), so IAC reaches it.

### Songs from HORI's book

`docs/reference/hori-sheet-music.pdf` (also at HORI's site) has 12 songs, each a short motif with time
signature, rhythm, note names and fingering diagrams:

- Zelda's Lullaby, Song of Time, Sun's Song, Song of Storms
- Epona's Song, Saria's Song, Minuet of Forest, Bolero of Fire
- Serenade of Water, Requiem of Spirit, Nocturne of Shadow, Prelude of Light

All 12 use only five fingerings: Low D, Low F, High A, High B, High D. The builder transcribes them
from the PDF into the song data format, including rhythm.

### Platform

- Desktop Chrome on macOS, run locally on the owner's Mac.
- No server-side code.

## Approaches considered

1. **Separate "Ocarina Hero" SvelteKit site that feeds Noodlr over MIDI. Chosen.**
   - How it works: its own small app with the songbook, practice, stage mode and voices. It sends MIDI
     over the IAC Driver to Noodlr Board (web or Mac app) or Ableton.
   - Pros:
     - Nothing in Noodlr changes.
     - The Nintendo songs stay out of a product other people use.
     - It works with every Noodlr build, including the WebKit-based Mac app that cannot use WebHID.
   - Cons: two windows on stage, and a one-time IAC setup.
2. **Build it into Noodlr Board as nodes** (Ocarina In node, Ocarina voice node, songbook and stage as a
   Noodlr view).
   - Pros: one app, wired up on the board.
   - Cons:
     - Chrome-only inside Noodlr.
     - The songs would need a private import.
     - It's a much larger change in a large codebase.
     - Stage mode doesn't fit the board UI.
   - Possible after the gig.
3. Considered earlier and dropped: converting the ocarina's audio output to MIDI with pitch detection.
   The owner rejected it in favour of reading the USB data directly, which is exact and has no
   detection delay.

## What the owner decided

- **Stack:** SvelteKit.
- **Integration:** a separate site, feeding Noodlr Board and, as an option, Ableton over MIDI.
- **Songbook:** the 12 HORI-book songs built in, plus **My songs** for the owner's own arrangements.
- **Practice screen: layout A, "note lane + one big ocarina".**
  - A row of note names along the top, with done notes dimmed and the current one highlighted and enlarged.
  - One large ocarina diagram and the note name.
  - A plain hint ("Cover the **left ring** pad").
  - The guide **waits**: there's no timer or score, and the song advances only on the right note.
- **Pad colours on the diagram:**
  - cover;
  - covered correctly (green);
  - still needs covering (amber);
  - lift this finger (red ring).
- **Look: "Temple bronze"** (mockup in `docs/reference/visual-style.html`, option 1).
  - Bronze-to-black radial glow with faint engraved gold rings and chevrons.
  - Gold Cinzel headings and Cormorant Garamond body text.
  - A glossy blue-and-silver ocarina as the only cool colour.
- **Stage mode, with both MIDI out and built-in voices** (mockup in `docs/reference/stage-mode.html`).
- **Song triggers** are wanted. The targets are Noodlr Board, plus Ableton clips/scenes as a "nice touch".
- **The set is the 12 HORI motifs.** Each song is short, about 6 to 12 notes. For every song,
  built-in or My song, the **motif is the whole song**, so no separate motif field is needed. My songs
  stays a light tool for short motifs and riffs, not a full arrangement editor.

## Proposals the owner hasn't objected to (the agent's calls, open to correction)

- **Practice detail:**
  - You hear what you play, wrong notes included.
  - Rhythm is ignored while practising.
  - **Listen** plays the phrase in time in the ocarina voice.
  - Long songs are split into phrases, then played whole.
  - A song counts as **learned** after one full play-through without a wrong note. It gets a ✓ in the songbook.
- **My songs:**
  - Record a melody by playing it on the ocarina, or type note names (`C D E F G`). Note lengths can be
    tidied afterwards.
  - Stored in browser `localStorage`, with JSON export/import as backup.
- **Free play:** the prototype rebuilt in the new style. It shows a big live ocarina and the current
  note, with a voice picker and MIDI out.
- **Sound:**
  - Default voice (the owner's addition, 2026-12-09): **a sampled ocarina**, the OP-1 sampler patch
    "ocarina" by gregonater from op1.fun (`static/samples/ocarina-c4.wav`, base pitch C4). It's played
    pitch-shifted and looped while held, like the OP-1 sampler.
  - Three more voices, synthesised with Web Audio:
    - "Warm ocarina": breathy, with a gentle vibrato that comes in after the note starts;
    - "Glassy";
    - "Bass".
  - A soft stone-hall reverb.
- **Stage mode:**
  - It works full-screen on its own display and also in a narrow window beside Noodlr: the layout
    collapses to the current song, big note and cue. *(Agent's call.)*
  - **Note following never stalls.** The display is a guide, not a gate:
    - a played note that matches one of the next few notes (up to 4 ahead) jumps the position there;
    - other notes are ignored;
    - the arrow keys nudge the position.

    *(Agent's call.)*
  - Setlist on the left. Next or previous song with the arrow keys, or with a MIDI note or CC from a
    pedal ("learn" mapping).
  - Centre: the song title, the current note in very large type, the next fingering as a cue, and the
    song's notes ticking off as they're played.
  - Settings for each song: MIDI channel, transpose, voice on or off, and an optional program change
    sent on song switch.
- **Settings:**
  - MIDI output, global octave, settle time, legato and velocity.
  - A "check my pads" test that lights each pad as it's touched.
  - The pad map is built in, so no mapping wizard is needed. A re-map tool is optional.
- **Name:** "Ocarina Hero" (the owner's choice; repo `Ocarina-Hero`), a nod to the Hero of Time.

## What the site contains

### Pages

| Route | Purpose |
|---|---|
| `/` | Connect the ocarina, MIDI status, links to Songbook, Free play, Stage |
| `/songbook` | HORI book songs + My songs, each with learned / in-progress state |
| `/practice/[id]` | Layout A practice for one song, phrase by phrase, then whole |
| `/play` | Free play: live ocarina diagram, note, voice, MIDI out |
| `/stage` | Full-screen stage mode for a setlist |
| `/settings` | MIDI, sound, timing, pad check, data export/import |
| `/songs/new`, `/songs/[id]/edit` | My songs recorder and editor |

A persistent top bar shows the ocarina and MIDI connection status. It's hidden in stage mode except
for a slim status line.

### Core modules

Plain TypeScript, unit-tested, with no Svelte inside:

- `hid`: connect, reconnect (`navigator.hid.getDevices()`), parse reports into `{ mask, play, t }`,
  and handle disconnect.
- `fingering`: the pad map, the 28-entry table, `lookup(mask) → { name, midi } | null`.
- `performer`: the note state machine (PLAY, settle, legato, unknown-fingering hold). It emits
  note-on/off events. This is the one source of truth for what's sounding.
- `midi`: output selection (remembered), channel, send, all-notes-off on 16 channels, program change,
  and trigger notes.
- `voice`: the Web Audio ocarina voices, monophonic with legato glide, plus reverb.
- `songs`: the song model, the HORI book data, My songs storage, import/export.
- `practice`: follows a song note by note, compares the held fingering with the target, and gives the
  per-pad colour state.
- `motif`: recognises a completed song motif in a stream of played notes, for triggers.

### Song data model (agent's call)

```ts
type Song = {
  id: string; title: string; source: 'hori-book' | 'mine';
  timeSignature: [number, number]; bpm: number;
  notes: { midi: number; beats: number }[];   // written pitch, Low C = 60; rests use midi = -1
  phrases?: number[];                           // indices where each phrase starts
  stage?: { channel?: number; transpose?: number; voice?: boolean; program?: number; triggerNote?: number };
};
```

### Song triggers (stage mode)

- **What matches:** when the last N played notes match a setlist song's motif (pitch order only,
  ignoring timing and octave transpose), the site:
  1. sends a **trigger note** (note-on, then note-off 100 ms later) on a **trigger channel** (default 16);
  2. shows a short on-screen flourish with the song's name.
- **Trigger note:** set per song. The default is 60 + the song's index in the HORI book.
- **Who reacts:** in Noodlr Board, any node listening on that channel. In Ableton, the trigger channel
  is MIDI-mapped to clips or scenes.
- **How often (agent's call):**
  - The setting is per song: **once per song**, the default, or **every time**.
  - "Once" re-arms when you switch to a song.
  - A de-bounce stops one performance firing twice.
- **When:** the trigger is sent on the note-on of the motif's last note, so it can start a Noodlr
  Looper/Sampler or an Ableton clip in time. The owner didn't say what the triggers will start, so
  they're treated as timing-relevant.
- **Which songs:** a trigger fires for the current song by default. An "any song" option lets any of
  the 12 motifs fire at any time, like in the game.

## Left to the builder

- Synthesis details for the three voices, reverb (a generated impulse response), and the glide time.
- Component structure, state management (Svelte 5 runes), and how routes share the HID and MIDI singletons.
- The motif-matching algorithm, and the de-bounce that stops a trigger firing twice.
- The recording-to-song conversion in My songs (quantising lengths to a beat grid).
- Exact layout and typography beyond the mockups, and self-hosting the two OFL fonts.
- The test approach. Engine modules get unit tests. The UI is checked by feeding simulated HID reports,
  as the prototype test did.

## Hand-over materials

All in `docs/reference/`:

- `prototype-webhid-midi.html`: the working prototype, with the HID parsing, fingering table, performer
  logic and Web MIDI output;
- `pad_map.json`;
- `hori-fingering-chart.pdf` and `hori-sheet-music.pdf`;
- the mockups: `visual-style.html`, `practice-layout-v2.html`, `stage-mode.html`.
