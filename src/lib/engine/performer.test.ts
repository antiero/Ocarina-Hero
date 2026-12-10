import { describe, it, expect } from 'vitest';
import { FINGERINGS, PAD_BITS, noteName, type PadId } from './fingering';
import { Performer, type NoteEvent, type PerformerOptions } from './performer';

const maskOf = (pads: PadId[]) => pads.reduce((m, p) => m | (1 << PAD_BITS[p]), 0);
const maskOfName = (name: string) => maskOf([...FINGERINGS.find((f) => f.name === name)!.pads]);

const C = maskOfName('LowC');
const D = maskOfName('LowD');
const E = maskOfName('LowE');
const F = maskOfName('LowF');
const F_UNKNOWN = F | (1 << PAD_BITS.small_right);

const OPTS: PerformerOptions = { settleMs: 30, legato: true, velocity: 100, channel: 1, transpose: 0 };

function setup(opts: Partial<PerformerOptions> = {}) {
  const events: NoteEvent[] = [];
  const p = new Performer({ ...OPTS, ...opts }, (e) => events.push(e));
  let t = 0;
  const hold = (mask: number, ms: number, play = true) => {
    for (let i = 0; i < ms / 10; i++) {
      p.frame({ mask, play, t });
      t += 10;
    }
  };
  const log = () => events.map((e) => `${e.type} ${noteName(e.midi)}`);
  return { p, events, hold, log, now: () => t };
}

