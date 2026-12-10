import { AmbientLight, Color, DirectionalLight, FogExp2, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { type Instrument, makeCellWall, makeOrbs, makeSettingsInstruments } from "./dashboard-art.ts";

const homeView = { x: 0, y: .18, z: 9, lookX: 0 };
const deviceView = { x: 0, y: .18, z: -8.9, lookX: 0 };
const savesView = { x: 2.45, y: .37, z: -8.9, lookX: 2.45 };
const collectionView = { x: -.12, y: .18, z: -.25, lookX: 0 };
const playerView = { x: .34, y: .18, z: -.64, lookX: .39 };
const settingsView = { x: -.12, y: .18, z: -14, lookX: 0 };
type CameraView = typeof homeView;
const isMusicView = (view: CameraView) => view === collectionView || view === playerView;
// Each Home branch arcs around the orb differently so Memory and Settings feel like separate places.
const memoryBend = { x: .74, y: .24, lookX: -.51 };
const settingsBend = { x: .45, y: .95, lookX: -.35 };

function viewFor(route: string) {
  switch (route) {
    case "home": return homeView;
    case "device": return deviceView;
    case "saves":
    case "actions":
    case "confirm": return savesView;
    case "collection": return collectionView;
    case "player":
    case "track-actions":
    case "track-confirm": return playerView;
    case "settings":
    case "clock":
    case "language":
    case "audio":
    case "video":
    case "system": return settingsView;
  }
}

function instrumentFor(route: string): Instrument {
  switch (route) {
    case "language": return "globe";
    case "audio": return "speaker";
    case "video": return "display";
    case "system": return "console";
    default: return "clock";
  }
}

export function createDashboardGraphics(stage: HTMLElement, trackEnergy: () => number | undefined) {
  const renderer = new WebGLRenderer({ antialias: true, failIfMajorPerformanceCaveat: true });
  const canvas = renderer.domElement;
  canvas.className = "dashboard-graphics";
  canvas.setAttribute("aria-hidden", "true");

  const scene = new Scene();
  scene.background = new Color(0x080f03);
  scene.fog = new FogExp2(0x080f03, .048);
  const camera = new PerspectiveCamera(38, 16 / 9, .1, 59);
  const orbs = makeOrbs();
  const settings = makeSettingsInstruments();
  const key = new DirectionalLight(0xeeffab, 2.3);
  key.position.set(-3, 5, 7);
  scene.add(makeCellWall(), orbs.home, orbs.memory, orbs.music, settings.group, key, new AmbientLight(0xb3db60, 1.45));

  let route = "";
  let travel: { start: number; duration: number; from: CameraView; to: CameraView } | undefined;
  let request = 0;
  let lastFrame: number | undefined;
  let idleTime = 0;
  let energy = 0;
  let showing = false;
  let needsResize = true;
  let starting = true;
  let hidden = false;
  let reduced = false;
  let frozen = false;
  let failed = false;
  let lost = false;

  function showCanvas(visible: boolean) {
    if (showing === visible) return;
    showing = visible;
    stage.toggleAttribute("data-3d", visible);
  }

  const canDraw = () => !failed && !lost && !hidden && viewFor(route) !== undefined;

  function queueFrame() {
    if (!request && canDraw()) request = requestAnimationFrame(draw);
  }

  function sync() {
    hidden = stage.hasAttribute("data-hidden") || document.hidden;
    reduced = stage.hasAttribute("data-reduced-motion");
    frozen = stage.hasAttribute("data-save-modal");
    if (!canDraw() || starting || reduced || frozen) {
      cancelAnimationFrame(request);
      request = 0;
      lastFrame = undefined;
    }
    if (reduced) travel = undefined;
    queueFrame();
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = stage;
    if (!width || !height) return false;

    // Fit the stage into a 1080p drawing buffer even on high-density displays.
    const ratio = Math.min(devicePixelRatio, 1920 / width, 1080 / height);
    const bufferWidth = Math.max(1, Math.floor(width * ratio));
    const bufferHeight = Math.max(1, Math.floor(height * ratio));
    if (canvas.width !== bufferWidth || canvas.height !== bufferHeight) {
      renderer.setSize(bufferWidth, bufferHeight, false);
    }
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    needsResize = false;
    return true;
  }

  function invalidateSize() {
    needsResize = true;
    queueFrame();
  }

  function draw(now: number) {
    request = 0;
    const view = viewFor(route);
    if (!view || !canDraw() || (needsResize && !resize())) return;

    const moving = !reduced && !starting && !frozen;
    const delta = lastFrame === undefined ? 0 : Math.min(now - lastFrame, 50) / 1000;
    if (moving) idleTime += delta;
    lastFrame = moving ? now : undefined;
    orbs.animate(reduced ? 0 : idleTime);

    const subdued = route === "track-actions" || route === "track-confirm";
    const target = moving && route === "player" ? trackEnergy() : undefined;
    if (!moving || route !== "player") {
      energy = 0;
    } else {
      const level = target ?? 0;
      energy += (level - energy) * (1 - Math.exp(-delta / (level > energy ? .065 : .24)));
      if (level === 0 && energy < .001) energy = 0;
    }
    const showsMusic = isMusicView(view) || Boolean(travel && (isMusicView(travel.from) || isMusicView(travel.to)));
    const showsSettings = view === settingsView || travel?.from === settingsView || travel?.to === settingsView;
    orbs.showMusic(showsMusic, energy, subdued);
    orbs.home.visible = (!showsMusic && !showsSettings) || view === homeView || travel?.from === homeView || travel?.to === homeView;
    orbs.memory.visible = !showsMusic && !showsSettings;
    settings.group.visible = showsSettings;
    if (showsSettings) {
      settings.animate(reduced ? 0 : idleTime, reduced);
      settings.select(instrumentFor(route), moving ? delta / .2 : 1);
    }

    let { x, y, z, lookX } = view;
    if (travel) {
      const elapsed = Math.max(0, Math.min(1, (now - travel.start) / travel.duration));
      const eased = elapsed * elapsed * (3 - 2 * elapsed);
      const { from, to } = travel;
      const between = (a: CameraView, b: CameraView) => (from === a && to === b) || (from === b && to === a);
      const bend = between(homeView, deviceView) ? memoryBend : between(homeView, settingsView) ? settingsBend : undefined;
      const arc = bend ? Math.sin(Math.PI * eased) : 0;
      x = from.x + (to.x - from.x) * eased + (bend?.x ?? 0) * arc;
      y = from.y + (to.y - from.y) * eased + (bend?.y ?? 0) * arc;
      z = from.z + (to.z - from.z) * eased;
      lookX = from.lookX + (to.lookX - from.lookX) * eased + (bend?.lookX ?? 0) * arc;
    }
    camera.position.set(x, y, z);
    camera.lookAt(lookX, y, z - 8);
    try {
      renderer.render(scene, camera);
    } catch (error) {
      failed = true;
      console.error("Could not render the dashboard scene.", error);
    }
    showCanvas(!failed && !lost);
    if (moving && (!showsMusic || travel || target !== undefined || energy > 0)) {
      queueFrame();
    } else {
      lastFrame = undefined;
    }
  }

  renderer.debug.onShaderError = (_gl, _program, vertex, fragment) => {
    failed = true;
    const gl = renderer.getContext();
    console.error("Could not compile the dashboard scene.", gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment));
  };
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    lost = true;
    showCanvas(false);
    sync();
  });
  canvas.addEventListener("webglcontextrestored", () => {
    lost = false;
    sync();
  });
  stage.prepend(canvas);
  new ResizeObserver(invalidateSize).observe(stage);
  window.addEventListener("resize", invalidateSize);
  new MutationObserver(sync).observe(stage, {
    attributes: true,
    attributeFilter: ["data-hidden", "data-reduced-motion", "data-save-modal"],
  });

  return {
    redraw: queueFrame,
    show(next: string) {
      if (route === next) return;
      route = next;
      if (!viewFor(route)) showCanvas(false);
      sync();
    },
    finishStartup() {
      starting = false;
      queueFrame();
    },
    beginTravel(next: string, duration: number) {
      const from = viewFor(route);
      const to = viewFor(next);
      if (!showing || !canDraw() || reduced || !from || !to || from === to) return false;
      travel = { start: performance.now(), duration, from, to };
      queueFrame();
      return true;
    },
    endTravel() {
      travel = undefined;
      queueFrame();
    },
  };
}
