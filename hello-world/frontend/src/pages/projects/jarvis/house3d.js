/* Copied from the Jarvis hub (hub/jarvis/house3d.js), the renderer the wall screens use, made into an ES module
   for this page. Two changes, both marked "site:": the finish is read from a root element passed in (not the whole
   document), and destroy() lets React unmount it cleanly. Nothing in here talks to a network.

   The house as a model on a turntable: drag to turn it, tap a floor to open that floor.

   FH3D.create(canvas, model, { onPick(level), onHover(level|null) })  ->  viewer, or null when the browser has no WebGL
   (the page then falls back to the flat plans). The model is house_model.json, written by house3d/export_web.py from
   the built Blender file: triangles tagged with a class (what it is), a group (what lifts away together) and a room
   (whose light falls on it). Nothing here knows this particular house.

   It is drawn as ONE material, a plexiglass model: smoked black or frosted white (the --m-* values in house.css).
   Every face is a thin sheet of the same tinted acrylic, so where more sheets stand behind each other the model is
   denser; the nearest surfaces carry the reflection of a studio; every edge is a crisp line, fainter where it is
   seen through the model; and the light in each room shines through all of it. In order:

     reflection   the edges and the room light again, upside down under the floor, fading with depth
     smoke        every face, one colour, a little opacity each: the same colour in any order gives the same result,
                  so nothing has to be sorted
     depth        the nearest surfaces only, written to the depth buffer for the two steps that need them
     glow         every face that belongs to a lit room, in that room's colour, not hidden by anything
     surface      on the nearest surfaces: the studio's reflection, and shading
     edges        all of them faintly, then the unhidden ones at full strength
     bloom        the glow, blurred and added

     viewer.lights({ roomId: [r, g, b, level] })     0..1 each; changes ease in
     viewer.open(level, plan) / viewer.close()       everything but that floor lifts off and thins out while the camera
                                                     rises to look straight down, landing exactly on the flat plan at
                                                     plan = { view: [x, y, w, h] in feet, box: its place on the canvas }
     viewer.setOpen(level, plan) / setClosed()       the same end states, at once
     viewer.show(on), viewer.theme(), viewer.hot(level|null), viewer.resize(), viewer.destroy() */