describe('Performer', () => {
  it('plays the prototype sequence', () => {
    const { hold, log } = setup();
    hold(C, 100);
    hold(D, 100);
    hold(E, 10);
    hold(F, 100);
    hold(F_UNKNOWN, 100);
    hold(0, 10, false);
    expect(log()).toEqual(['on C4', 'on D4', 'off C4', 'on F4', 'off D4', 'off F4']);
  });

  it('turns the old note off before the new one when legato is off', () => {
    const { hold, log } = setup({ legato: false });
    hold(C, 100);
    hold(D, 100);
    expect(log()).toEqual(['on C4', 'off C4', 'on D4']);
  });

  it('never sounds a fingering shorter than settleMs', () => {
    const { hold, log } = setup();
    hold(C, 100);
    hold(E, 20);
    hold(C, 50);
    expect(log()).toEqual(['on C4']);
  });

  it('settles with settleMs 0 on the first differing frame', () => {
    const { hold, log } = setup({ settleMs: 0 });
    hold(C, 20);
    hold(D, 10);
    expect(log()).toEqual(['on C4', 'on D4', 'off C4']);
  });

  it('plays nothing for an unknown fingering when silent, and holds when sounding', () => {
    const { p, hold, log } = setup();
    hold(F_UNKNOWN, 100);
    expect(log()).toEqual([]);
    expect(p.sounding).toBeNull();
    hold(C, 50);
    hold(F_UNKNOWN, 100);
    expect(log()).toEqual(['on C4']);
    expect(p.sounding?.midi).toBe(60);
  });

  it('resets the pending change when an unknown fingering interrupts it', () => {
    const { hold, log } = setup();
    hold(C, 50);
    hold(D, 20);
    hold(F_UNKNOWN, 10);
    hold(D, 20);
    expect(log()).toEqual(['on C4']);
    hold(D, 20);
    expect(log()).toEqual(['on C4', 'on D4', 'off C4']);
  });

  it('does not sound while PLAY is released, and tracks held', () => {
    const { p, hold, log } = setup();
    hold(C, 100, false);
    expect(log()).toEqual([]);
    expect(p.held?.name).toBe('LowC');
    expect(p.mask).toBe(C);
  });

  it('applies transpose and clamps to 0-127', () => {
    const a = setup({ transpose: 12 });
    a.hold(C, 20);
    expect(a.events[0]).toMatchObject({ type: 'on', midi: 72, channel: 1, velocity: 100 });
    const b = setup({ transpose: 100 });
    b.hold(C, 20);
    expect(b.events[0]).toMatchObject({ midi: 127 });
    const c = setup({ transpose: -100 });
    c.hold(C, 20);
    expect(c.events[0]).toMatchObject({ midi: 0 });
  });

  it('stops the old note on its original channel when the channel changes', () => {
    const { p, events, hold, log } = setup();
    hold(F, 50);
    p.setOptions({ channel: 2 });
    expect(events[1]).toMatchObject({ type: 'off', midi: 65, channel: 1 });
    expect(p.sounding).toBeNull();
    hold(F, 10);
    expect(events[2]).toMatchObject({ type: 'on', midi: 65, channel: 2 });
    expect(log()).toEqual(['on F4', 'off F4', 'on F4']);
  });

  it('stops with the original pitch when transpose changes', () => {
    const { p, events, hold } = setup();
    hold(C, 50);
    p.setOptions({ transpose: 12 });
    expect(events[1]).toMatchObject({ type: 'off', midi: 60, channel: 1 });
    hold(C, 10);
    expect(events[2]).toMatchObject({ type: 'on', midi: 72 });
  });

  it('does not stop for option changes that do not move the note', () => {
    const { p, hold, log } = setup();
    hold(C, 50);
    p.setOptions({ settleMs: 50, legato: false, velocity: 80, channel: 1, transpose: 0 });
    expect(log()).toEqual(['on C4']);
  });

  it('emits exactly one off on disconnect', () => {
    const { p, hold, log } = setup();
    hold(C, 50);
    p.frame({ mask: 0, play: false, t: 1000 });
    p.frame({ mask: 0, play: false, t: 1010 });
    expect(log()).toEqual(['on C4', 'off C4']);
    expect(p.sounding).toBeNull();
  });

  it('stop() twice emits one off, using the given time', () => {
    const { p, events, hold } = setup();
    hold(C, 50);
    p.stop(777);
    p.stop(778);
    expect(events.filter((e) => e.type === 'off').length).toBe(1);
    expect(events[1].t).toBe(777);
  });

  it('plays every chart fingering', () => {
    for (const f of FINGERINGS) {
      const { events, hold } = setup();
      hold(maskOf([...f.pads]), 60);
      expect(events.length, f.name).toBe(1);
      expect(events[0], f.name).toMatchObject({ type: 'on', midi: f.midi });
    }
  });

  it('sounds without PLAY when tapToPlay is enabled and stops when all pads are open', () => {
    const { p, log } = setup({ tapToPlay: true });
    p.frame({ mask: C, play: false, t: 0 });
    expect(log()).toEqual(['on C4']);
    p.frame({ mask: 0, play: false, t: 20 });
    expect(log()).toEqual(['on C4', 'off C4']);
    // HighF (mask 0) still sounds if PLAY is explicitly pressed
    p.frame({ mask: 0, play: true, t: 40 });
    expect(log()).toEqual(['on C4', 'off C4', 'on F5']);
  });

  it('stops cleanly in zelda + tapToPlay when note pads release even if bend thumb is held', () => {
    const { p, log } = setup({ tapToPlay: true, fingering: 'zelda' });
    const thumb = maskOf(['left_thumb']);
    p.frame({ mask: thumb | maskOf(['right_index']), play: false, t: 0 });
    expect(log()).toEqual(['on A#4']);
    p.frame({ mask: thumb, play: false, t: 20 });
    expect(log()).toEqual(['on A#4', 'off A#4']);
  });

  it('momentarily bends pitch in zelda mode when - or + is held and released', () => {
    const { p, log } = setup({ tapToPlay: true, fingering: 'zelda', settleMs: 30 });
    const y = maskOf(['right_index']);
    const yUp = maskOf(['right_index', 'right_thumb']);
    p.frame({ mask: y, play: false, t: 0 });
    for (let t = 10; t <= 40; t += 10) p.frame({ mask: yUp, play: false, t });
    for (let t = 50; t <= 80; t += 10) p.frame({ mask: y, play: false, t });
    expect(log()).toEqual(['on B4', 'on C5', 'off B4', 'on B4', 'off C5']);
  });

  it('sounds only while PLAY is pressed when tapToPlay is false in zelda mode', () => {
    const { p, log } = setup({ tapToPlay: false, fingering: 'zelda' });
    const y = maskOf(['right_index']);
    p.frame({ mask: y, play: false, t: 0 });
    expect(log()).toEqual([]);
    p.frame({ mask: y, play: true, t: 10 });
    expect(log()).toEqual(['on B4']);
    // Releasing the pad stops the note even if PLAY stays held
    p.frame({ mask: 0, play: true, t: 20 });
    expect(log()).toEqual(['on B4', 'off B4']);
    p.frame({ mask: y, play: true, t: 30 });
    expect(log()).toEqual(['on B4', 'off B4', 'on B4']);
    p.frame({ mask: y, play: false, t: 40 });
    expect(log()).toEqual(['on B4', 'off B4', 'on B4', 'off B4']);
  });
});
