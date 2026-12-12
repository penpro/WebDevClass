// The Corvid House, simulated in the page.
//
// The model and the floor plans are the ones the Jarvis hub's wall screens
// show (house_model.json and house_map.json, written by the house's Blender
// exporter), drawn by the hub's own renderer (house3d.js). The lights and
// speakers are plain React state: tapping a switch here changes this page and
// nothing else. The only network requests are for the two JSON files, from
// this site.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import FH3D from './house3d.js';
import { initialDevices, SWATCHES, SCENES, rgbOfLight, cssRgb } from './corvid.js';
import { colors, fonts, fontSizes, radii } from '../../../theme.js';

const DATA = '/projects/jarvis/';

export default function CorvidHouseDemo() {
  const rootRef = useRef(null);
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const planBoxRef = useRef(null);
  const modelRef = useRef(null);
  const sceneRef = useRef({ timers: [], touched: new Set(), saved: null });

  const [near, setNear] = useState(false);              // scrolled close enough to load
  const [inView, setInView] = useState(false);          // on screen: draw the model
  const [map, setMap] = useState(null);
  const [solid, setSolid] = useState(null);
  const [failed, setFailed] = useState(false);
  const [has3d, setHas3d] = useState(false);
  const [view, setView] = useState('house');            // 'house' or a floor id
  const [planFloor, setPlanFloor] = useState('upper');  // the plan laid out under the model
  const [layer, setLayer] = useState('model');          // which layer shows
  const [room, setRoom] = useState(null);               // the room in the panel (hub room name)
  const [devices, setDevices] = useState(initialDevices);
  const [scene, setScene] = useState(null);
  const [stage, setStage] = useState({ w: 600, h: 440 });

  // ------------------------------------------------------------ load when near
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setNear(true); setInView(true); return; }
    const far = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); }, { rootMargin: '600px 0px' });
    const vis = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.05 });
    far.observe(el); vis.observe(el);
    return () => { far.disconnect(); vis.disconnect(); };
  }, []);

  useEffect(() => {
    if (!near || map) return;
    let gone = false;
    Promise.all([
      fetch(DATA + 'house_map.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status)))),
      fetch(DATA + 'house_model.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)
    ])
      .then(([m, s]) => { if (!gone) { setMap(m); setSolid(s); } })
      .catch(() => { if (!gone) setFailed(true); });
    return () => { gone = true; };
  }, [near, map]);

  // ------------------------------------------------------------ the stage's size, for fitting the plan
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setStage({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [map]);

  const floors = map ? map.floors : [];
  const floorById = useCallback((id) => floors.find((f) => f.id === id), [floors]);
  const floorOfRoom = useCallback(
    (hubRoom) => (floors.find((f) => f.rooms.some((r) => r.hub === hubRoom)) || {}).id || null,
    [floors]
  );

  // ------------------------------------------------------------ what every room shows, from the device states
  const roomState = useMemo(() => {
    const out = {};
    const by = {};
    for (const d of devices) (by[d.room] = by[d.room] || []).push(d);
    for (const f of floors) {
      for (const r of f.rooms) {
        const devs = (r.hub && by[r.hub]) || [];
        const lights = devs.filter((d) => d.kind === 'light');
        const lit = lights.filter((d) => d.on).sort((a, b) => b.brightness - a.brightness);
        const mains = lit.filter((d) => d.main);
        const bri = lit.length ? Math.max(...lit.map((d) => d.brightness)) : 0;
        const tints = [];
        for (const l of lit) {
          const c = cssRgb(rgbOfLight(l));
          if (!tints.some((t) => t[0] === c)) tints.push([c, l.brightness, rgbOfLight(l)]);
        }
        tints.splice(3);
        let shine = [1, 1, 1, 0];
        if (tints.length) {
          let R = 0, G = 0, B = 0, W = 0;
          for (const [, lv, rgb] of tints) { R += rgb[0] * lv; G += rgb[1] * lv; B += rgb[2] * lv; W += lv; }
          shine = [R / W / 255, G / W / 255, B / W / 255, 0.45 + (0.55 * bri) / 100];
        }
        out[r.id] = {
          live: devs.length > 0,
          lit: lit.length > 0,
          playing: devs.some((d) => d.kind === 'speaker' && d.playing),
          state: !lights.length ? '' : mains.length ? `${Math.max(...mains.map((d) => d.brightness))}%` : lit.length ? 'Accent' : 'Off',
          tints,
          bri,
          shine
        };
      }
    }
    return out;
  }, [devices, floors]);

  // ------------------------------------------------------------ the model
  useEffect(() => {
    if (!map || !solid || !solid.parts || !canvasRef.current) return;
    let m = null;
    try {
      m = FH3D.create(canvasRef.current, solid, {
        root: rootRef.current,
        onPick: (level) => {
          const f = map.floors.find((x) => x.level === level);
          if (f) goFloorRef.current(f.id);
        }
      });
    } catch (e) {
      m = null;
    }
    modelRef.current = m;
    setHas3d(!!m);
    if (!m) { setView('upper'); setPlanFloor('upper'); setLayer('plan'); }
    return () => { if (m) m.destroy(); modelRef.current = null; };
  }, [map, solid]);

  // Draw only while on screen. Leaving the model for a plan is handled where it happens (goFloor), because the
  // camera is still flying down onto the plan when the plan layer fades in.
  useEffect(() => {
    const m = modelRef.current;
    if (!m) return;
    if (!inView) m.show(false);
    else if (layer === 'model') m.show(true);
  }, [inView, layer, has3d]);

  useEffect(() => {
    const m = modelRef.current;
    if (!m) return;
    m.lights(Object.fromEntries(Object.entries(roomState).map(([id, s]) => [id, s.shine])));
  }, [roomState, has3d]);

  // ------------------------------------------------------------ moving between the house and its floors
  const fitPlan = useMemo(() => {
    if (!map) return { w: 0, h: 0 };
    const ratio = map.view[2] / map.view[3];
    const w = Math.max(140, Math.min(stage.w - 28, (stage.h - 44) * ratio));
    return { w, h: w / ratio };
  }, [map, stage]);

  const planAt = useCallback(() => {
    const c = canvasRef.current, b = planBoxRef.current;
    if (!c || !b || !map) return null;
    const cr = c.getBoundingClientRect(), br = b.getBoundingClientRect();
    return { view: map.view, box: { left: br.left - cr.left, top: br.top - cr.top, width: br.width, height: br.height } };
  }, [map]);

  const afterLayout = (fn) => requestAnimationFrame(() => requestAnimationFrame(fn));

  const goFloor = useCallback((id) => {
    const m = modelRef.current;
    const f = floorById(id);
    if (!f) return;
    setRoom((r) => (r && floorOfRoom(r) === id ? r : null));
    if (m && view === 'house' && layer === 'model') {
      setPlanFloor(id);
      setView(id);
      afterLayout(() => {
        const p = planAt();
        if (!p) { setLayer('plan'); return; }
        m.open(f.level, p).then(() => m.show(false));
        setTimeout(() => setLayer('plan'), 600);
      });
    } else {
      setPlanFloor(id);
      setView(id);
      setLayer('plan');
      if (m) afterLayout(() => { const p = planAt(); if (p) m.setOpen(f.level, p); m.show(false); });
    }
  }, [floorById, floorOfRoom, view, layer, planAt]);
  const goFloorRef = useRef(goFloor);
  goFloorRef.current = goFloor;

  const goHouse = useCallback(() => {
    const m = modelRef.current;
    if (!m) return;
    const f = floorById(planFloor);
    m.show(true);
    const p = planAt();
    if (f && p) m.setOpen(f.level, p);
    setLayer('model');
    setView('house');
    setRoom(null);
    m.close();
  }, [floorById, planFloor, planAt]);

  const openRoom = useCallback((hubRoom) => {
    const f = floorOfRoom(hubRoom);
    if (f && view !== f) goFloor(f);
    setRoom(hubRoom);
  }, [floorOfRoom, view, goFloor]);

  // site: when the panel is stacked under the stage (phones), a room tapped on the plan would open its controls
  // below the fold, so bring them up. Only when they are low on screen; the site's sticky header is allowed for.
  const panelRef = useRef(null);
  const [reveal, setReveal] = useState(0);
  const pickOnPlan = useCallback((hubRoom) => { setRoom(hubRoom); setReveal((n) => n + 1); }, []);
  useEffect(() => {
    const el = panelRef.current;
    if (!reveal || !el || !window.matchMedia('(max-width: 900px)').matches) return;
    const top = el.getBoundingClientRect().top;
    if (top < window.innerHeight * 0.55) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollBy({ top: top - 84, behavior: smooth ? 'smooth' : 'auto' });
  }, [reveal]);

  // ------------------------------------------------------------ changing lights (in this page only)
  const change = useCallback((pred, patch) => {
    const s = sceneRef.current;
    setDevices((list) => list.map((d) => {
      if (!pred(d)) return d;
      if (s.saved) s.touched.add(d.key);                  // a hand during a scene: the scene will not put it back
      return { ...d, ...(typeof patch === 'function' ? patch(d) : patch) };
    }));
  }, []);

  // ------------------------------------------------------------ scenes
  const stopScene = useCallback((restore) => {
    const s = sceneRef.current;
    s.timers.forEach(clearTimeout);
    s.timers = [];
    if (restore && s.saved) {
      const saved = s.saved, touched = s.touched;
      setDevices((list) => list.map((d) => (touched.has(d.key) ? d : saved.find((x) => x.key === d.key) || d)));
    }
    s.saved = null;
    s.touched = new Set();
    setScene(null);
  }, []);

  const runScene = useCallback((sc) => {
    stopScene(true);
    const s = sceneRef.current;
    setDevices((list) => { s.saved = list.map((d) => ({ ...d })); return list; });
    s.touched = new Set();
    setScene(sc.id);
    const set = (rm, on) => setDevices((list) => list.map((d) => (d.room === rm && d.kind === 'light' && !s.touched.has(d.key)
      ? { ...d, on, ...(on ? { color: sc.color, kelvin: null, brightness: 100 } : {}) } : d)));
    for (let k = 0; k < sc.repeat; k++) {
      sc.rooms.forEach((rm, i) => {
        const at = (k * sc.cycle + i * sc.step) * 1000;
        s.timers.push(setTimeout(() => set(rm, true), at));
        s.timers.push(setTimeout(() => set(rm, false), at + sc.hold * 1000));
      });
    }
    s.timers.push(setTimeout(() => stopScene(true), (sc.repeat * sc.cycle + 0.3) * 1000));
    // the scene walks one floor: show that floor
    const f = floorOfRoom(sc.rooms[0]);
    if (f && !has3d) goFloor(f);
  }, [stopScene, floorOfRoom, has3d, goFloor]);

  useEffect(() => () => sceneRef.current.timers.forEach(clearTimeout), []);

  // ------------------------------------------------------------ render
  const finish = {
    '--m-smoke': '#121821', '--m-smoke-a': '.2', '--m-edge': '#dce8ff', '--m-edge-a': '.78', '--m-edge-hid': '.045',
    '--m-spec': '#cfe0ff', '--m-spec-k': '1.3', '--m-f0': '.06', '--m-shade': '#000000', '--m-shade-k': '0',
    '--m-glow-k': '1', '--m-glow-over': '.9', '--m-mirror': '.16', '--m-bloom': '.36',
    '--m-ring': '#a9b9d1', '--m-ring-a': '.5', '--accent': colors.accent
  };
  const curFloor = floorById(planFloor);
  const roomDevices = room ? devices.filter((d) => d.room === room) : [];

  return (
    <div ref={rootRef} className="jv-demo" style={finish}>
      <style>{DEMO_CSS}</style>

      <div className="jv-bar">
        <div className="jv-tabs" role="tablist" aria-label="Which part of the house">
          {has3d && (
            <button
              type="button"
              role="tab"
              aria-selected={view === 'house'}
              className={`jv-tab ${view === 'house' ? 'sel' : ''}`}
              onClick={goHouse}
            >
              House
            </button>
          )}
          {floors.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={view === f.id}
              className={`jv-tab ${view === f.id ? 'sel' : ''}`}
              onClick={() => goFloor(f.id)}
              onPointerEnter={() => { if (view === 'house' && modelRef.current) modelRef.current.hot(f.level); }}
              onPointerLeave={() => { if (modelRef.current) modelRef.current.hot(null); }}
            >
              {f.name} floor
            </button>
          ))}
        </div>
        <div className="jv-scenes">
          {SCENES.map((sc) => (
            <button
              key={sc.id}
              type="button"
              className={`jv-chip ${scene === sc.id ? 'sel' : ''}`}
              title={sc.about}
              onClick={() => (scene === sc.id ? stopScene(true) : runScene(sc))}
            >
              <span className="jv-dot" style={{ background: `#${sc.color}` }} />
              {scene === sc.id ? `Stop ${sc.name}` : sc.name}
            </button>
          ))}
        </div>
      </div>

      <div className="jv-body">
        <div ref={stageRef} className="jv-stage">
          {!map && (
            <div className="jv-wait">{failed ? 'The model could not be loaded.' : 'Loading the house…'}</div>
          )}
          <div className={`jv-layer ${layer === 'model' && has3d ? 'show' : ''}`} aria-hidden={layer !== 'model'}>
            <canvas
              ref={canvasRef}
              className="jv-canvas"
              aria-label="3D model of the Corvid House. Drag sideways to turn it; tap a floor to open its plan."
            />
            {has3d && (
              <div className="jv-hint">Drag to turn<i />Tap a floor</div>
            )}
          </div>
          {map && curFloor && (
            <div className={`jv-layer jv-planlayer ${layer === 'plan' ? 'show' : ''}`} aria-hidden={layer !== 'plan'}>
              <Plan
                key={curFloor.id}
                map={map}
                floor={curFloor}
                size={fitPlan}
                boxRef={planBoxRef}
                roomState={roomState}
                selected={room}
                onPick={(r) => pickOnPlan(r.hub)}
              />
            </div>
          )}
          <div className="jv-sim">Simulated · nothing here reaches a real house</div>
        </div>

        <aside ref={panelRef} className="jv-panel" aria-label="Room controls (simulated)">
          {room ? (
            <RoomPanel
              room={room}
              devices={roomDevices}
              change={change}
              onClose={() => setRoom(null)}
            />
          ) : (
            <RoomList floors={floors} roomState={roomState} onOpen={openRoom} />
          )}
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- one floor's plan, drawn as the hub draws it
function Plan({ map, floor, size, boxRef, roomState, selected, onPick }) {
  const [vx, vy, vw, vh] = map.view;
  const uid = `jv-${floor.id}`;
  const px = size.w / vw;                                   // pixels per foot
  const at = (x, y) => ({ left: `${(((x - vx) / vw) * 100).toFixed(3)}%`, top: `${(((y - vy) / vh) * 100).toFixed(3)}%` });
  const fs = Math.min(13.5, Math.max(9.5, px * 1.25));     // site: 9.5 floor keeps phone labels readable

  return (
    <div ref={boxRef} className="jv-planbox" style={{ width: size.w, height: size.h }}>
      <svg viewBox={map.view.join(' ')} className="jv-plan" role="img" aria-label={`${floor.name} floor plan`}>
        <defs>
          <filter id={`${uid}-blur`} x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="1.7" />
          </filter>
          <pattern id={`${uid}-planks`} width="0.46" height="0.46" patternUnits="userSpaceOnUse">
            <path d="M0,0.23H0.46" className="planks" />
          </pattern>
          {floor.rooms.map((r) => {
            const st = roomState[r.id] || { tints: [] };
            const wide = r.box[2] >= r.box[3], n = st.tints.length;
            return [0, 1, 2].map((i) => {
              const t = st.tints[i];
              const along = (i + 1) / (n + 1);
              return (
                <radialGradient
                  key={`${r.id}-${i}`}
                  id={`${uid}-pool-${r.id}-${i}`}
                  cx={t ? (wide ? along : 0.5) : 0.5}
                  cy={t ? (wide ? 0.5 : along) : 0.5}
                  r={n === 1 ? 0.8 : 0.62}
                >
                  <stop offset="0" style={{ stopColor: t ? t[0] : 'transparent', stopOpacity: t ? (0.2 + (0.6 * t[1]) / 100).toFixed(2) : 0 }} />
                  <stop offset="1" style={{ stopColor: t ? t[0] : 'transparent', stopOpacity: t ? (0.03 + (0.09 * t[1]) / 100).toFixed(2) : 0 }} />
                </radialGradient>
              );
            });
          })}
        </defs>
        <g>
          {floor.decks.map((d, i) => (
            <g key={i}>
              <path d={d.path} className={`deck ${d.kind}`} />
              {d.kind === 'wood' && <path d={d.path} fill={`url(#${uid}-planks)`} stroke="none" />}
            </g>
          ))}
        </g>
        <path d={floor.plate} className="plate" />
        <g filter={`url(#${uid}-blur)`}>
          {floor.rooms.map((r) => {
            const st = roomState[r.id];
            const on = st && st.tints.length;
            return (
              <path
                key={r.id}
                d={r.path}
                className="glow"
                style={{ fill: on ? st.tints[0][0] : 'transparent', opacity: on ? `calc(var(--plan-glow) * ${(0.35 + (0.65 * st.bri) / 100).toFixed(2)})` : 0 }}
              />
            );
          })}
        </g>
        <g>
          {floor.rooms.map((r) => {
            const st = roomState[r.id] || {};
            const cls = `room${r.outdoor ? ' outdoor' : ''}${st.live ? ' live' : ''}${selected && r.hub === selected ? ' sel' : ''}`;
            return st.live ? (
              <path
                key={r.id}
                d={r.path}
                className={cls}
                tabIndex={0}
                role="button"
                aria-label={`${r.name}: ${st.state || 'no lights'}`}
                onClick={() => onPick(r)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(r); } }}
              />
            ) : (
              <path key={r.id} d={r.path} className={cls} />
            );
          })}
        </g>
        <g>
          {floor.rooms.map((r) => [0, 1, 2].map((i) => (
            <path key={`${r.id}-${i}`} d={r.path} className="pool" fill={`url(#${uid}-pool-${r.id}-${i})`} />
          )))}
        </g>
        <g>
          {floor.fixtures.map((x, i) => <path key={i} d={x.path} className={`fixture ${x.kind}`} />)}
          <path d={floor.stairs.treads} className="tread" />
          <path d={floor.stairs.outline} className="tread" />
          <path d={floor.stairs.arrow} className="arrow" />
          <path d={floor.low_walls} className="low" />
        </g>
        <path d={floor.walls} className="walls" />
        <g className="glass">
          {floor.glass.map((g, i) => (
            <g key={i}>
              <rect x={g.rect[0]} y={g.rect[1]} width={g.rect[2]} height={g.rect[3]} />
              <path d={g.line} />
            </g>
          ))}
        </g>
        <g className="doors">
          {floor.doors.map((d, i) => (
            <g key={i}>
              <path d={d.leaf} className="leaf" />
              {d.arc ? <path d={d.arc} className="swing" /> : null}
            </g>
          ))}
        </g>
      </svg>
      <div className="jv-plabels" style={{ '--fs': `${fs}px` }}>
        {floor.rooms.map((r) => {
          const st = roomState[r.id] || {};
          const bw = r.box[2] * px, bh = r.box[3] * px;
          if (bw < 38 || bh < 20) return null;
          const cls = `jv-plabel${st.live ? ' live' : ''}${st.lit ? ' lit' : ''}${st.playing ? ' playing' : ''}`;
          return (
            <div key={r.id} className={cls} style={at(r.box[0] + r.box[2] / 2, r.box[1] + r.box[3] / 2)}>
              <b>{r.name}</b>
              {!(bh < 38 || bw < 46) && st.state ? (
                <span className="st">
                  {st.playing && <span className="eq"><i /><i /><i /></span>}
                  {st.state}
                </span>
              ) : null}
            </div>
          );
        })}
        <div className="jv-plabel note" style={at(floor.stairs.at[0], floor.stairs.at[1] - 2.3)}>
          <b>{floor.stairs.label}</b>
        </div>
        <div className="jv-compass">N</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the room panel
function RoomPanel({ room, devices, change, onClose }) {
  const lights = devices.filter((d) => d.kind === 'light');
  const speakers = devices.filter((d) => d.kind === 'speaker');
  const mains = lights.filter((d) => d.main);
  const group = mains.length ? mains : lights;
  const anyOn = group.some((d) => d.on);
  return (
    <div className="jv-room">
      <div className="jv-roomhead">
        <h4>{room}</h4>
        <button type="button" className="jv-x" onClick={onClose} aria-label="Close the room">×</button>
      </div>
      {lights.length > 0 && (
        <button
          type="button"
          className={`jv-master ${anyOn ? 'on' : ''}`}
          aria-pressed={anyOn}
          onClick={() => { const keys = new Set(group.map((d) => d.key)); change((d) => keys.has(d.key), { on: !anyOn }); }}
        >
          <span>Lights</span>
          <span className="jv-switch" aria-hidden="true"><i /></span>
        </button>
      )}
      {lights.map((d) => (
        <div key={d.key} className={`jv-light ${d.on ? 'on' : ''}`}>
          <div className="jv-row">
            <button
              type="button"
              className="jv-toggle"
              aria-pressed={d.on}
              aria-label={`${d.name} ${d.on ? 'on' : 'off'}`}
              onClick={() => change((x) => x.key === d.key, { on: !d.on })}
              style={{ '--c': cssRgb(rgbOfLight(d)) }}
            >
              <span className="jv-bulb" />
            </button>
            <div className="jv-name">
              {d.name}
              <small>{d.main ? '' : 'Accent · '}{d.on ? `${d.brightness}%` : 'Off'}</small>
            </div>
          </div>
          <input
            type="range"
            min="1"
            max="100"
            value={d.brightness}
            aria-label={`${d.name} brightness`}
            onChange={(e) => change((x) => x.key === d.key, { brightness: +e.target.value, on: true })}
          />
          <div className="jv-swatches">
            {SWATCHES.map((s) => {
              const sel = s.color ? d.color === s.color : !d.color && d.kelvin === s.kelvin;
              const swatch = cssRgb(rgbOfLight({ color: s.color || null, kelvin: s.kelvin || null }));
              return (
                <button
                  key={s.label}
                  type="button"
                  className={`jv-sw ${sel ? 'sel' : ''}`}
                  title={s.label}
                  aria-label={`${d.name}: ${s.label}`}
                  style={{ background: swatch }}
                  onClick={() => change((x) => x.key === d.key, { on: true, color: s.color || null, kelvin: s.kelvin || null })}
                />
              );
            })}
          </div>
        </div>
      ))}
      {speakers.map((s) => (
        <div key={s.key} className="jv-speaker">
          <div className="jv-row">
            <button
              type="button"
              className="jv-play"
              aria-label={s.playing ? `Pause ${s.name}` : `Play ${s.name}`}
              onClick={() => change((x) => x.key === s.key, { playing: !s.playing })}
            >
              {s.playing ? '❚❚' : '▶'}
            </button>
            <div className="jv-name">
              {s.name}
              <small>{s.playing ? `Playing ${s.favorite}` : `Paused · ${s.favorite}`}</small>
            </div>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            value={s.volume}
            aria-label={`${s.name} volume`}
            onChange={(e) => change((x) => x.key === s.key, { volume: +e.target.value })}
          />
        </div>
      ))}
      <p className="jv-note">
        On the real wall screen this is the room&apos;s own page. Here it is
        state in your browser: reload and it starts over.
      </p>
    </div>
  );
}

function RoomList({ floors, roomState, onOpen }) {
  return (
    <div className="jv-list">
      <h4>Rooms</h4>
      <p className="jv-note" style={{ marginTop: 0 }}>
        Tap a floor of the model, then a room. Or pick one here.
      </p>
      {floors.map((f) => (
        <div key={f.id}>
          <div className="jv-floorname">{f.name} floor</div>
          <div className="jv-roomchips">
            {f.rooms.filter((r) => (roomState[r.id] || {}).live).map((r) => {
              const st = roomState[r.id];
              const c = st.tints.length ? st.tints[0][0] : null;
              return (
                <button key={r.id} type="button" className="jv-chip" onClick={() => onOpen(r.hub)}>
                  <span className="jv-dot" style={{ background: c || 'transparent', borderColor: c ? 'transparent' : undefined }} />
                  {r.name}
                  <small>{st.state}</small>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- styles (scoped by the jv- prefix)
const DEMO_CSS = `
.jv-demo {
  --plan-plate: #0d0626; --plan-room: #150b30; --plan-live: #1d1142; --plan-wall: #4a3a85;
  --plan-line: rgba(236, 254, 255, .2); --plan-deck: #0f0829; --plan-ink: rgba(236, 254, 255, .55);
  --plan-glow: .36; --plan-shadow: 0 26px 46px rgba(0, 0, 0, .55);
  --text: ${colors.text}; --muted: ${colors.textSecondary}; --faint: ${colors.textMuted};
  --bg: ${colors.bg}; --line: ${colors.border};
  font-family: ${fonts.body};
  color: var(--text);
  background: radial-gradient(120% 90% at 50% 0%, #120a33 0%, ${colors.bg} 70%);
  border: 1px solid ${colors.border};
  border-radius: ${radii.lg};
  overflow: hidden;
}
.jv-bar { display: flex; flex-wrap: wrap; gap: 10px; justify-content: space-between; align-items: center;
  padding: 12px 14px; border-bottom: 1px solid ${colors.borderSubtle}; }
.jv-tabs, .jv-scenes { display: flex; flex-wrap: wrap; gap: 6px; }
.jv-tab, .jv-chip { font-family: ${fonts.mono}; font-size: ${fontSizes.xs}; letter-spacing: .04em; color: var(--muted);
  background: ${colors.bgSoft}; border: 1px solid ${colors.border}; border-radius: ${radii.full}; min-height: 36px;
  padding: 0 14px; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; }
.jv-tab:hover, .jv-chip:hover { color: var(--text); border-color: ${colors.borderAccent}; }
.jv-tab.sel { color: ${colors.textOnAccent}; background: ${colors.accent}; border-color: ${colors.accent}; }
.jv-chip.sel { color: var(--text); border-color: ${colors.accent}; box-shadow: 0 0 0 1px ${colors.accent} inset; }
.jv-chip small { color: var(--faint); font-size: 0.68rem; }
.jv-dot { width: 10px; height: 10px; border-radius: 50%; flex: none; border: 1px solid ${colors.border}; }
.jv-body { display: grid; grid-template-columns: minmax(0, 1fr) 300px; }
.jv-stage { position: relative; height: clamp(360px, 62vh, 560px); }
.jv-wait { position: absolute; inset: 0; display: grid; place-items: center; color: var(--faint);
  font-family: ${fonts.mono}; font-size: ${fontSizes.sm}; }
.jv-layer { position: absolute; inset: 0; opacity: 0; pointer-events: none; transition: opacity .3s ease; }
.jv-layer.show { opacity: 1; pointer-events: auto; }
.jv-canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: pan-y; cursor: grab; outline: none;
  -webkit-tap-highlight-color: transparent; user-select: none; }
.jv-hint { position: absolute; left: 0; right: 0; bottom: 34px; text-align: center; pointer-events: none; font-size: 10.5px;
  font-weight: 600; letter-spacing: .18em; text-transform: uppercase; color: var(--faint); }
.jv-hint i { display: inline-block; width: 3px; height: 3px; border-radius: 50%; background: currentColor; margin: 0 .9em;
  vertical-align: middle; }
.jv-sim { position: absolute; left: 0; right: 0; bottom: 10px; text-align: center; pointer-events: none;
  font-family: ${fonts.mono}; font-size: 10.5px; letter-spacing: .14em; text-transform: uppercase; color: ${colors.magenta}; opacity: .85; }
@media (max-width: 520px) {
  .jv-sim { font-size: 9px; letter-spacing: .04em; white-space: nowrap; }
  .jv-hint { font-size: 9.5px; letter-spacing: .12em; }
}
.jv-planlayer { display: flex; align-items: center; justify-content: center; padding-bottom: 30px; }
.jv-planbox { position: relative; flex: none; }
.jv-plan { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; filter: drop-shadow(var(--plan-shadow)); }
.jv-plan .plate { fill: var(--plan-plate); }
.jv-plan .deck { fill: var(--plan-deck); stroke: var(--plan-line); stroke-width: .06; }
.jv-plan .deck.apron { fill: none; stroke-dasharray: .5 .4; }
.jv-plan .deck.post { fill: var(--plan-wall); stroke: none; }
.jv-plan .planks { stroke: var(--plan-line); stroke-width: .05; opacity: .7; }
.jv-plan .room { fill: var(--plan-room); stroke: transparent; stroke-width: .16; transition: fill .4s, stroke .25s; outline: none; }
.jv-plan .room.outdoor { fill: transparent; }
.jv-plan .room.live { fill: var(--plan-live); cursor: pointer; }
.jv-plan .room.live.outdoor { fill: color-mix(in srgb, var(--plan-live) 55%, transparent); }
.jv-plan .room.sel, .jv-plan .room.live:focus-visible { stroke: ${colors.accent}; }
@media (hover: hover) { .jv-plan .room.live:hover { stroke: color-mix(in srgb, ${colors.accent} 55%, transparent); } }
.jv-plan .pool { pointer-events: none; }
.jv-plan stop { transition: stop-color .55s ease, stop-opacity .55s ease; }
.jv-plan .glow { pointer-events: none; transition: opacity .7s ease, fill .55s ease; }
.jv-plan .walls { fill: var(--plan-wall); fill-rule: evenodd; pointer-events: none; }
.jv-plan .low { fill: none; stroke: var(--plan-wall); stroke-width: .09; pointer-events: none; }
.jv-plan .fixture { fill: none; stroke: var(--plan-line); stroke-width: .06; pointer-events: none; }
.jv-plan .fixture.appliance { fill: var(--plan-line); stroke: none; opacity: .55; }
.jv-plan .fixture.masonry { fill: var(--plan-wall); stroke: none; opacity: .8; }
.jv-plan .tread { fill: none; stroke: var(--plan-line); stroke-width: .05; pointer-events: none; }
.jv-plan .arrow { fill: none; stroke: var(--plan-ink); stroke-width: .08; stroke-linecap: round; stroke-linejoin: round; pointer-events: none; }
.jv-plan .glass rect { fill: var(--bg); stroke: var(--plan-line); stroke-width: .05; }
.jv-plan .glass path { fill: none; stroke: color-mix(in srgb, ${colors.accent} 70%, var(--text)); stroke-width: .09; opacity: .8; }
.jv-plan .glass, .jv-plan .doors { pointer-events: none; }
.jv-plan .leaf { fill: none; stroke: var(--plan-ink); stroke-width: .11; stroke-linecap: round; }
.jv-plan .swing { fill: none; stroke: var(--plan-line); stroke-width: .05; stroke-dasharray: .28 .22; }
.jv-plabels { position: absolute; inset: 0; pointer-events: none; }
.jv-plabel { position: absolute; transform: translate(-50%, -50%); text-align: center; line-height: 1.25; white-space: nowrap;
  font-size: var(--fs, 11px); }
.jv-plabel b { display: block; font-weight: 600; letter-spacing: .15em; text-transform: uppercase; color: var(--faint);
  font-size: .92em; transition: color .4s; }
.jv-plabel .st { display: block; margin-top: 2px; font-size: 1.12em; color: var(--muted); font-variant-numeric: tabular-nums; }
.jv-plabel.live b { color: color-mix(in srgb, var(--text) 82%, transparent); }
.jv-plabel.lit b, .jv-plabel.lit .st { color: var(--text); }
.jv-plabel.note b { font-weight: 500; letter-spacing: .12em; font-size: .78em; }
.jv-plabel .eq { display: inline-flex; height: .8em; margin-right: .45em; gap: .14em; align-items: flex-end; vertical-align: -.02em; }
.jv-plabel .eq i { width: .16em; background: currentColor; border-radius: .1em; transform-origin: bottom;
  animation: jv-eq 1.1s ease-in-out infinite; }
.jv-plabel .eq i:nth-child(1) { height: 55%; } .jv-plabel .eq i:nth-child(2) { height: 100%; animation-delay: -.4s; }
.jv-plabel .eq i:nth-child(3) { height: 70%; animation-delay: -.75s; }
@keyframes jv-eq { 0%, 100% { transform: scaleY(.45); } 50% { transform: scaleY(1); } }
.jv-compass { position: absolute; top: 0; right: 0; width: 26px; text-align: center; color: var(--faint); font-size: 10px;
  font-weight: 600; letter-spacing: .1em; line-height: 1; }
.jv-compass::after { content: ""; display: block; width: 1px; height: 16px; margin: 4px auto 0; background: currentColor; }
.jv-panel { border-left: 1px solid ${colors.borderSubtle}; padding: 14px; background: rgba(7, 2, 26, .55);
  max-height: clamp(360px, 62vh, 560px); overflow-y: auto; }
.jv-panel h4 { margin: 0; font-family: ${fonts.heading}; font-size: ${fontSizes.lg}; text-transform: capitalize; }
.jv-roomhead { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.jv-x { background: none; border: 1px solid ${colors.border}; color: var(--muted); border-radius: 50%; width: 32px; height: 32px;
  cursor: pointer; font-size: 18px; line-height: 1; }
.jv-master { width: 100%; display: flex; align-items: center; justify-content: space-between; min-height: 44px; padding: 0 14px;
  border-radius: ${radii.md}; border: 1px solid ${colors.border}; background: ${colors.bgSoft}; color: var(--text);
  font-family: ${fonts.body}; font-size: ${fontSizes.base}; font-weight: 600; cursor: pointer; margin-bottom: 10px; }
.jv-switch { width: 40px; height: 22px; border-radius: 11px; background: ${colors.border}; position: relative; transition: background .2s; }
.jv-switch i { position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: var(--muted);
  transition: transform .2s, background .2s; }
.jv-master.on .jv-switch { background: ${colors.accentMuted}; box-shadow: 0 0 0 1px ${colors.accent} inset; }
.jv-master.on .jv-switch i { transform: translateX(18px); background: ${colors.accent}; }
.jv-light, .jv-speaker { border: 1px solid ${colors.borderSubtle}; border-radius: ${radii.md}; padding: 10px; margin-bottom: 8px;
  background: rgba(21, 11, 48, .5); }
.jv-row { display: flex; align-items: center; gap: 10px; }
.jv-name { font-size: ${fontSizes.sm}; font-weight: 600; line-height: 1.3; }
.jv-name small { display: block; font-weight: 400; color: var(--faint); font-family: ${fonts.mono}; font-size: .7rem; }
.jv-toggle, .jv-play { width: 40px; height: 40px; flex: none; border-radius: 50%; border: 1px solid ${colors.border};
  background: ${colors.bgSoft}; cursor: pointer; display: grid; place-items: center; color: var(--text); font-size: 12px; }
.jv-bulb { width: 14px; height: 14px; border-radius: 50%; background: ${colors.border}; transition: background .3s, box-shadow .3s; }
.jv-light.on .jv-bulb { background: var(--c); box-shadow: 0 0 12px var(--c); }
.jv-demo input[type=range] { width: 100%; margin: 10px 0 6px; accent-color: ${colors.accent}; }
.jv-swatches { display: flex; flex-wrap: wrap; gap: 6px; }
.jv-sw { width: 24px; height: 24px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; padding: 0;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, .12) inset; }
.jv-sw.sel { border-color: var(--text); }
.jv-note { color: var(--faint); font-size: .78rem; line-height: 1.5; margin: 10px 0 0; }
.jv-floorname { font-family: ${fonts.mono}; font-size: .68rem; letter-spacing: .14em; text-transform: uppercase;
  color: ${colors.cyan}; margin: 14px 0 6px; }
.jv-roomchips { display: flex; flex-wrap: wrap; gap: 6px; }
.jv-roomchips .jv-chip { text-transform: none; }
@media (max-width: 900px) {
  .jv-body { grid-template-columns: 1fr; }
  .jv-stage { height: clamp(320px, 56vh, 460px); }
  .jv-panel { border-left: 0; border-top: 1px solid ${colors.borderSubtle}; max-height: none; }
}
@media (prefers-reduced-motion: reduce) {
  .jv-layer, .jv-plan stop, .jv-plan .glow, .jv-plan .room { transition: none; }
  .jv-plabel .eq i { animation: none; }
}
`;
