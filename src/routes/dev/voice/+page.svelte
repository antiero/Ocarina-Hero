<script lang="ts">
  // Temporary listen-check page for the ocarina voices. The controller removes it.
  import { createVoice, VOICES, type VoiceId } from '#lib/engine/voice.ts';
  import { FINGERINGS } from '#lib/engine/fingering.ts';

  const voice = createVoice();
  const ids = Object.keys(VOICES) as VoiceId[];
  const SCALE = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81]; // C4–A5
  const KEYS: Record<string, number> = { a: 60, s: 62, d: 64, f: 65, g: 67, h: 69, j: 71, k: 72, l: 74 };
  const fingering = FINGERINGS[0];

  let current = $state<VoiceId>('sample');
  let volume = $state(0.8);
  let enabled = $state(true);

  function pick(id: VoiceId) {
    current = id;
    voice.setVoice(id);
  }

  async function scale(id: VoiceId) {
    await voice.resume();
    pick(id);
    SCALE.forEach((m, i) => voice.playAt(m, i * 0.35, 0.3));
  }

  async function chime(kind: 'learned' | 'motif') {
    await voice.resume();
    voice.chime(kind);
  }

  // Hold a key to play; press another while holding to glide.
  function down(e: KeyboardEvent) {
    const midi = KEYS[e.key];
    if (midi === undefined || e.repeat) return;
    voice.resume();
    voice.play({ type: 'on', midi, channel: 1, velocity: 100, fingering, t: e.timeStamp });
  }
  function up(e: KeyboardEvent) {
    const midi = KEYS[e.key];
    if (midi === undefined) return;
    voice.play({ type: 'off', midi, channel: 1, t: e.timeStamp });
  }
</script>

<svelte:window onkeydown={down} onkeyup={up} />

<main>
  {#each ids as id (id)}
    <button class:on={current === id} onclick={() => scale(id)}>{id}</button>
  {/each}
  <button onclick={() => chime('learned')}>learned</button>
  <button onclick={() => chime('motif')}>motif</button>
  <button onclick={() => voice.stop()}>stop</button>
  <label>
    <input type="checkbox" bind:checked={enabled} onchange={() => voice.setEnabled(enabled)} /> on
  </label>
  <input
    type="range" min="0" max="1" step="0.01" bind:value={volume}
    oninput={() => voice.setVolume(volume)} aria-label="volume"
  />
  <p>keys A–L</p>
</main>

<style>
  main { display: flex; flex-wrap: wrap; gap: 0.5rem; padding: 2rem; align-items: center; }
  .on { outline: 2px solid gold; }
</style>
