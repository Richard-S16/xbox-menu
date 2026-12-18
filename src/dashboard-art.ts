import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide,
  ExtrudeGeometry, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments, type Material, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Shape, SphereGeometry, TorusGeometry, Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const orbVertex = `
  varying vec3 surface;
  varying vec3 normalInView;
  varying vec3 towardCamera;

  void main() {
    surface = normalize(position);
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    normalInView = normalize(normalMatrix * normal);
    towardCamera = -view.xyz;
    gl_Position = projectionMatrix * view;
  }
`;

function orbMaterial(shell: boolean, music = false) {
  return new ShaderMaterial({
    uniforms: { time: { value: 0 }, energy: { value: 0 }, brightness: { value: 1 } },
    defines: shell ? { SHELL: 1 } : music ? { MUSIC: 1 } : {},
    vertexShader: orbVertex,
    fragmentShader: `
      uniform float time;
      uniform float energy;
      uniform float brightness;
      varying vec3 surface;
      varying vec3 normalInView;
      varying vec3 towardCamera;

      void main() {
        vec3 p = normalize(surface);
        vec3 n = normalize(normalInView);
        float facing = clamp(abs(dot(n, normalize(towardCamera))), 0.0, 1.0);
        float rim = pow(1.0 - facing, 2.5);
        float drift = sin(p.x * 5.0 + p.y * 3.0 + sin(p.z * 5.0 - time * .34) + time * .43);
        float light = .5 + .5 * drift;
        vec3 color;
        float alpha;

        #ifdef SHELL
          float film = sin(p.y * 13.0 + p.x * 4.0 + drift * 1.6 - time * .23);
          float edge = smoothstep(.75, 1.0, film);
          float shine = pow(max(dot(n, normalize(vec3(-.44, .57, .72))), 0.0), 15.0);
          color = mix(vec3(.018, .13, .005), vec3(.46, .79, .10), clamp(rim + shine * .45, 0.0, 1.0));
          float falloff = 1.0 - smoothstep(11.0, 29.0, length(towardCamera));
          alpha = (.055 + .31 * rim + .18 * edge + .25 * shine) * falloff;
        #elif defined(MUSIC)
          float swirl = .5 + .5 * sin(p.x * 8.0 - p.y * 9.0 + drift * 2.8);
          float glow = pow(facing, 1.7) * (.55 + .45 * swirl);
          color = mix(vec3(.024, .001, .017), vec3(.47, .012, .21), glow);
          color += vec3(.61, .028, .32) * energy * glow;
          alpha = 1.0;
        #else
          float hot = smoothstep(-.7, .78, p.x * .47 - p.y * .69 + drift * .34);
          color = mix(vec3(.026, .18, .008), vec3(.82, .84, .032), hot);
          color *= .62 + .38 * facing;
          color += vec3(.12, .39, .025) * rim;
          float sheen = pow(max(dot(n, normalize(vec3(-.44, .51, .72))), 0.0), 34.0);
          color += vec3(.36, .47, .14) * sheen;

          vec2 emblem = p.xy + vec2(0.015, -0.025);
          float arm = abs(abs(emblem.x) - abs(emblem.y) * .94 + .075 * emblem.y);
          float reach = max(abs(emblem.x), abs(emblem.y));
          float taper = max(.006, .12 - reach * .22);
          float cut = (1.0 - smoothstep(taper, taper + .018, arm)) *
            (1.0 - smoothstep(.51, .57, reach)) * smoothstep(.35, .8, p.z);
          float bevel = smoothstep(taper - .029, taper + .006, arm);
          color *= 1.0 - cut * .54;
          color += vec3(.36, .44, .16) * cut * bevel * (.57 + .43 * light);
          alpha = 1.0;
        #endif

        gl_FragColor = vec4(color * brightness, alpha);
        #include <colorspace_fragment>
      }
    `,
    transparent: shell,
    depthWrite: !shell,
  });
}