const FH3D = (() => {
  const rad = d => d * Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  const HOME = { yaw: rad(-38), pitch: rad(23) };       // from the south-west: the deck side and the long south face
  const FOV = rad(20), FOV_FLAT = rad(3.5);             // a long lens; looking straight down it narrows to almost none
  const PITCH = [rad(5), rad(78)];
  const SWAY = { amp: rad(9), period: 26, after: 3.5 }; // left alone, the model turns a little, back and forth
  const OPEN_MS = 950, CLOSE_MS = 850;
  const FLOOR = 2, GLASS = 4, WOOD = 7, SITE = 4;       // classes from the exporter; group 4 is the ring it stands in
  // how much of its room's light each class of surface carries: the window itself, then the floor, then the walls
  const GLOW_K = [0, .13, .42, 0, .72, .05, .05, .36, .04, .07];

  const PREC = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif`;
  const DITHER = `
    float bayer(vec2 p) {                                    // 4x4 ordered dither: how a part fades without sorting
      vec2 a = floor(mod(p, 2.)), b = floor(mod(p * .5, 2.));
      return ((a.x * 2. + a.y * 3. - a.x * a.y * 4.) * 4. + (b.x * 2. + b.y * 3. - b.x * b.y * 4.)) / 16. + .03125;
    }
    bool gone(float fade) { return fade < .995 && fade <= bayer(gl_FragCoord.xy); }`;
  const VARY = `
    varying vec3 vQ;        // position from the point the camera looks at, in the camera's axes (x right, y up, z to it)
    varying vec3 vN;        // normal, same axes
    varying vec4 vGlow;     // the room's light: colour, and strength for this kind of surface
    varying vec4 vPool;     // where in its room: x, y from the middle (-1..1), height above its floor (0..1); w = 1 mirrored
    varying vec4 vTag;      // class, group, how present the group is (0..1), height above the floor it is mirrored in`;
  const HOT = `float hot = step(abs(vTag.y - uHot.w), .5) + step(1.5, uHot.w) * step(2.5, vTag.y) * step(vTag.y, 3.5);`;
  const FACE_VS = `
    invariant gl_Position;
    attribute vec3 aPos; attribute vec3 aNrm; attribute vec2 aTag; attribute vec4 aGlow; attribute vec3 aPool;
    uniform mat4 uPV; uniform mat4 uView; uniform float uLift[5]; uniform float uFade[5]; uniform vec3 uCam;   // mirrored?, floor height, distance
    ${VARY}
    void main() {
      int g = int(aTag.y + .5);
      vec3 p = vec3(aPos.xy, aPos.z + uLift[g]);
      float up = p.z - uCam.y;
      if (uCam.x > .5) p.z = uCam.y - up;
      vQ = (uView * vec4(p, 1.)).xyz + vec3(0., 0., uCam.z);
      vN = (uView * vec4(aNrm, 0.)).xyz;
      vGlow = aGlow; vPool = vec4(aPool, uCam.x); vTag = vec4(aTag, uFade[g], up);
      gl_Position = uPV * vec4(p, 1.);
    }`;
  const SMOKE_FS = `
    ${PREC} ${VARY} ${DITHER}
    uniform vec4 uSmoke; uniform vec4 uHot;
    void main() {
      if (gone(vTag.z)) discard;
      float a = uSmoke.a * (.7 + .6 * (1. - abs(normalize(vN).z)));       // a sheet seen edge-on is denser
      a *= 1. - .55 * step(3.5, vTag.x) * step(vTag.x, 4.5);              // window panes are the clear ones
      ${HOT}
      gl_FragColor = vec4(mix(uSmoke.rgb, uHot.rgb, .3 * hot) * a, a);
    }`;
  const DEPTH_FS = `
    ${PREC} ${VARY} ${DITHER}
    void main() { if (gone(vTag.z)) discard; gl_FragColor = vec4(0.); }`;
  const GLOW_FS = `
    ${PREC} ${VARY} ${DITHER}
    uniform vec3 uGlowK;                                     // gain; how much it covers (0 adds, 1 replaces); as a reflection
    void main() {
      if (gone(vTag.z)) discard;
      float cls = vTag.x, r = length(vPool.xy), fall;
      if (cls > 3.5 && cls < 4.5) fall = 1.;                                                  // the window itself
      else if ((cls > 1.5 && cls < 2.5) || (cls > 6.5 && cls < 7.5)) fall = 1. - smoothstep(.15, 1.4, r);   // a pool on the floor
      else fall = pow(1. - clamp(vPool.z, 0., 1.), 1.5) * (1. - .6 * smoothstep(.3, 1.4, r));   // washing up the walls
      float a = vGlow.a * fall * uGlowK.x;
      if (vPool.w > .5) a *= uGlowK.z * 1.6 * exp(-max(vTag.w, 0.) / 5.);
      gl_FragColor = vec4(vGlow.rgb * a, a * uGlowK.y);
    }`;
  const SURF_FS = `
    ${PREC} ${VARY} ${DITHER}
    uniform vec4 uSpec; uniform vec4 uShade; uniform vec4 uHot; uniform vec2 uSurf;   // reflectance head-on, distance to the camera
    float studio(vec3 d) {                                   // what the model's surfaces reflect, by direction
      float top = smoothstep(.5, .8, d.y);                                            // a soft light overhead, with an edge
      float side = .12 + .88 * smoothstep(-.3, .8, -d.x);                             // the key is on the left
      float low = exp(-pow((d.y + .42) / .3, 2.)) * side;                             // a long low band: what walls catch
      float strip = exp(-pow((d.x + .5) / .06, 2.)) * smoothstep(-.95, -.2, d.y) * smoothstep(.7, .2, d.y);   // one crisp strip
      return top + low * .8 + strip * 1.2;
    }
    void main() {
      if (gone(vTag.z)) discard;
      vec3 n = normalize(vN);
      if (!gl_FrontFacing) n = -n;
      vec3 v = normalize(vec3(0., 0., uSurf.y) - vQ);
      float nv = max(dot(n, v), 0.), glass = step(3.5, vTag.x) * step(vTag.x, 4.5);
      vec3 d = normalize(reflect(-v, n) + vec3(vQ.xy, 0.) * .007);        // nearer things reflect a little differently:
      float f0 = uSurf.x + glass * .22;                                   // it is what puts a gradient on a flat sheet
      float gloss = studio(d) * (f0 + (1. - f0) * pow(1. - nv, 4.)) * uSpec.a * (1. + glass * .5);
      float lit = .5 + .5 * dot(n, vec3(-.41, .64, .65));
      float sh = uShade.a * pow(1. - lit, 1.3);
      ${HOT}
      gl_FragColor = vec4(uSpec.rgb * gloss + uHot.rgb * hot * .13 + uShade.rgb * sh, sh);
    }`;
  const LINE_VS = `
    attribute vec3 aPos; attribute float aGrp;
    uniform mat4 uPV; uniform float uLift[5]; uniform float uFade[5]; uniform float uHotG; uniform vec2 uFloor;   // mirrored?, floor height
    varying vec4 vL;                                         // how present, hot, height above the floor, 1 on the ring
    void main() {
      int g = int(aGrp + .5);
      vec3 p = vec3(aPos.xy, aPos.z + uLift[g]);
      float up = p.z - uFloor.y;
      if (uFloor.x > .5) p.z = uFloor.y - up;
      float hot = step(abs(aGrp - uHotG), .5) + step(1.5, uHotG) * step(2.5, aGrp) * step(aGrp, 3.5);
      vL = vec4(uFade[g], min(hot, 1.), up, step(3.5, aGrp));
      gl_Position = uPV * vec4(p, 1.);
    }`;
  const LINE_FS = `
    ${PREC} ${DITHER}
    varying vec4 vL;
    uniform vec4 uEdge; uniform vec4 uRing; uniform vec4 uEdgeHot; uniform vec2 uLineK;      // strength; 1 when it is the reflection
    void main() {
      if (gone(vL.x)) discard;
      vec4 c = mix(mix(uEdge, uRing, vL.w), uEdgeHot, vL.y);
      float a = c.a * uLineK.x;
      if (uLineK.y > .5) a *= exp(-max(vL.z, 0.) / 3.2);
      gl_FragColor = vec4(c.rgb * a, a);
    }`;
  const QUAD_VS = `attribute vec2 aPos; varying vec2 vUv; void main() { vUv = aPos * .5 + .5; gl_Position = vec4(aPos, 0., 1.); }`;
  const BLUR_FS = `
    ${PREC}
    varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uStep;
    void main() {
      vec3 c = texture2D(uTex, vUv).rgb * .227;
      c += (texture2D(uTex, vUv + uStep * 1.385).rgb + texture2D(uTex, vUv - uStep * 1.385).rgb) * .316;
      c += (texture2D(uTex, vUv + uStep * 3.231).rgb + texture2D(uTex, vUv - uStep * 3.231).rgb) * .070;
      gl_FragColor = vec4(c, 1.);
    }`;
  const ADD_FS = `
    ${PREC}
    varying vec2 vUv; uniform sampler2D uTex; uniform float uGain;
    void main() { gl_FragColor = vec4(texture2D(uTex, vUv).rgb * uGain, 0.); }`;   // alpha 0: adds to the page behind

  // ---------------------------------------------------------------- small matrix kit (column-major, like GL)
  function perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), m = new Float32Array(16);
    m[0] = f / aspect; m[5] = f; m[10] = (far + near) / (near - far); m[11] = -1; m[14] = 2 * far * near / (near - far);
    return m;
  }
  function lookFrom(eye, r, u, f) {
    const m = new Float32Array(16);
    m[0] = r[0]; m[4] = r[1]; m[8] = r[2]; m[12] = -(r[0] * eye[0] + r[1] * eye[1] + r[2] * eye[2]);
    m[1] = u[0]; m[5] = u[1]; m[9] = u[2]; m[13] = -(u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2]);
    m[2] = -f[0]; m[6] = -f[1]; m[10] = -f[2]; m[14] = f[0] * eye[0] + f[1] * eye[1] + f[2] * eye[2];
    m[15] = 1;
    return m;
  }
  function mul(a, b) {
    const m = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      m[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return m;
  }

  // ---------------------------------------------------------------- colours come from the page's theme (house.css)
  const probe = document.createElement("i");
  function rgbOf(css) {                                      // any CSS colour -> [r, g, b] 0..1
    probe.style.color = "";
    probe.style.color = css;
    if (!probe.isConnected) { probe.style.display = "none"; document.body.append(probe); }
    const s = getComputedStyle(probe).color, n = (s.match(/-?[\d.]+(?:e-?\d+)?/g) || []).map(Number);
    if (n.length < 3) return [1, 1, 1];
    return s.startsWith("color(") ? [n[0], n[1], n[2]].map(v => clamp(v, 0, 1)) : [n[0] / 255, n[1] / 255, n[2] / 255];
  }
  // site: the --m-* finish is read from opts.root (the demo's own box), so it never touches the site's root styles
  let themeRoot = null;
  const cssVar = name => getComputedStyle(themeRoot || document.documentElement).getPropertyValue(name).trim();
  const num = (name, dflt) => { const v = parseFloat(cssVar(name)); return isNaN(v) ? dflt : v; };

  function create(canvas, model, opts = {}) {
    themeRoot = opts.root || null;
    let gl = null;
    try { gl = canvas.getContext("webgl", { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "low-power" }); }
    catch (e) { gl = null; }
    if (!gl) return null;

    // ------------------------------------------------------------ geometry
    const q = 1 / model.q, B = model.bounds;
    const C = [(B[0] + B[3]) / 2, (B[1] + B[4]) / 2], RH = Math.hypot(B[3] - B[0], B[4] - B[1]) / 2;
    const TOP = B[5], GROUND = B[2], RING = RH * 1.1, EAVE = Math.max(...model.levels.map(l => l.top)) + 1;
    const pos = [], tag = [], lpos = [], lgrp = [];           // 9 numbers and (class, group) per triangle; 6 and group per line
    const rooms = model.rooms.map(() => []);
    // lower parts first, the roof last: from above, which is where the camera always is, that is roughly back to front
    for (const p of model.parts.slice().sort((a, b) => a.g - b.g || a.c - b.c || a.r - b.r)) {
      if (p.r >= 0) rooms[p.r].push({ at: tag.length / 2 * 3, n: p.v.length / 3, k: GLOW_K[p.c] || 0, floor: p.c === FLOOR || p.c === WOOD });
      for (let i = 0; i < p.v.length; i++) pos.push(p.v[i] * q);
      for (let i = 0; i < p.v.length; i += 9) tag.push(p.c, p.g);
    }
    for (const e of model.edges) {
      for (let i = 0; i < e.v.length; i++) lpos.push(e.v[i] * q);
      for (let i = 0; i < e.v.length; i += 6) lgrp.push(e.g);
    }
    const line = (a, b) => { lpos.push(...a, ...b); lgrp.push(SITE); };
    const on = (a, r) => [C[0] + r * Math.cos(a), C[1] + r * Math.sin(a), GROUND];
    for (let i = 0; i < 180; i++) line(on(i / 180 * 2 * Math.PI, RING), on((i + 1) / 180 * 2 * Math.PI, RING));   // the ring it stands in,
    for (let k = 0; k < 4; k++) line(on(k * Math.PI / 2, RING), on(k * Math.PI / 2, RING + (k === 1 ? 2.4 : 1)));   // marked at the compass points (north longest)

    const NT = tag.length / 2, NV = NT * 3, NL = lgrp.length;
    const P = new Float32Array(pos), TG = new Uint8Array(tag);
    const faces = new Float32Array(NV * 8);
    for (let t = 0; t < NT; t++) {
      const o = t * 9;
      const n = unit(cross([P[o + 3] - P[o], P[o + 4] - P[o + 1], P[o + 5] - P[o + 2]], [P[o + 6] - P[o], P[o + 7] - P[o + 1], P[o + 8] - P[o + 2]]));
      for (let v = 0; v < 3; v++) faces.set([P[o + v * 3], P[o + v * 3 + 1], P[o + v * 3 + 2], n[0], n[1], n[2], TG[t * 2], TG[t * 2 + 1]], (t * 3 + v) * 8);
    }
    const pool = new Float32Array(NV * 3);                    // where each lit vertex is in its room: light pools from the middle
    for (const parts of rooms) {
      const base = parts.some(p => p.floor) ? parts.filter(p => p.floor) : parts;
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9;
      for (const p of base) for (let v = p.at; v < p.at + p.n; v++) {
        x0 = Math.min(x0, P[v * 3]); x1 = Math.max(x1, P[v * 3]); y0 = Math.min(y0, P[v * 3 + 1]); y1 = Math.max(y1, P[v * 3 + 1]);
        z0 = Math.min(z0, P[v * 3 + 2]);
      }
      const hx = Math.max(1, (x1 - x0) / 2), hy = Math.max(1, (y1 - y0) / 2);
      for (const p of parts) for (let v = p.at; v < p.at + p.n; v++)
        pool.set([(P[v * 3] - (x0 + x1) / 2) / hx, (P[v * 3 + 1] - (y0 + y1) / 2) / hy, (P[v * 3 + 2] - z0) / 8], v * 3);
    }
    const linesBuf = new Float32Array(NL * 8);
    for (let i = 0; i < NL; i++) for (let v = 0; v < 2; v++)
      linesBuf.set([lpos[i * 6 + v * 3], lpos[i * 6 + v * 3 + 1], lpos[i * 6 + v * 3 + 2], lgrp[i]], (i * 2 + v) * 4);
    const glow = new Uint8Array(NV * 4);
    const groupOf = {}, levelOf = {};
    for (const l of model.levels) { groupOf[l.level] = l.group; levelOf[l.group] = l.level; }
    const zOf = level => (model.levels.find(l => l.level === level) || { z: 0 }).z;

    // ------------------------------------------------------------ GL objects (made again if the context is lost)
    let G = null;
    function program(vs, fs) {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader");
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "link");
      const u = {}, a = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const n = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, "");
        u[n] = gl.getUniformLocation(p, n);
      }
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i++) {
        const n = gl.getActiveAttrib(p, i).name;
        a[n] = gl.getAttribLocation(p, n);
      }
      return { p, u, a };
    }
    const buffer = (data, usage) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage); return b; };
    function initGL() {
      G = { smoke: program(FACE_VS, SMOKE_FS), depth: program(FACE_VS, DEPTH_FS), glow: program(FACE_VS, GLOW_FS),
            surf: program(FACE_VS, SURF_FS), line: program(LINE_VS, LINE_FS), blur: program(QUAD_VS, BLUR_FS), add: program(QUAD_VS, ADD_FS),
            faces: buffer(faces, gl.STATIC_DRAW), pool: buffer(pool, gl.STATIC_DRAW), glowBuf: buffer(glow, gl.DYNAMIC_DRAW),
            lines: buffer(linesBuf, gl.STATIC_DRAW), quad: buffer(new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW), fbo: null };
      gl.clearColor(0, 0, 0, 0);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.CULL_FACE);
    }
    function targets(w, h) {                                 // two half-size buffers the glow is blurred between
      if (G.fbo && G.fbo.w === w && G.fbo.h === h) return G.fbo;
      if (G.fbo) for (const t of G.fbo.t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); }
      const make = () => {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
          gl.texParameteri(gl.TEXTURE_2D, k, v);
        const fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        return { tex, fb };
      };
      G.fbo = { w, h, t: [make(), make()] };
      return G.fbo;
    }

    // ------------------------------------------------------------ state
    let W = 1, H = 1, dpr = 1, visible = false, raf = 0, dirty = true, last = 0, drawn = 0, lost = false;
    const orbit = { yaw: HOME.yaw, pitch: HOME.pitch };       // where the hand left it
    let sway = 0, swayT = 0, vel = 0, touched = -1e9, drag = null, hotLevel = null, pressed = null;
    let openTo = null, openness = 0, anim = null;             // openTo: { level, plan } while a floor is (being) opened
    const cam = { eye: [0, 0, 0], r: [1, 0, 0], u: [0, 0, 1], f: [0, 1, 0], th: 0.2, dist: 100, pv: null, view: null };
    const lift = new Float32Array(5), fade = new Float32Array(5).fill(1);
    const lightNow = model.rooms.map(() => [1, 1, 1, 0]), lightTo = model.rooms.map(() => [1, 1, 1, 0]);
    let lightsMoving = false, look = null;

    function theme() {                                        // the finish, read from the page (see the --m-* values in house.css)
      look = {
        smoke: [...rgbOf(cssVar("--m-smoke") || "#1a222e"), num("--m-smoke-a", .16)],
        edge: [...rgbOf(cssVar("--m-edge") || "#fff"), num("--m-edge-a", .8)], hid: num("--m-edge-hid", .12),
        ring: [...rgbOf(cssVar("--m-ring") || "#9ab"), num("--m-ring-a", .5)],
        spec: [...rgbOf(cssVar("--m-spec") || "#fff"), num("--m-spec-k", 1)], f0: num("--m-f0", .18),
        shade: [...rgbOf(cssVar("--m-shade") || "#000"), num("--m-shade-k", 0)],
        glowK: num("--m-glow-k", 1), glowOver: num("--m-glow-over", .4), mirror: num("--m-mirror", .3), bloom: num("--m-bloom", 1),
        hot: rgbOf(cssVar("--accent") || "#fff"),
      };
      dirty = true; kick();
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, canvas.clientWidth); H = Math.max(1, canvas.clientHeight);
      const w = Math.round(W * dpr), h = Math.round(H * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      dirty = true; kick();
    }

    // The model always fits, however it is tilted: rings that enclose it (the ring on the floor, the eaves, the ridge,
    // the start of its reflection) are projected with the camera about to be used, and the scale and the height it
    // aims at are corrected until they sit inside the canvas with a margin. The rings are round, so turning the model
    // never changes its size.
    const HULL = [];
    for (const [rr, z] of [[RING + 2.4, GROUND], [RH, EAVE], [RH * .6, TOP], [RH * .8, GROUND - 4]])
      for (let i = 0; i < 32; i++) HULL.push([rr * Math.cos(i / 32 * 2 * Math.PI), rr * Math.sin(i / 32 * 2 * Math.PI), z]);
    let fitMemo = null;
    function fitted(pitch) {
      if (fitMemo && fitMemo.pitch === pitch && fitMemo.W === W && fitMemo.H === H) return fitMemo;
      const cp = Math.cos(pitch), sp = Math.sin(pitch), th = Math.tan(FOV / 2), aspect = W / H;
      const lo = -.84, hi = .93;                              // of the half height: room for the hint under the model
      let scale = Math.min(W, H) / (2.6 * RING), z = TOP * .3;
      for (let pass = 0; pass < 5; pass++) {
        const dist = H / (2 * scale * th), ey = -cp * dist, ez = z + sp * dist;
        let y0 = 1e9, y1 = -1e9, xm = 0;
        for (const p of HULL) {
          const vy = p[1] - ey, vz = p[2] - ez, d = (vy * cp - vz * sp) * th;
          const y = (vy * sp + vz * cp) / d;
          y0 = Math.min(y0, y); y1 = Math.max(y1, y); xm = Math.max(xm, Math.abs(p[0] / (d * aspect)));
        }
        scale *= Math.min(.95 / xm, (hi - lo) / (y1 - y0));
        if (cp > .08) z += ((y0 + y1) / 2 - (lo + hi) / 2) * dist * th / cp;   // aiming higher lowers the picture
      }
      return (fitMemo = { pitch, W, H, scale, z });
    }
    function flatPose(o) {                                    // looking straight down on a floor, matched to its drawn plan
      const [vx, vy, vw] = o.plan.view, b = o.plan.box, s = b.width / vw;
      return { yaw: Math.round(orbit.yaw / (2 * Math.PI)) * 2 * Math.PI, pitch: Math.PI / 2, scale: s, th: Math.tan(FOV_FLAT / 2),
               target: [vx + (W / 2 - b.left) / s, -(vy + (H / 2 - b.top) / s), zOf(o.level) + 4] };
    }
    function camera() {
      const fit = fitted(orbit.pitch);
      let p = { yaw: orbit.yaw + sway, pitch: orbit.pitch, scale: fit.scale, th: Math.tan(FOV / 2), target: [C[0], C[1], fit.z] };
      if (openTo && openness > 0) {
        const f = flatPose(openTo), e = ease(openness);
        p = { yaw: lerp(p.yaw, f.yaw, e), pitch: lerp(p.pitch, f.pitch, e),
              scale: Math.exp(lerp(Math.log(p.scale), Math.log(f.scale), e)), th: Math.exp(lerp(Math.log(p.th), Math.log(f.th), e)),
              target: p.target.map((v, i) => lerp(v, f.target[i], e)) };
        const g = groupOf[openTo.level], gone = 1 - smooth(.06, .6, openness);
        for (let i = 0; i < 5; i++) {                         // only this floor stays: what is over it lifts off, and
          lift[i] = i > g && i < SITE ? (i - g) * 11 * e : 0; // everything else thins out to nothing
          fade[i] = i === g || i === 0 ? 1 : gone;
        }
      } else { lift.fill(0); fade.fill(1); }
      const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch), sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
      const back = [sy * cp, -cy * cp, sp], dist = H / (2 * p.scale * p.th);
      cam.u = [-sy * sp, cy * sp, cp];
      cam.f = [-back[0], -back[1], -back[2]];
      cam.r = cross(cam.f, cam.u);
      cam.eye = p.target.map((v, i) => v + back[i] * dist);
      cam.th = p.th;
      cam.dist = dist;
      const span = RING * 1.7 + 30;
      cam.view = lookFrom(cam.eye, cam.r, cam.u, cam.f);
      cam.pv = mul(perspective(2 * Math.atan(p.th), W / H, Math.max(1, dist - span), dist + span), cam.view);
    }

    // ------------------------------------------------------------ drawing
    function useFaces(pr, mirrored) {
      gl.useProgram(pr.p);
      const at = (name, buf, size, type, norm, stride, off) => {
        if (pr.a[name] == null || pr.a[name] < 0) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(pr.a[name]);
        gl.vertexAttribPointer(pr.a[name], size, type, norm, stride, off);
      };
      at("aPos", G.faces, 3, gl.FLOAT, false, 32, 0);
      at("aNrm", G.faces, 3, gl.FLOAT, false, 32, 12);
      at("aTag", G.faces, 2, gl.FLOAT, false, 32, 24);
      at("aGlow", G.glowBuf, 4, gl.UNSIGNED_BYTE, true, 4, 0);
      at("aPool", G.pool, 3, gl.FLOAT, false, 12, 0);
      gl.uniformMatrix4fv(pr.u.uPV, false, cam.pv);
      gl.uniformMatrix4fv(pr.u.uView, false, cam.view);
      gl.uniform1fv(pr.u.uLift, lift);
      gl.uniform1fv(pr.u.uFade, fade);
      gl.uniform3f(pr.u.uCam, mirrored ? 1 : 0, GROUND, cam.dist);
    }
    function drawLines(strength, mirrored, hotG) {
      const L = G.line;
      gl.useProgram(L.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, G.lines);
      gl.enableVertexAttribArray(L.a.aPos);
      gl.vertexAttribPointer(L.a.aPos, 3, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(L.a.aGrp);
      gl.vertexAttribPointer(L.a.aGrp, 1, gl.FLOAT, false, 16, 12);
      gl.uniformMatrix4fv(L.u.uPV, false, cam.pv);
      gl.uniform1fv(L.u.uLift, lift);
      gl.uniform1fv(L.u.uFade, fade);
      gl.uniform1f(L.u.uHotG, hotG);
      gl.uniform2f(L.u.uFloor, mirrored ? 1 : 0, GROUND);
      gl.uniform4fv(L.u.uEdge, look.edge);
      gl.uniform4fv(L.u.uRing, look.ring);
      gl.uniform4f(L.u.uEdgeHot, look.hot[0], look.hot[1], look.hot[2], 1);
      gl.uniform2f(L.u.uLineK, strength, mirrored ? 1 : 0);
      gl.drawArrays(gl.LINES, 0, NL * 2);
    }
    function quadPass(pr, tex) {
      gl.useProgram(pr.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, G.quad);
      gl.enableVertexAttribArray(pr.a.aPos);
      gl.vertexAttribPointer(pr.a.aPos, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(pr.u.uTex, 0);
    }
    function draw() {
      if (lost || !G) return;
      camera();
      const hotG = pressed != null ? groupOf[pressed] : hotLevel != null ? groupOf[hotLevel] : -9;
      const lit = lightNow.some(l => l[3] > .01), mirror = look.mirror * fade[SITE];
      const glowPass = (mirrored, over, k) => {
        useFaces(G.glow, mirrored);
        gl.uniform3f(G.glow.u.uGlowK, look.glowK, over, k);
        gl.drawArrays(gl.TRIANGLES, 0, NV);
      };
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      let bloom = null;
      if (lit && look.bloom > 0) {                            // the light alone, drawn small, then blurred
        bloom = targets(Math.max(2, canvas.width >> 1), Math.max(2, canvas.height >> 1));
        gl.bindFramebuffer(gl.FRAMEBUFFER, bloom.t[0].fb);
        gl.viewport(0, 0, bloom.w, bloom.h);
        gl.clear(gl.COLOR_BUFFER_BIT);
        glowPass(false, 1, 1);
        gl.disable(gl.BLEND);
        for (const k of [1, 2.4]) for (const [src, dst, dx, dy] of [[0, 1, k, 0], [1, 0, 0, k]]) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, bloom.t[dst].fb);
          quadPass(G.blur, bloom.t[src].tex);
          gl.uniform2f(G.blur.u.uStep, dx / bloom.w, dy / bloom.h);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        gl.enable(gl.BLEND);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      if (mirror > .004) {                                    // the floor's reflection, under everything
        drawLines(mirror, true, -9);
        if (lit) glowPass(true, look.glowOver, mirror);
      }
      const S = G.smoke;                                      // the acrylic itself
      useFaces(S, false);
      gl.uniform4fv(S.u.uSmoke, look.smoke);
      gl.uniform4f(S.u.uHot, look.hot[0], look.hot[1], look.hot[2], hotG);
      gl.drawArrays(gl.TRIANGLES, 0, NV);

      gl.enable(gl.DEPTH_TEST);                               // which surfaces are nearest (pushed back a hair, so
      gl.depthMask(true);                                     // the edges sit on them)
      gl.colorMask(false, false, false, false);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1, 2);
      useFaces(G.depth, false);
      gl.drawArrays(gl.TRIANGLES, 0, NV);
      gl.colorMask(true, true, true, true);
      gl.depthMask(false);

      if (lit) { gl.disable(gl.DEPTH_TEST); glowPass(false, look.glowOver, 1); gl.enable(gl.DEPTH_TEST); }   // light shows through

      const F = G.surf;                                       // the studio in the nearest surfaces
      useFaces(F, false);
      gl.uniform4fv(F.u.uSpec, look.spec);
      gl.uniform4fv(F.u.uShade, look.shade);
      gl.uniform4f(F.u.uHot, look.hot[0], look.hot[1], look.hot[2], hotG);
      gl.uniform2f(F.u.uSurf, look.f0, cam.dist);
      gl.drawArrays(gl.TRIANGLES, 0, NV);
      gl.disable(gl.POLYGON_OFFSET_FILL);

      gl.disable(gl.DEPTH_TEST);                              // edges: all of them faintly, then the unhidden ones
      drawLines(look.hid, false, hotG);
      gl.enable(gl.DEPTH_TEST);
      drawLines(1, false, hotG);

      if (bloom) {
        gl.disable(gl.DEPTH_TEST);
        gl.blendFunc(gl.ONE, gl.ONE);
        quadPass(G.add, bloom.t[0].tex);
        gl.uniform1f(G.add.u.uGain, look.bloom);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.depthMask(true);
    }

    // ------------------------------------------------------------ light in the rooms
    function paint() {
      for (let r = 0; r < rooms.length; r++) {
        const c = lightNow[r], R8 = Math.round(c[0] * 255), G8 = Math.round(c[1] * 255), B8 = Math.round(c[2] * 255);
        for (const part of rooms[r]) {
          const a = Math.round(clamp(c[3] * part.k, 0, 1) * 255);
          for (let v = part.at, end = part.at + part.n; v < end; v++) { glow[v * 4] = R8; glow[v * 4 + 1] = G8; glow[v * 4 + 2] = B8; glow[v * 4 + 3] = a; }
        }
      }
      if (G && !lost) { gl.bindBuffer(gl.ARRAY_BUFFER, G.glowBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, glow); }
      dirty = true;
    }
    function lights(byRoom) {
      model.rooms.forEach((id, i) => {
        const t = byRoom[id] || [1, 1, 1, 0];
        lightTo[i] = [t[0], t[1], t[2], t[3]];
        if (lightNow[i][3] < .02 && t[3] > 0) lightNow[i] = [t[0], t[1], t[2], lightNow[i][3]];   // a light coming on starts in its own colour
      });
      lightsMoving = true; kick();
    }
    function stepLights(dt) {
      const k = 1 - Math.exp(-dt * 7);
      let far = 0;
      for (let i = 0; i < lightNow.length; i++) {
        const a = lightNow[i], b = lightTo[i];
        for (let j = 0; j < 4; j++) {
          if (j < 3 && b[3] <= 0) continue;                   // going dark keeps its colour on the way down
          a[j] += (b[j] - a[j]) * k;
          far = Math.max(far, Math.abs(b[j] - a[j]));
        }
      }
      if (far < .004) { lightsMoving = false; for (let i = 0; i < lightNow.length; i++) if (lightTo[i][3] > 0) lightNow[i] = lightTo[i].slice(); else lightNow[i][3] = 0; }
      paint();
    }

    // ------------------------------------------------------------ the loop: runs only while something is moving
    const quiet = matchMedia("(prefers-reduced-motion: reduce)");
    function frame(now) {
      raf = 0;
      if (!visible || lost) return;
      const dt = Math.min(.05, (now - last) / 1000 || 0);
      last = now;
      let moving = false, gentle = !dirty;                    // gentle: nothing but the slow sway is moving
      if (anim) {
        const t = clamp((now - anim.t0) / anim.ms, 0, 1);
        openness = lerp(anim.from, anim.to, t);
        dirty = moving = true;
        if (t >= 1) { const done = anim.done; anim = null; if (openness <= 0) openTo = null; if (done) done(); }
      }
      if (!openTo) {
        if (Math.abs(vel) > .02 && !drag) { orbit.yaw += vel * dt; vel *= Math.exp(-dt * 3.2); dirty = moving = true; }
        const idle = (now - touched) / 1000;
        if (!drag && !quiet.matches && idle > SWAY.after) {     // eases in, so it never jumps
          swayT += dt * Math.min(1, (idle - SWAY.after) / 2);
          sway = SWAY.amp * Math.sin(swayT * 2 * Math.PI / SWAY.period);
          dirty = moving = true;
        }
      }
      if (lightsMoving) { stepLights(dt); moving = true; }
      gentle = gentle && !anim && !lightsMoving && !drag && Math.abs(vel) <= .02;
      if (dirty && !(gentle && now - drawn < 30)) { dirty = false; drawn = now; draw(); }   // the sway needs only 30 a second
      if (moving) kick();
    }
    function kick() { if (!raf && visible && !lost) raf = requestAnimationFrame(frame); }
    function show(v) {
      if (v === visible) return;
      visible = v;
      if (v) { last = performance.now(); touched = last; resize(); dirty = true; kick(); }
      else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }
    function run(to, ms, done) {
      const d = Math.abs(to - openness);
      if (d < 1e-3 || !visible) { anim = null; openness = to; if (to <= 0) openTo = null; dirty = true; kick(); if (done) done(); return; }
      anim = { t0: performance.now(), ms: ms * d, from: openness, to, done };
      kick();
    }
    const settle = () => { orbit.yaw += sway; sway = 0; swayT = 0; vel = 0; };      // the pose it opens from is the one on screen
    const api = {
      resize, theme, lights, show,
      hot(level) { if (level !== hotLevel) { hotLevel = level; dirty = true; kick(); } },
      open(level, plan) { return new Promise(res => { settle(); openTo = { level, plan }; hotLevel = pressed = null; run(1, OPEN_MS, res); }); },
      close() { return new Promise(res => { touched = performance.now(); run(0, CLOSE_MS, res); }); },
      setOpen(level, plan) { settle(); anim = null; openTo = { level, plan }; openness = 1; dirty = true; kick(); },
      setClosed() { anim = null; openTo = null; openness = 0; dirty = true; kick(); },
      get busy() { return !!anim; },
      destroy() {                                             // site: unmount
        visible = false; lost = true;
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        ro.disconnect();
        removeEventListener("visibilitychange", onVisible);
        const lose = gl.getExtension("WEBGL_lose_context");
        if (lose) lose.loseContext();
      },
    };

    // ------------------------------------------------------------ touch: drag turns it, a tap picks a floor
    function pick(e) {
      const b = canvas.getBoundingClientRect();
      const x = ((e.clientX - b.left) / b.width * 2 - 1) * cam.th * (W / H), y = (1 - (e.clientY - b.top) / b.height * 2) * cam.th;
      const d = unit([cam.f[0] + cam.r[0] * x + cam.u[0] * y, cam.f[1] + cam.r[1] * x + cam.u[1] * y, cam.f[2] + cam.r[2] * x + cam.u[2] * y]);
      const o = cam.eye;
      let best = 1e9, hit = -1;
      for (let t = 0; t < NT; t++) {                          // every triangle against the ray: there are only a few thousand
        const i = t * 9;
        const e1 = [P[i + 3] - P[i], P[i + 4] - P[i + 1], P[i + 5] - P[i + 2]], e2 = [P[i + 6] - P[i], P[i + 7] - P[i + 1], P[i + 8] - P[i + 2]];
        const h = cross(d, e2), a = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
        if (a > -1e-9 && a < 1e-9) continue;
        const s = [o[0] - P[i], o[1] - P[i + 1], o[2] - P[i + 2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / a;
        if (u < 0 || u > 1) continue;
        const qv = cross(s, e1), v = (d[0] * qv[0] + d[1] * qv[1] + d[2] * qv[2]) / a;
        if (v < 0 || u + v > 1) continue;
        const dist = (e2[0] * qv[0] + e2[1] * qv[1] + e2[2] * qv[2]) / a;
        if (dist > 0 && dist < best) { best = dist; hit = t; }
      }
      if (hit < 0) return null;
      const g = TG[hit * 2 + 1];
      if (g === 0) {                                          // the chimney belongs to whichever floor it was touched at
        const z = o[2] + d[2] * best, upper = model.levels.filter(l => z >= l.z - .5).sort((a, b) => b.z - a.z)[0];
        return upper ? upper.level : model.levels[0].level;
      }
      return levelOf[g] != null ? levelOf[g] : levelOf[2];    // the roof is the upper floor's
    }
    const locked = () => !!openTo || !!anim;
    canvas.addEventListener("pointerdown", e => {
      if (locked() || (e.pointerType === "mouse" && e.button !== 0)) return;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* a pointer the browser no longer tracks */ }
      settle();
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: false, vx: 0, tl: performance.now() };
      pressed = pick(e);
      touched = performance.now();
      dirty = true; kick();
    });
    canvas.addEventListener("pointermove", e => {
      if (!drag || drag.id !== e.pointerId) {
        if (e.pointerType === "mouse" && !locked()) {         // a mouse shows which floor a click would open
          const l = pick(e);
          canvas.style.cursor = l == null ? "grab" : "pointer";
          if (opts.onHover) opts.onHover(l);
          api.hot(l);
        }
        return;
      }
      const now = performance.now(), dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 8) { drag.moved = true; pressed = null; canvas.style.cursor = "grabbing"; }
      if (drag.moved) {
        const k = 2.6 / Math.max(320, W);
        orbit.yaw -= dx * k;
        orbit.pitch = clamp(orbit.pitch + dy * k * .8, PITCH[0], PITCH[1]);
        drag.vx = lerp(drag.vx, -dx * k / Math.max(.001, (now - drag.tl) / 1000), .5);
      }
      drag.x = e.clientX; drag.y = e.clientY; drag.tl = now;
      touched = now;
      dirty = true; kick();
    });
    const release = e => {
      if (!drag || drag.id !== e.pointerId) return;
      const d = drag, now = performance.now();
      drag = null;
      touched = now;
      canvas.style.cursor = "";
      if (e.type === "pointerup" && !d.moved && now - d.t0 < 700) {
        const l = pressed != null ? pressed : pick(e);
        pressed = null;
        if (l != null && opts.onPick) opts.onPick(l);
      } else if (d.moved && now - d.tl < 80) vel = clamp(d.vx, -6, 6);
      pressed = null;
      dirty = true; kick();
    };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    canvas.addEventListener("pointerleave", e => { if (e.pointerType === "mouse" && !drag) { api.hot(null); if (opts.onHover) opts.onHover(null); } });
    canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); lost = true; });
    canvas.addEventListener("webglcontextrestored", () => { lost = false; try { initGL(); paint(); dirty = true; kick(); } catch (err) { lost = true; } });
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const onVisible = () => { if (!document.hidden) { last = performance.now(); dirty = true; kick(); } };
    addEventListener("visibilitychange", onVisible);

    try { initGL(); } catch (err) { console.warn("3D model unavailable:", err.message); return null; }
    theme();
    paint();
    return api;
  }

  return { create, rgbOf };
})();

export default FH3D;
