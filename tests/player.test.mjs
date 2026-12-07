import assert from "node:assert/strict";
import { test } from "node:test";
import { Player } from "../src/player.ts";

class TestAudio extends EventTarget {
  src = "";
  getAttribute() { return this.src || null; }
  removeAttribute() { this.src = ""; }
  load() {}
  pause() {}
  play() { return Promise.resolve(); }
}

test("stopping or switching ignores an older playback request", async () => {
  globalThis.Audio = TestAudio;
  try {
    const pending = new Map();
    const states = [];
    const player = new Player(id => new Promise(resolve => pending.set(id, resolve)), () => {
      states.push([player.id, player.state]);
    }, () => {});

    const first = player.play(1);
    player.stop();
    pending.get(1)("first");
    await first;
    assert.equal(player.state, "Stopped");
    assert.equal(player.id, undefined);

    const second = player.play(2);
    const third = player.play(3);
    pending.get(3)("third");
    await third;
    pending.get(2)("second");
    await second;
    assert.deepEqual(states.at(-1), [3, "Playing"]);
    player.pause();
    assert.deepEqual(states.at(-1), [3, "Paused"]);
  } finally {
    delete globalThis.Audio;
  }
});

test("a failed analysis tap leaves playback working and a later track can drive the orb", async () => {
  let stopped = false;
  globalThis.Audio = class extends TestAudio {
    captureStream() {
      if (this.src === "first") throw new Error("Capture unavailable");
      return { getTracks: () => [{ stop: () => { stopped = true; } }] };
    }
  };
  globalThis.AudioContext = class {
    state = "running";
    createAnalyser() { return { getFloatTimeDomainData: samples => samples.fill(.125) }; }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
  };
  try {
    const player = new Player(async id => id === 1 ? "first" : "second", () => {}, () => {});
    player.setVolume(1, false);
    await player.play(1);
    assert.equal(player.state, "Playing");
    assert.equal(player.energy, undefined);

    await player.play(2);
    assert.equal(player.energy, .5);
    player.setVolume(1, true);
    assert.equal(player.energy, undefined);
    player.setVolume(1, false);
    player.pause();
    assert.equal(player.energy, undefined);
    player.stop();
    assert.equal(stopped, true);
  } finally {
    delete globalThis.Audio;
    delete globalThis.AudioContext;
  }
});

test("a media request that rejects the analysis opt-in falls back to plain playback", async () => {
  const attempts = [];
  let captures = 0;
  globalThis.Audio = class extends TestAudio {
    captureStream() { captures++; }
    removeAttribute(name) {
      if (name === "crossorigin") this.crossOrigin = null;
      else super.removeAttribute(name);
    }
    async play() {
      attempts.push([this.src, this.crossOrigin]);
      this.error = this.crossOrigin === "anonymous";
      if (this.error) throw new Error("Media request failed");
    }
  };
  globalThis.AudioContext = class {
    state = "running";
    createAnalyser() { return {}; }
  };
  try {
    const player = new Player(async () => "local-track", () => {}, () => {});
    await player.play(1);
    assert.deepEqual(attempts, [["local-track", "anonymous"], ["local-track", null]]);
    assert.equal(player.state, "Playing");
    assert.equal(captures, 0);
  } finally {
    delete globalThis.Audio;
    delete globalThis.AudioContext;
  }
});