export function makeOrbs() {
  const core = orbMaterial(false);
  const shell = orbMaterial(true);
  const home = new Group();
  home.position.set(-1.94, .2, 0);
  home.add(new Mesh(new SphereGeometry(1.42, 64, 40), core));

  const memory = new Group();
  memory.position.set(0, .57, -17);
  const capsule = new Mesh(new SphereGeometry(1.58, 56, 32), shell);
  capsule.renderOrder = 1;
  memory.add(capsule);

  const membranes = new Group();
  for (let i = 0; i < 4; i++) {
    const membrane = new Mesh(new SphereGeometry(1.7, 36, 18, 0, Math.PI * 1.22, .81, .49), shell);
    membrane.rotation.set(.28 + i * .87, i * 1.8, -.44 + i * 1.44);
    membrane.scale.set(1.03, .95, 1);
    membrane.renderOrder = i + 2;
    membranes.add(membrane);
  }
  home.add(membranes);

  const memoryBrackets = new Group();
  for (let i = 0; i < 4; i++) {
    const bracket = new Mesh(new SphereGeometry(1.83, 20, 8, 0, .97, 1.37, .29), shell);
    bracket.rotation.set(.62 + i * .4, Math.PI * .5 * i, -.28 + i * .8);
    bracket.renderOrder = i + 2;
    memoryBrackets.add(bracket);
  }
  memory.add(memoryBrackets);

  const consoleModel = makeConsole();
  consoleModel.rotation.set(.46, -.51, .11);
  memory.add(consoleModel);

  const music = new Group();
  music.position.set(-1.82, .37, -8);
  const musicCore = orbMaterial(false, true);
  const musicShell = orbMaterial(true);
  const musicCapsule = new Mesh(new SphereGeometry(1.54, 56, 32), musicShell);
  musicCapsule.renderOrder = 1;
  music.add(new Mesh(new SphereGeometry(1.11, 56, 32), musicCore), musicCapsule);

  return {
    home, memory, music,
    animate(time: number) {
      core.uniforms.time.value = time;
      shell.uniforms.time.value = time;
      membranes.rotation.set(.12 * Math.sin(time * .27), time * .08, -.09);
      memoryBrackets.rotation.y = time * .09;
      consoleModel.rotation.y = -.51 + .11 * Math.sin(time * .44);
    },
    showMusic(visible: boolean, energy: number, subdued: boolean) {
      music.visible = visible;
      musicCore.uniforms.energy.value = energy;
      musicCore.uniforms.brightness.value = subdued ? .3 : 1;
      musicShell.uniforms.brightness.value = subdued ? .43 : 1;
    },
  };
}

export type Instrument = "clock" | "globe" | "speaker" | "display" | "console";

function makeConsole() {
  const model = new Group();
  const casing = new MeshStandardMaterial({ color: 0x65772b, roughness: .54, metalness: .24,
    emissive: 0x29350b, emissiveIntensity: .45 });
  const ridge = new MeshStandardMaterial({ color: 0xa4b655, roughness: .43, metalness: .23,
    emissive: 0x34410e, emissiveIntensity: .36 });
  const dark = new MeshStandardMaterial({ color: 0x171f0b, roughness: .76 });
  const parts = new Map<MeshStandardMaterial, BoxGeometry[]>([[casing, []], [ridge, []], [dark, []]]);
  function box(width: number, height: number, depth: number, material: MeshStandardMaterial,
    x = 0, y = 0, z = 0, yaw = 0) {
    const geometry = new BoxGeometry(width, height, depth).rotateY(yaw).translate(x, y, z);
    parts.get(material)!.push(geometry);
  }
  box(1.77, .39, 1.15, casing);
  box(1.63, .12, 1.04, dark, 0, -.22);
  box(1.06, .04, .095, dark, 0, .095, .583);
  box(.18, .022, .12, ridge, 0, .23, -.035);
  for (const angle of [-.5, .5]) {
    box(1.73, .075, .31, casing, 0, .19, 0, angle);
  }
  for (let i = 0; i < 9; i++) {
    for (const side of [-1, 1]) {
      box(.43, .028, .027, ridge, side * .645, .21, -.46 + i * .115);
    }
  }
  for (const x of [-.66, -.4, .4, .66]) box(.115, .075, .018, dark, x, -.086, .583);
  for (const [material, geometries] of parts) {
    // Each batch is made from indexed boxes with the same attributes.
    model.add(new Mesh(mergeGeometries(geometries)!, material));
  }
  return model;
}

