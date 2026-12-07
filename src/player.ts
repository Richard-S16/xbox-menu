export type Track = { id: number; name: string; available: boolean };
type PlaybackState = "Stopped" | "Loading track…" | "Playing" | "Paused" | "Unavailable";
type CapturableAudio = HTMLAudioElement & { captureStream?: () => MediaStream };

export class Player {
  private readonly audio: CapturableAudio = new Audio();
  private context: AudioContext | undefined;
  private capture: { source: MediaStreamAudioSourceNode; stream: MediaStream } | undefined;
  private analyser: AnalyserNode | undefined;
  private readonly samples = new Float32Array(512);
  private activeId: number | undefined;
  private playbackState: PlaybackState = "Stopped";
  private request = 0;
  private readonly resolveTrack: (id: number) => Promise<string>;
  private readonly stateChanged: () => void;

  constructor(
    resolveTrack: (id: number) => Promise<string>,
    stateChanged: () => void,
    updateTime: () => void,
  ) {
    this.resolveTrack = resolveTrack;
    this.stateChanged = stateChanged;
    this.audio.preload = "none";
    this.audio.addEventListener("ended", () => {
      if (this.audio.ended) this.stop();
    });
    this.audio.addEventListener("error", () => {
      if (this.activeId !== undefined && this.state !== "Loading track…" && this.audio.error) this.fail();
    });
    this.audio.addEventListener("timeupdate", updateTime);
    this.audio.addEventListener("durationchange", updateTime);
  }

  get id() { return this.activeId; }
  get state() { return this.playbackState; }

  get elapsed() {
    const seconds = Math.floor(this.audio.currentTime);
    return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  }

  get progress() {
    const { currentTime, duration } = this.audio;
    return Number.isFinite(duration) && duration > 0 ? currentTime / duration : 0;
  }

  setVolume(volume: number, muted: boolean) {
    this.audio.volume = volume;
    this.audio.muted = muted;
  }

  get energy() {
    if (this.state !== "Playing" || this.audio.muted || !this.audio.volume ||
        !this.capture || !this.analyser) return;
    if (this.context?.state !== "running") return 0;
    this.analyser.getFloatTimeDomainData(this.samples);
    let power = 0;
    for (const sample of this.samples) power += sample * sample;
    return Math.min(1, Math.sqrt(power / this.samples.length) * 4);
  }

  private prepareAnalysis() {
    if (!this.audio.captureStream) return;
    try {
      this.context ??= new AudioContext();
      if (this.context.state === "suspended") void this.context.resume().catch(() => {});
      if (this.analyser) return;
      const analyser = this.context.createAnalyser();
      analyser.fftSize = this.samples.length;
      this.analyser = analyser;
    } catch {
      // Analysis is optional; the media element owns audible playback.
    }
  }

  private captureAudio() {
    if (this.capture || !this.context || !this.analyser || this.audio.crossOrigin !== "anonymous") return;
    let stream: MediaStream | undefined;
    try {
      stream = this.audio.captureStream?.();
      if (!stream) return;
      const source = this.context.createMediaStreamSource(stream);
      source.connect(this.analyser);
      this.capture = { source, stream };
    } catch {
      stream?.getTracks().forEach(track => track.stop());
    }
  }

  private reset() {
    this.request++;
    if (this.capture) {
      this.capture.source.disconnect();
      for (const track of this.capture.stream.getTracks()) track.stop();
      this.capture = undefined;
    }
    this.audio.pause();
    this.audio.removeAttribute("src");
    this.audio.load();
  }

  private setState(state: PlaybackState) {
    this.playbackState = state;
    this.stateChanged();
  }

  stop() {
    this.reset();
    this.activeId = undefined;
    this.setState("Stopped");
  }

  private fail() {
    this.reset();
    this.setState("Unavailable");
  }

  private async startAudio(request: number) {
    try {
      await this.audio.play();
    } catch (error) {
      if (request !== this.request) return;
      if (this.audio.crossOrigin !== "anonymous" || !this.audio.error) throw error;
      // Retry without the analysis opt-in if the media request failed.
      this.audio.removeAttribute("crossorigin");
      this.audio.load();
      await this.audio.play();
    }
  }

  async play(id: number) {
    if (this.activeId === id && this.state === "Loading track…") return;
    if (this.activeId !== id || this.state !== "Paused") {
      this.reset();
      this.activeId = id;
    }
    const request = ++this.request;
    this.prepareAnalysis();
    this.setState("Loading track…");
    try {
      if (!this.audio.getAttribute("src")) {
        const url = await this.resolveTrack(id);
        if (request !== this.request) return;
        if (this.analyser) this.audio.crossOrigin = "anonymous";
        this.audio.src = url;
      }
      await this.startAudio(request);
      if (request !== this.request) return;
      this.captureAudio();
      this.setState("Playing");
    } catch {
      if (request === this.request) this.fail();
    }
  }

  pause() {
    if (this.state !== "Playing") return;
    this.audio.pause();
    this.setState("Paused");
  }
}
