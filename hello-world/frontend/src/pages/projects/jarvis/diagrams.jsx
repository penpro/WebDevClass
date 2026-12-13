// The three Jarvis diagrams, drawn as SVG with real text (and an HTML stack
// for phone widths, where a wide drawing would shrink its text past reading).
// Every label is taken from the project's own READMEs; numbers are measured
// ones. No addresses, ports or device ids appear in them on purpose.

import { colors, fonts } from '../../../theme.js';

const C = {
  box: '#120a2e',
  boxHi: '#1a0f40',
  edge: colors.border,
  edgeHi: colors.borderAccent,
  text: colors.text,
  sub: colors.textSecondary,
  faint: colors.textMuted,
  teal: colors.accent,
  cyan: colors.cyan,
  magenta: colors.magenta,
  amber: colors.warning,
  red: colors.danger,
  grey: '#8a93ab'
};

const T = {
  title: { fontFamily: fonts.heading, fontSize: 15, fontWeight: 700, fill: C.text },
  sub: { fontFamily: fonts.body, fontSize: 12, fill: C.sub },
  mono: { fontFamily: fonts.mono, fontSize: 11, fill: C.faint },
  label: { fontFamily: fonts.mono, fontSize: 11, fill: C.cyan }
};

function Defs({ id }) {
  return (
    <defs>
      {[['t', C.teal], ['c', C.cyan], ['m', C.magenta], ['g', C.grey]].map(([k, col]) => (
        <marker key={k} id={`${id}-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill={col} />
        </marker>
      ))}
    </defs>
  );
}

function Box({ x, y, w, h, title, lines = [], tone = 'teal', hi = false }) {
  const stroke = { teal: C.edgeHi, cyan: 'rgba(34,211,238,.45)', magenta: 'rgba(192,132,252,.5)', grey: C.edge }[tone];
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="10" fill={hi ? C.boxHi : C.box} stroke={stroke} strokeWidth={hi ? 1.5 : 1} />
      <text x={x + 14} y={y + 24} style={T.title}>{title}</text>
      {lines.map((l, i) => (
        <text key={i} x={x + 14} y={y + 44 + i * 17} style={T.sub}>{l}</text>
      ))}
    </g>
  );
}

function Wire({ d, color = C.teal, marker = 't', id, dashed, both }) {
  return (
    <path
      d={d}
      fill="none"
      stroke={color}
      strokeWidth="1.6"
      strokeDasharray={dashed ? '5 5' : undefined}
      markerEnd={`url(#${id}-${marker})`}
      markerStart={both ? `url(#${id}-${marker})` : undefined}
    />
  );
}

const Label = ({ x, y, children, anchor = 'start', color }) => (
  <text x={x} y={y} textAnchor={anchor} style={{ ...T.label, fill: color || C.cyan }}>{children}</text>
);

// A stacked version for narrow screens: cards with the link between them.
function Stack({ items }) {
  return (
    <ol className="jvd-stack">
      {items.map((it, i) => (
        <li key={i}>
          {it.link && <div className="jvd-link"><span>↓</span>{it.link}</div>}
          <div className={`jvd-card ${it.tone || ''}`}>
            <strong>{it.title}</strong>
            {it.lines.map((l, j) => <span key={j}>{l}</span>)}
          </div>
        </li>
      ))}
    </ol>
  );
}

const FIG_CSS = `
.jvd-fig { margin: 0; }
.jvd-wide { display: block; width: 100%; height: auto; }
.jvd-narrow { display: none; }
.jvd-cap { margin-top: 12px; font-size: 0.85rem; color: ${colors.textMuted}; line-height: 1.55; }
.jvd-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
.jvd-scroll svg { min-width: 760px; }
.jvd-stack { list-style: none; margin: 0; padding: 0; display: grid; gap: 0; }
.jvd-card { border: 1px solid ${colors.borderAccent}; background: #120a2e; border-radius: 10px; padding: 12px 14px;
  display: grid; gap: 3px; }
.jvd-card.cyan { border-color: rgba(34,211,238,.45); }
.jvd-card.magenta { border-color: rgba(192,132,252,.5); }
.jvd-card strong { font-family: ${fonts.heading}; color: ${colors.text}; font-size: 1rem; }
.jvd-card span { color: ${colors.textSecondary}; font-size: 0.85rem; line-height: 1.45; }
.jvd-link { display: flex; align-items: center; gap: 8px; padding: 8px 0 8px 14px; font-family: ${fonts.mono};
  font-size: 0.72rem; color: ${colors.cyan}; line-height: 1.4; }
.jvd-link span { color: ${colors.accent}; font-size: 1rem; }
@media (max-width: 720px) {
  .jvd-wide.swap { display: none; }
  .jvd-narrow { display: block; }
}
`;

export function DiagramStyles() {
  return <style>{FIG_CSS}</style>;
}

// ---------------------------------------------------------------- 1. the system
export function ArchitectureDiagram() {
  const id = 'jva';
  return (
    <figure className="jvd-fig">
      <svg className="jvd-wide swap" viewBox="0 0 960 600" role="img"
        aria-label="Jarvis system architecture: screens talk to the hub; the hub drives the lights and speakers over local protocols, gives signed orders to the room boards, and takes commands from the voice client, which hears through a room board's microphone.">
        <Defs id={id} />

        <Box x={300} y={16} w={360} h={78} title="Screens" tone="cyan"
          lines={['Wall tablets, phones, PCs: the house map,', 'room screens and the turning 3D model']} />

        <Box x={250} y={170} w={460} h={176} title="Jarvis hub" hi
          lines={[
            'Python standard library, one Docker container on the NAS',
            'Drivers: Govee, Tuya, Nanoleaf, Sonos',
            'Effects, scenes, lights that pulse with Alba’s voice',
            'Keeps each light’s state before a spoken change: undo',
            'Room boards: claim, sign orders, open a mic on request',
            'More than one house: the Corvid House, simulated'
          ]} />

        <Box x={760} y={170} w={186} h={176} title="Voice client" tone="magenta"
          lines={['On the desktop’s CPU', 'Echo canceller', 'Whisper base.en', 'Qwen2.5-3B (local)', 'Piper: Alba’s voice']} />

        <Box x={14} y={438} w={430} h={146} title="Lights and speakers" tone="grey"
          lines={[
            'Govee strips: per-pixel streaming effects',
            'Tuya bulbs: local first, cloud only as a fallback',
            'Nanoleaf panels: a colour per panel, motions',
            'Sonos: music, volume, announcements that resume'
          ]} />

        <Box x={516} y={438} w={430} h={146} title="Room boards (ESP32-S3)" tone="cyan"
          lines={[
            'INMP441 microphone, MAX98357A amp and speaker',
            'No open port: they call the hub, it answers',
            'Every order HMAC-signed with a one-time word',
            'Mic sends only under a signed two-minute order'
          ]} />

        {/* screens <-> hub */}
        <Wire id={id} d="M480,96 L480,166" marker="c" color={C.cyan} both />
        <Label x={492} y={136}>HTTP and JSON, polled every 4 s</Label>

        {/* hub -> devices */}
        <Wire id={id} d="M330,348 L330,392 L230,392 L230,434" />
        <Label x={238} y={384}>local protocols only, no cloud account</Label>

        {/* hub <-> boards */}
        <Wire id={id} d="M600,348 L600,434" color={C.cyan} marker="c" />
        <Wire id={id} d="M650,434 L650,348" color={C.cyan} marker="c" />
        <Label x={548} y={402} anchor="end" color={C.cyan}>signed orders</Label>
        <Label x={662} y={402}>check-ins, every 5 s</Label>

        {/* boards -> voice client: the mic */}
        <Wire id={id} d="M900,434 L900,350" color={C.magenta} marker="m" dashed />
        <Label x={890} y={402} anchor="end" color={C.magenta}>mic, 16 kHz</Label>

        {/* voice client -> hub */}
        <Wire id={id} d="M758,232 L714,232" color={C.magenta} marker="m" />
        <Wire id={id} d="M714,286 L758,286" color={C.magenta} marker="m" />
        <Label x={736} y={222} anchor="middle" color={C.magenta}>commands</Label>
        <Label x={736} y={306} anchor="middle" color={C.magenta}>opens the mic</Label>

        <text x={14} y={30} style={T.mono}>no internet needed</text>
        <text x={14} y={46} style={T.mono}>for any of it</text>
      </svg>

      <div className="jvd-narrow">
        <Stack items={[
          { title: 'Screens', tone: 'cyan', lines: ['Wall tablets, phones, PCs: house map, room screens, the 3D model'] },
          { link: 'HTTP and JSON, polled every 4 s', title: 'Jarvis hub', lines: [
            'One Docker container on the NAS',
            'Drivers: Govee, Tuya, Nanoleaf, Sonos',
            'Effects, scenes, undo for spoken changes',
            'Claims room boards and signs their orders'] },
          { link: 'local protocols only, no cloud account', title: 'Lights and speakers', lines: [
            'Govee strips, Tuya bulbs, Nanoleaf panels, Sonos'] },
          { link: 'signed orders down, check-ins up', title: 'Room boards (ESP32-S3)', tone: 'cyan', lines: [
            'Mic, amp and speaker; no open port'] },
          { link: 'mic sound, only under a signed order', title: 'Voice client', tone: 'magenta', lines: [
            'Whisper, a local 3B model, Piper (Alba), echo canceller', 'Sends commands back to the hub'] }
        ]} />
      </div>
    </figure>
  );
}

// ---------------------------------------------------------------- 2. the voice pipeline
export function VoicePipelineDiagram() {
  const id = 'jvp';
  const W = 168, G = 24, X = (i) => 12 + i * (W + G);
  const top = 30, bot = 214, H = 86;
  return (
    <figure className="jvd-fig">
      <svg className="jvd-wide swap" viewBox="0 0 960 330" role="img"
        aria-label="Voice pipeline: board microphone, echo canceller, speech detector, Whisper, wake phrase or trigger; then the command model, the hub, Alba's reply from Piper, and the board speaker. Alba's own words feed back to the echo canceller.">
        <Defs id={id} />
        <Box x={X(0)} y={top} w={W} h={H} title="Board mic" tone="cyan" lines={['INMP441, 16 kHz,', '30 ms packets']} />
        <Box x={X(1)} y={top} w={W} h={H} title="Echo canceller" tone="magenta" lines={['takes Alba back out', 'of what it hears']} />
        <Box x={X(2)} y={top} w={W} h={H} title="Speech detector" lines={['energy based; ends', '0.8 s after words']} />
        <Box x={X(3)} y={top} w={W} h={H} title="Whisper" lines={['base.en on the CPU,', 'about 0.3 s']} />
        <Box x={X(4)} y={top} w={W} h={H} title="Wake phrase" tone="magenta" lines={['“Hey Corvid House”,', 'or a trigger (HAL)']} />

        <Box x={X(4)} y={bot} w={W} h={H} title="Understand" lines={['Qwen2.5-3B, ~1.2 s;', 'patterns as backup']} />
        <Box x={X(3)} y={bot} w={W} h={H} title="Hub" hi lines={['keeps, then changes', 'the right lights']} />
        <Box x={X(2)} y={bot} w={W} h={H} title="Alba" tone="magenta" lines={['Piper voice: ~1.3 s', 'for 7 s of speech']} />
        <Box x={X(0)} y={bot} w={W} h={H} title="Board speaker" tone="cyan" lines={['fetches the clip', 'whole, then plays']} />

        {[0, 1, 2, 3].map((i) => (
          <Wire key={i} id={id} d={`M${X(i) + W + 2},${top + H / 2} L${X(i + 1) - 4},${top + H / 2}`} />
        ))}
        <Wire id={id} d={`M${X(4) + W / 2},${top + H + 2} L${X(4) + W / 2},${bot - 4}`} />
        <Wire id={id} d={`M${X(4) - 2},${bot + H / 2} L${X(3) + W + 4},${bot + H / 2}`} />
        <Wire id={id} d={`M${X(3) - 2},${bot + H / 2} L${X(2) + W + 4},${bot + H / 2}`} />
        <Wire id={id} d={`M${X(2) - 2},${bot + H / 2} L${X(0) + W + 4},${bot + H / 2}`} />

        {/* the room: speaker to mic */}
        <Wire id={id} d={`M${X(0) + W / 2},${bot - 2} L${X(0) + W / 2},${top + H + 6}`} color={C.grey} marker="g" dashed />
        <Label x={X(0) + W / 2 + 8} y={(top + H + bot) / 2 + 4} color={C.faint}>the room</Label>

        {/* Alba's words, as the canceller's reference */}
        <Wire id={id} d={`M${X(2) + 40},${bot - 2} L${X(2) + 40},${bot - 30} L${X(1) + W / 2},${bot - 30} L${X(1) + W / 2},${top + H + 6}`}
          color={C.magenta} marker="m" dashed />
        <Label x={X(1) + W / 2 + 8} y={bot - 38} color={C.magenta}>what Alba is saying</Label>

        <text x={X(3) + W / 2} y={bot + H + 26} textAnchor="middle" style={T.mono}>
          for 20 s after a change, no wake phrase: &ldquo;no, the other one&rdquo;
        </text>
      </svg>

      <div className="jvd-narrow">
        <Stack items={[
          { title: 'Board mic', tone: 'cyan', lines: ['INMP441, 16 kHz, 30 ms packets'] },
          { link: 'sound', title: 'Echo canceller', tone: 'magenta', lines: ['Takes Alba back out of what the mic hears'] },
          { link: 'cleaned sound', title: 'Speech detector', lines: ['Energy based; ends 0.8 s after the words'] },
          { link: 'one utterance', title: 'Whisper base.en', lines: ['On the CPU, about 0.3 s'] },
          { link: 'text', title: 'Wake phrase or trigger', tone: 'magenta', lines: ['“Hey Corvid House”, or HAL’s line'] },
          { link: 'the command', title: 'Understand', lines: ['Qwen2.5-3B (~1.2 s), patterns as backup'] },
          { link: 'which lights, what to do', title: 'Hub', lines: ['Keeps each light’s state, then changes it'] },
          { link: 'the reply text', title: 'Alba (Piper)', tone: 'magenta', lines: ['About 1.3 s to make 7 s of speech; also sent to the echo canceller'] },
          { link: 'a WAV clip', title: 'Board speaker', tone: 'cyan', lines: ['Fetched whole, then played'] }
        ]} />
      </div>
    </figure>
  );
}

// ---------------------------------------------------------------- 3. the board wiring
// The DevKitC-1 headers, top (antenna end) to bottom (USB end), as printed on the board.
const LEFT = ['3V3', '3V3', 'RST', '4', '5', '6', '7', '15', '16', '17', '18', '8', '3', '46', '9', '10', '11', '12', '13', '14', '5V', 'GND'];
const RIGHT = ['GND', 'TX', 'RX', '1', '2', '42', '41', '40', '39', '38', '37', '36', '35', '0', '45', '48', '47', '21', '20', '19', 'GND', 'GND'];
const KEEP_OFF = new Set(['0', '3', '45', '46', '19', '20', '35', '36', '37', 'TX', 'RX', 'RST']);   // start-up, USB, PSRAM, the COM socket

const WIRE = {
  power: C.red, ground: C.grey, bclk: C.amber, ws: C.teal, data: C.cyan, mute: C.magenta
};

export function BoardWiringDiagram() {
  const id = 'jvb';
  const P = 22, Y0 = 70, BX0 = 430, BX1 = 590;
  const ly = (i) => Y0 + i * P;
  const used = {
    L: { 0: WIRE.power, 3: WIRE.bclk, 4: WIRE.ws, 5: WIRE.data, 7: WIRE.bclk, 8: WIRE.ws, 9: WIRE.data, 10: WIRE.mute, 20: WIRE.power, 21: WIRE.ground },
    R: { 0: WIRE.ground, 15: C.teal }
  };
  const pin = (side, i, name) => {
    const left = side === 'L';
    const col = used[side][i];
    const x = left ? BX0 : BX1;
    const off = KEEP_OFF.has(name);
    return (
      <g key={side + i}>
        <line x1={left ? x - 18 : x} x2={left ? x : x + 18} y1={ly(i)} y2={ly(i)} stroke={col || '#2c2450'} strokeWidth={col ? 2 : 1.2} />
        <text x={left ? x + 10 : x - 10} y={ly(i) + 4} textAnchor={left ? 'start' : 'end'}
          style={{ fontFamily: fonts.mono, fontSize: 11.5, fontWeight: col ? 700 : 400, fill: col ? col : off ? 'rgba(251,113,133,.55)' : C.faint }}>
          {name}
        </text>
      </g>
    );
  };
  const w = (d, col) => <path d={d} fill="none" stroke={col} strokeWidth="2" strokeLinejoin="round" />;
  const dot = (x, y, col) => <circle cx={x} cy={y} r="3.4" fill={col} />;
  const partPin = (x, y, name, col, right = true) => (
    <g>
      <circle cx={x} cy={y} r="2.6" fill={col} />
      <text x={right ? x - 8 : x + 8} y={y + 4} textAnchor={right ? 'end' : 'start'} style={{ fontFamily: fonts.mono, fontSize: 11, fill: col, fontWeight: 600 }}>{name}</text>
    </g>
  );
  const MX = 250;   // the parts' pin column
  const mic = { lr: 80, gnd: 100, vdd: 118, sck: ly(3), ws: ly(4), sd: ly(5) };
  const amp = { bclk: ly(7), lrc: ly(8), din: ly(9), sd: ly(10), vin: 330, gnd: 352, gain: 374 };
  const note = (x, y, head, body, col) => (
    <g>
      <rect x={x} y={y} width="270" height={18 + body.length * 16 + 10} rx="8" fill="#120a2e" stroke={col} strokeOpacity=".55" />
      <text x={x + 12} y={y + 20} style={{ fontFamily: fonts.heading, fontSize: 13, fontWeight: 700, fill: col }}>{head}</text>
      {body.map((b, i) => <text key={i} x={x + 12} y={y + 38 + i * 16} style={{ fontFamily: fonts.body, fontSize: 11.5, fill: C.sub }}>{b}</text>)}
    </g>
  );

  return (
    <figure className="jvd-fig">
      <div className="jvd-scroll">
        <svg className="jvd-wide" viewBox="0 0 960 600" role="img"
          aria-label="Room board wiring: INMP441 microphone to pins 3V3, GND, 4, 5 and 6; MAX98357A amplifier to 5V, GND, 15, 16, 17 and 18, with its GAIN pin tied to ground.">
          <Defs id={id} />

          {/* the board */}
          <rect x={BX0} y={44} width={BX1 - BX0} height={512} rx="10" fill="#0d0626" stroke={C.edgeHi} />
          <text x={(BX0 + BX1) / 2} y={36} textAnchor="middle" style={T.mono}>antenna end</text>
          <text x={(BX0 + BX1) / 2} y={574} textAnchor="middle" style={T.mono}>USB end</text>
          <text x={(BX0 + BX1) / 2} y={300} textAnchor="middle" transform={`rotate(-90 ${(BX0 + BX1) / 2} 300)`}
            style={{ fontFamily: fonts.mono, fontSize: 12, letterSpacing: '0.18em', fill: C.sub }}>ESP32-S3-DEVKITC-1 N16R8</text>
          {LEFT.map((n, i) => pin('L', i, n))}
          {RIGHT.map((n, i) => pin('R', i, n))}

          {/* microphone */}
          <rect x={120} y={60} width={MX - 120} height={140} rx="8" fill="#120a2e" stroke="rgba(34,211,238,.45)" />
          <text x={128} y={52} style={{ ...T.mono, fill: C.cyan, letterSpacing: '0.12em' }}>INMP441 MICROPHONE</text>
          {partPin(MX, mic.lr, 'L/R', WIRE.ground)}
          {partPin(MX, mic.gnd, 'GND', WIRE.ground)}
          {partPin(MX, mic.vdd, 'VDD', WIRE.power)}
          {partPin(MX, mic.sck, 'SCK', WIRE.bclk)}
          {partPin(MX, mic.ws, 'WS', WIRE.ws)}
          {partPin(MX, mic.sd, 'SD', WIRE.data)}
          {w(`M${MX},${mic.lr} L262,${mic.lr} L262,${mic.gnd}`, WIRE.ground)}
          {dot(262, mic.gnd, WIRE.ground)}
          {w(`M${MX},${mic.gnd} L296,${mic.gnd} L296,22 L650,22 L650,${ly(0)} L${BX1 + 18},${ly(0)}`, WIRE.ground)}
          {w(`M${MX},${mic.vdd} L370,${mic.vdd} L370,${ly(0)} L${BX0 - 18},${ly(0)}`, WIRE.power)}
          {w(`M${MX},${mic.sck} L${BX0 - 18},${mic.sck}`, WIRE.bclk)}
          {w(`M${MX},${mic.ws} L${BX0 - 18},${mic.ws}`, WIRE.ws)}
          {w(`M${MX},${mic.sd} L${BX0 - 18},${mic.sd}`, WIRE.data)}

          {/* amplifier */}
          <rect x={120} y={210} width={MX - 120} height={180} rx="8" fill="#120a2e" stroke="rgba(192,132,252,.5)" />
          <text x={128} y={406} style={{ ...T.mono, fill: C.magenta, letterSpacing: '0.12em' }}>MAX98357A AMP</text>
          {partPin(MX, amp.bclk, 'BCLK', WIRE.bclk)}
          {partPin(MX, amp.lrc, 'LRC', WIRE.ws)}
          {partPin(MX, amp.din, 'DIN', WIRE.data)}
          {partPin(MX, amp.sd, 'SD', WIRE.mute)}
          {partPin(MX, amp.vin, 'Vin', WIRE.power)}
          {partPin(MX, amp.gnd, 'GND', WIRE.ground)}
          {partPin(MX, amp.gain, 'GAIN', WIRE.ground)}
          {w(`M${MX},${amp.bclk} L${BX0 - 18},${amp.bclk}`, WIRE.bclk)}
          {w(`M${MX},${amp.lrc} L${BX0 - 18},${amp.lrc}`, WIRE.ws)}
          {w(`M${MX},${amp.din} L${BX0 - 18},${amp.din}`, WIRE.data)}
          {w(`M${MX},${amp.sd} L${BX0 - 18},${amp.sd}`, WIRE.mute)}
          {w(`M${MX},${amp.vin} L350,${amp.vin} L350,${ly(20)} L${BX0 - 18},${ly(20)}`, WIRE.power)}
          {w(`M${MX},${amp.gnd} L330,${amp.gnd} L330,${ly(21)} L${BX0 - 18},${ly(21)}`, WIRE.ground)}
          {w(`M${MX},${amp.gain} L290,${amp.gain} L290,${amp.gnd}`, WIRE.ground)}
          {dot(290, amp.gnd, WIRE.ground)}

          {/* speaker */}
          <path d="M120,284 L104,284 M120,316 L104,316" stroke={C.sub} strokeWidth="1.6" />
          <rect x={86} y={276} width={18} height={48} fill="none" stroke={C.sub} strokeWidth="1.4" />
          <path d="M86,276 L56,254 L56,346 L86,324 Z" fill="none" stroke={C.sub} strokeWidth="1.4" />
          <text x={70} y={366} textAnchor="middle" style={T.mono}>4 Ω 3 W</text>
          <text x={112} y={278} style={{ ...T.mono, fontSize: 10 }}>+</text>
          <text x={112} y={330} style={{ ...T.mono, fontSize: 10 }}>−</text>

          {/* status light */}
          <text x={BX1 + 26} y={ly(15) + 4} style={{ ...T.mono, fill: C.teal }}>status light, on the board</text>

          {/* what was learned */}
          {note(670, 60, 'GAIN tied to GND', ['Left floating, the gain wandered and the', 'speaker crackled. Junk below a 1 kHz tone:', '11 to 13 dB floating, 33 to 38 dB tied.'], C.magenta)}
          {note(670, 150, 'Bridge the IN-OUT pads', ['These clones ship with them open, so the', '5V pin carries no USB power and the amp', 'starves: quiet and rough.'], C.red)}
          {note(670, 240, 'Mic on 3V3, never 5V', ['Above 3.6 V can ruin an INMP441. L/R to', 'GND puts it in the left half of each frame.'], C.cyan)}
          {note(670, 314, 'Pins to leave alone (pale red)', ['0, 3, 45, 46 decide how the chip starts;', '19, 20 are USB; 35 to 37 the PSRAM.'], 'rgba(251,113,133,.9)')}

          {/* legend */}
          {[['power', WIRE.power], ['ground', WIRE.ground], ['bit clock', WIRE.bclk], ['word clock', WIRE.ws], ['sound data', WIRE.data], ['amp mute', WIRE.mute]].map(([n, col], i) => (
            <g key={n} transform={`translate(${670 + (i % 2) * 135}, ${486 + Math.floor(i / 2) * 22})`}>
              <line x1="0" x2="22" y1="0" y2="0" stroke={col} strokeWidth="2.4" />
              <text x="30" y="4" style={T.mono}>{n}</text>
            </g>
          ))}
          <g transform="translate(670, 556)">
            <circle cx="11" cy="0" r="3.4" fill={WIRE.ground} />
            <text x="30" y="4" style={T.mono}>a dot: wires joined</text>
          </g>
        </svg>
      </div>
    </figure>
  );
}