function instrumentMaterials() {
  return {
    chrome: new MeshStandardMaterial({ color: 0xc3d0a6, roughness: .34, metalness: .3,
      emissive: 0x2c3c10, emissiveIntensity: .5 }),
    face: new MeshStandardMaterial({ color: 0x56634a, roughness: .62, emissive: 0x16230a, emissiveIntensity: .6 }),
    light: new MeshStandardMaterial({ color: 0xe4ecd2, roughness: .3, metalness: .2,
      emissive: 0x3d4f1a, emissiveIntensity: .5 }),
    dark: new MeshStandardMaterial({ color: 0x18220c, roughness: .7, side: DoubleSide }),
    glass: new MeshStandardMaterial({ color: 0x2f6a12, roughness: .35, emissive: 0x1b4a06, emissiveIntensity: .7 }),
    glow: new MeshBasicMaterial({ color: 0x7fd12a }),
    line: new LineBasicMaterial({ color: 0xc8f06a }),
  };
}

function part(parent: Group, geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

const facing = (mesh: Mesh) => {
  mesh.rotation.x = Math.PI / 2;
  return mesh;
};

export function makeSettingsInstruments() {
  const tau = Math.PI * 2;
  const group = new Group();
  group.position.set(-1.82, .37, -21.75);
  const shell = orbMaterial(true);
  const capsule = new Mesh(new SphereGeometry(1.54, 56, 32), shell);
  capsule.renderOrder = 1;
  const stage = new Group();
  group.add(stage, capsule);

  const clock = new Group();
  const hourHand = new Group();
  const minuteHand = new Group();
  {
    const m = instrumentMaterials();
    facing(part(clock, new CylinderGeometry(.98, .98, .3, 64), m.chrome));
    part(clock, new TorusGeometry(.92, .065, 16, 72), m.light, 0, 0, .16);
    part(clock, new CircleGeometry(.9, 64), m.face, 0, 0, .151);
    const ticks: BoxGeometry[] = [];
    for (let i = 0; i < 12; i++) {
      const angle = i / 12 * tau;
      const long = i % 3 === 0;
      ticks.push(new BoxGeometry(.045, long ? .16 : .09, .02).rotateZ(-angle)
        .translate(Math.sin(angle) * .72, Math.cos(angle) * .72, .165));
    }
    part(clock, mergeGeometries(ticks)!, m.light);
    hourHand.position.z = .175;
    minuteHand.position.z = .19;
    part(hourHand, new BoxGeometry(.075, .44, .02), m.light, 0, .19);
    part(minuteHand, new BoxGeometry(.05, .66, .02), m.light, 0, .3);
    clock.add(hourHand, minuteHand);
    facing(part(clock, new CylinderGeometry(.07, .07, .06, 24), m.chrome, 0, 0, .21));
    part(clock, new CylinderGeometry(.22, .3, .18, 32), m.chrome, 0, -1.02);
    clock.rotation.set(-.06, .38, 0);
  }

  const globe = new Group();
  const spin = new Group();
  {
    const m = instrumentMaterials();
    part(spin, new SphereGeometry(.86, 48, 32), m.glass);
    const lines: number[] = [];
    const point = (lat: number, lon: number) =>
      [.875 * Math.cos(lat) * Math.sin(lon), .875 * Math.sin(lat), .875 * Math.cos(lat) * Math.cos(lon)];
    for (let step = 0; step < 48; step++) {
      const a = step / 48 * tau;
      const b = (step + 1) / 48 * tau;
      for (let lon = 0; lon < 6; lon++) {
        lines.push(...point(a, lon * Math.PI / 6), ...point(b, lon * Math.PI / 6));
      }
      for (const lat of [-60, -30, 0, 30, 60]) {
        const r = lat * Math.PI / 180;
        lines.push(...point(r, a), ...point(r, b));
      }
    }
    spin.add(new LineSegments(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(lines, 3)), m.line));
    globe.add(spin);
    globe.rotation.set(.12, 0, .41);
  }

  const speaker = new Group();
  {
    const m = instrumentMaterials();
    facing(part(speaker, new CylinderGeometry(.9, .9, .34, 64, 1, true), m.chrome));
    part(speaker, new CircleGeometry(.9, 64), m.dark, 0, 0, -.17);
    part(speaker, new TorusGeometry(.86, .05, 16, 64), m.light, 0, 0, .17);
    part(speaker, new TorusGeometry(.72, .06, 16, 64), m.dark, 0, 0, .17);
    facing(part(speaker, new CylinderGeometry(.7, .24, .26, 64, 1, true), m.dark, 0, 0, .04));
    facing(part(speaker, new SphereGeometry(.24, 32, 16, 0, tau, 0, Math.PI / 2), m.light, 0, 0, -.06));
    speaker.rotation.set(-.04, .4, 0);
  }

  const display = new Group();
  {
    const m = instrumentMaterials();
    part(display, new BoxGeometry(1.5, 1.12, .8), m.chrome, 0, .05, -.1);
    part(display, new BoxGeometry(1, .75, .5), m.chrome, 0, .05, -.6);
    part(display, new BoxGeometry(1.3, .92, .04), m.dark, 0, .05, .31);
    part(display, new PlaneGeometry(1.14, .8), m.glow, 0, .05, .335);
    part(display, new CylinderGeometry(.18, .34, .22, 32), m.chrome, 0, -.62, -.1);
    display.rotation.set(-.05, .4, 0);
  }

  const consoleModel = makeConsole();
  consoleModel.scale.setScalar(.95);
  consoleModel.rotation.set(.46, -.51, .11);

  const instruments = Object.entries({ clock, globe, speaker, display, console: consoleModel }).map(([name, model]) => {
    const materials = new Set<Material>();
    model.traverse(child => {
      if (child instanceof Mesh || child instanceof LineSegments) materials.add(child.material as Material);
    });
    for (const material of materials) material.transparent = true;
    stage.add(model);
    return { name, model, materials, level: 0 };
  });

  return {
    group,
    animate(time: number, stepped: boolean) {
      shell.uniforms.time.value = time;
      stage.rotation.y = .06 * Math.sin(time * .3);
      spin.rotation.y = time * .12;
      const now = new Date();
      const minutes = now.getMinutes() + (stepped ? 0 : (now.getSeconds() + now.getMilliseconds() / 1000) / 60);
      minuteHand.rotation.z = -minutes / 60 * tau;
      hourHand.rotation.z = -(now.getHours() % 12 + minutes / 60) / 12 * tau;
    },
    select(name: Instrument, step: number) {
      for (const item of instruments) {
        item.level = item.name === name ? Math.min(1, item.level + step) : Math.max(0, item.level - step);
        item.model.visible = item.level > 0;
        for (const material of item.materials) material.opacity = item.level;
      }
    },
  };
}

export function makeLiveShell() {
  const shell = new Group();
  shell.position.set(0, .18, -27.85);

  const outline = new Shape();
  outline.moveTo(-4.62, 1.35);
  outline.bezierCurveTo(-4.68, 2.39, -4.02, 2.85, -3.2, 2.84);
  outline.bezierCurveTo(-2.16, 2.83, -1.59, 2.19, -.24, 2.12);
  outline.bezierCurveTo(1.47, 2.03, 2.83, 2.72, 3.85, 2.42);
  outline.bezierCurveTo(5.26, 2.04, 4.41, .57, 4.4, -.58);
  outline.bezierCurveTo(4.39, -1.87, 5.1, -2.87, 3.87, -2.86);
  outline.bezierCurveTo(2.77, -2.85, 1.96, -2.35, .32, -2.41);
  outline.bezierCurveTo(-1.22, -2.47, -2.63, -2.82, -3.64, -2.63);
  outline.bezierCurveTo(-4.93, -2.38, -4.12, -1.46, -4.29, -.35);
  outline.bezierCurveTo(-4.39, .33, -4.6, .89, -4.62, 1.35);

  const rim = new MeshStandardMaterial({
    color: 0x687460, roughness: .32, metalness: .35, emissive: 0x293226, emissiveIntensity: .58,
  });
  const liner = new MeshStandardMaterial({
    color: 0x173405, roughness: .34, emissive: 0x183908, emissiveIntensity: .55,
  });
  const face = new MeshBasicMaterial({ color: 0x0c2007 });
  part(shell, new ExtrudeGeometry(outline, {
    curveSegments: 24, depth: .28, bevelSize: .13, bevelThickness: .15, bevelSegments: 5,
  }), rim);
  part(shell, new ExtrudeGeometry(outline, {
    curveSegments: 24, depth: .11, bevelSize: .15, bevelThickness: .14, bevelSegments: 5,
  }), liner, 0, 0, .25).scale.set(.94, .89, 1);
  part(shell, new ExtrudeGeometry(outline, {
    curveSegments: 24, depth: .08, bevelSize: .11, bevelThickness: .07, bevelSegments: 4,
  }), face, 0, .05, .42).scale.set(.88, .80, 1);

  const header = new Shape();
  header.moveTo(-3.95, 1.1);
  header.bezierCurveTo(-3.92, 1.89, -3.44, 2.17, -2.88, 2.11);
  header.bezierCurveTo(-1.99, 2.03, -1.36, 1.56, -.2, 1.51);
  header.bezierCurveTo(1.23, 1.45, 2.82, 2.02, 3.59, 1.79);
  header.bezierCurveTo(3.94, 1.69, 4.04, 1.29, 3.95, 1);
  header.bezierCurveTo(2.28, .94, -2.38, .91, -3.95, 1.1);
  part(shell, new ExtrudeGeometry(header, {
    curveSegments: 24, depth: .025, bevelSize: .085, bevelThickness: .05, bevelSegments: 4,
  }), new MeshStandardMaterial({ color: 0x061007, roughness: .46, metalness: .24 }), 0, 0, .55);

  const footer = new Shape();
  footer.moveTo(-3.75, -1.72);
  footer.bezierCurveTo(-2.86, -2.19, -1.04, -1.92, .29, -1.8);
  footer.bezierCurveTo(2.12, -1.63, 3.91, -1.65, 4.09, -2.1);
  footer.bezierCurveTo(4.35, -2.79, 2.4, -2.26, 1.25, -2.16);
  footer.bezierCurveTo(-.38, -1.99, -2.14, -2.48, -3.27, -2.29);
  footer.bezierCurveTo(-3.68, -2.22, -3.85, -1.95, -3.75, -1.72);
  part(shell, new ExtrudeGeometry(footer, {
    depth: .06, bevelSize: .08, bevelThickness: .07, bevelSegments: 4,
  }), liner, 0, 0, .54);
  return shell;
}

export function makeCellWall() {
  const wall = new Group();
  const rings = 35;
  const cells = 30;
  const points: Vector3[][] = [];
  const wallPositions: number[] = [];
  const wallColors: number[] = [];
  const veins: number[] = [];
  const veinColors: number[] = [];

  for (let ring = 0; ring < rings; ring++) {
    const row: Vector3[] = [];
    for (let cell = 0; cell < cells; cell++) {
      const seed = ring * 67.3 + cell * 17.9;
      const angle = (cell + (ring % 2) * .5 + .28 * Math.sin(seed)) * Math.PI * 2 / cells;
      const z = 11 - ring * 1.26 + .38 * Math.sin(seed * 1.73);
      const radius = 4.7 + .68 * Math.cos(z * .23) + .47 * Math.sin(angle * 3 + z * .38);
      row.push(new Vector3(Math.cos(angle) * (radius + 1.05), Math.sin(angle) * radius, z));
    }
    points.push(row);
  }

  const color = new Color();
  function vertex(point: Vector3, positions: number[], colors: number[], line: boolean) {
    const light = .54 + .26 * Math.sin(point.z * .49 + point.x * .62) + .16 * Math.cos(point.y);
    color.setHex(line ? 0x426d1b : 0x101f07).multiplyScalar(light);
    positions.push(point.x, point.y, point.z);
    colors.push(color.r, color.g, color.b);
  }
  function line(a: Vector3, b: Vector3) {
    for (const point of [a, b]) vertex(point, veins, veinColors, true);
  }
  for (let ring = 1; ring < rings; ring++) {
    for (let cell = 0; cell < cells; cell++) {
      const next = (cell + 1) % cells;
      const a = points[ring - 1][cell];
      const b = points[ring - 1][next];
      const c = points[ring][cell];
      const d = points[ring][next];
      for (const point of [a, b, c, b, d, c]) vertex(point, wallPositions, wallColors, false);
      line(a, b);
      line(a, c);
      if (Math.sin(ring * 7.8 + cell * 2.3) > -.39) line(b, c);
    }
  }

  function geometry(positions: number[], colors: number[]) {
    return new BufferGeometry()
      .setAttribute("position", new Float32BufferAttribute(positions, 3))
      .setAttribute("color", new Float32BufferAttribute(colors, 3));
  }
  wall.add(new Mesh(geometry(wallPositions, wallColors),
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, polygonOffset: true,
      polygonOffsetFactor: 1, polygonOffsetUnits: 1 })));
  wall.add(new LineSegments(geometry(veins, veinColors),
    new LineBasicMaterial({ vertexColors: true, blending: AdditiveBlending, transparent: true,
      opacity: .43, depthWrite: false })));
  return wall;
}
