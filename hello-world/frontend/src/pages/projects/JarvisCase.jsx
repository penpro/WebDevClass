// Jarvis, case study: an offline smart home.
//
// Every number on this page comes from the project's own records (the hub,
// firmware and voice READMEs, the parts list, the house plan and the Corvid
// House handoff), most of them measured on the hardware. The 3D house is a
// simulation that runs in the page: it loads two JSON files from this site
// and talks to nothing else. No addresses, ports, keys or device ids from the
// real system are on this page.

import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  colors,
  fonts,
  fontSizes,
  fontWeights,
  radii,
  space
} from '../../theme.js';
import Container from '../../components/Container.jsx';
import Card from '../../components/Card.jsx';
import Button from '../../components/Button.jsx';
import Stars from '../../components/Stars.jsx';
import CornerBrackets from '../../components/CornerBrackets.jsx';
import HudLabel from '../../components/HudLabel.jsx';
import CodePanel from '../../components/CodePanel.jsx';
import SectionRail from '../../components/SectionRail.jsx';
import useDocumentMeta from '../../hooks/useDocumentMeta.js';
import CorvidHouseDemo from './jarvis/CorvidHouseDemo.jsx';
import {
  ArchitectureDiagram,
  VoicePipelineDiagram,
  BoardWiringDiagram,
  DiagramStyles
} from './jarvis/diagrams.jsx';

const SECTIONS = [
  { id: 'hero',    num: '00', label: 'Intro' },
  { id: 'why',     num: '01', label: 'Why build it' },
  { id: 'system',  num: '02', label: 'The system' },
  { id: 'voice',   num: '03', label: 'Voice AI' },
  { id: 'corvid',  num: '04', label: 'The Corvid House' },
  { id: 'boards',  num: '05', label: 'Room boards' },
  { id: 'hub',     num: '06', label: 'The hub' },
  { id: 'hal',     num: '07', label: 'HAL' },
  { id: 'next',    num: '08', label: 'The plan' },
  { id: 'status',  num: '09', label: 'Measured vs planned' },
  { id: 'cta',     num: '10', label: 'Book a Call' }
];

// Measured on the Govee H612D strip, by eye and on the wire.
const STRIP_FACTS = [
  ['At most 56 pixels per streamed frame. 57 or more blanks the whole strip, with no error.', 'The frame builder refuses more than 56.'],
  ['The blend byte is the other way round from what the open-source reference says: 0 is sharp, 1 is smooth.', 'Effects default to smooth.'],
  ['Commands sent just after a stream stops are ignored, while the strip still reports them as applied.', 'One place in the hub waits 0.5 s after every stream stop, and I check light changes by eye.'],
  ['White by colour temperature is much brighter than RGB 255, 255, 255: the strip has real white LEDs.', 'The room screens have Warm white and White tiles that use them.'],
  ['RGB fades between magenta and teal pass through a washed-out white.', 'Effects blend around the colour wheel instead.']
];

const BOARD_SOUND = [
  { pin: 'Unconnected, as first wired', db: '11 to 13 dB', ear: 'scratchy' },
  { pin: 'Jumper to GND', db: '33 to 38 dB', ear: '"so much better"' },
  { pin: 'Jumper pulled off again', db: '15 to 18 dB', ear: '"the crackle is back bad"' },
  { pin: 'Jumper back on', db: '33 to 37 dB', ear: 'clean' }
];

// An order to a room board, as it crosses the network (key and ids made up).
const ORDER_CODE = `// One line of JSON, a line feed, then the HMAC-SHA256
// of exactly those bytes, with the key the hub gave this
// board when it claimed it.
{"id":"b0a7d1","nonce":"9f2c41d07be35a18","cmd":"play","url":"/clips/ab12cd34.wav"}
3b1f9c...64 hex digits

// The board acts only if:
//   the signature checks with its own key,
//   the nonce is the one from its latest check-in
//     (spent on use, so a copied order cannot be replayed),
//   and the clip comes from the address that sent the order.
// Anything else gets no answer at all.`;

const STATUS = [
  { what: 'Command model and light targeting', state: 'measured', how: '24 of 24 test phrasings and 32 of 32 music commands; 63 targeting phrasings; about 1.2 s on the CPU' },
  { what: 'Speech to light', state: 'measured', how: 'Whisper about 0.3 s; the whole wait cut from 6 to 9 s to about 1 s' },
  { what: 'Echo canceller', state: 'measured', how: 'Alba 13 to 18 dB quieter at the mic; a voice at −30 dB understood 10 to 11 times in 12' },
  { what: 'Corvid House twin: model, plans, simulated devices', state: 'measured', how: 'Offline check: 28 devices, 14 rooms, 3,138 triangles, nothing failed' },
  { what: 'Board microphone link', state: 'measured', how: '0 packets lost of about 1,700; first sound 16 to 54 ms after asking' },
  { what: 'Board speaker, after the two hardware fixes', state: 'measured', how: 'Junk 33 to 38 dB below a 1 kHz tone, six tones of six; 0 gaps' },
  { what: 'Signed orders to room boards', state: 'measured', how: '16 of 16 forged, replayed, stale and altered orders handled as they should be' },
  { what: 'Hub drives Govee, Tuya, Nanoleaf and Sonos with no cloud account', state: 'measured', how: 'Every change confirmed by eye or by ear, not by the device’s own status reply' },
  { what: 'Sonos announcements that put the music back', state: 'measured', how: 'A streaming track resumed at the same position, both stereo sides' },
  { what: 'Alba answering through the board, every day', state: 'partial', how: 'Worked live in the office (heard, answered, spoken by the board); not yet in daily use' },
  { what: 'Resting screen that dims and wakes on touch', state: 'partial', how: 'Checked with mouse clicks on the live page; a finger on a real Android tablet not yet' },
  { what: 'Home LLM that answers questions about the house from its documentation', state: 'planned', how: 'The end goal on record: an 8B model on a GPU with about 12 GB, and a house manual to read. Phase 5; not started' },
  { what: 'A voice in every room at the Corvid House', state: 'planned', how: 'Always on only once the wake word runs on the device, so nothing leaves the room before it' },
  { what: '“Hey Faery House” detected on the board itself', state: 'planned', how: 'Needs a trained wake-word model, and training needs a free GPU' },
  { what: 'Android app: finding the hub, pairing, kiosk mode', state: 'planned', how: 'Designed in the house plan; not started' },
  { what: 'HTTPS, signed-in devices and push updates to screens', state: 'planned', how: 'Phase 1 of the plan' },
  { what: 'Firmware updates over Wi-Fi, signed', state: 'planned', how: 'The two 4 MB slots are already in the flash layout' },
  { what: 'Real devices at the Corvid House', state: 'planned', how: 'Swapping a simulated device for a real one is a config change' }
];

const STATE_LOOK = {
  measured: { label: 'Measured', color: colors.accent, bg: colors.accentMuted },
  partial: { label: 'Partly checked', color: colors.warning, bg: 'rgba(251, 191, 36, 0.12)' },
  planned: { label: 'Planned', color: colors.magenta, bg: colors.magentaMuted }
};

export default function JarvisCase() {
  useDocumentMeta({
    title: 'Jarvis: AI in a lived-in house, case study | Penumbra Tech',
    description:
      'Local AI built into a real home: a voice assistant that hears through music and its own replies, works out which light you meant and takes follow-ups, all on hardware I own. Plus the ESP32-S3 room boards I wrote the firmware for, and a 3D twin of the next house, simulated in your browser.',
    canonical: 'https://penumbra-tech.com/projects/jarvis'
  });

  // The /projects card's Launch opens /projects/jarvis#corvid. The page replaces the prerendered HTML when it
  // mounts, so the browser's own jump to the anchor is lost: make it again once the sections exist.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    const el = id && document.getElementById(id);
    if (el) requestAnimationFrame(() => el.scrollIntoView({ block: 'start' }));
  }, []);

  return (
    <>
      <SectionRail sections={SECTIONS} />
      <DiagramStyles />
      <BackLink />

      {/* ============================== Hero ============================== */}
      <section
        id="hero"
        style={{
          position: 'relative',
          overflow: 'hidden',
          paddingTop: space['2xl'],
          paddingBottom: space.xl,
          borderBottom: `1px solid ${colors.borderSubtle}`
        }}
      >
        <Stars density={140} heroDensity={14} colorTint="mixed" />
        <CornerBrackets size={28} inset={24} />
        <Container style={{ position: 'relative', zIndex: 1 }}>
          <HudLabel tone="magenta">Case study: AI in real spaces</HudLabel>
          <h1 style={h1Style}>Jarvis: AI that lives in the house, not in a chat window.</h1>
          <p style={leadStyle}>
            Most AI demos end at a text box. I wanted AI in the rooms I live
            in, where it has to pick a voice out of music and its own replies,
            work out which of two hall lights you meant, take &ldquo;no, the
            other one&rdquo; without being woken again, and keep every word
            inside the house. Jarvis is that system. You wake it by saying{' '}
            <strong style={{ color: colors.text }}>&ldquo;Hey Faery House&rdquo;</strong>;
            it hears you through room boards I wrote the firmware for,
            understands you with models running on my own CPU, and answers in
            a Scottish voice called Alba. Apart from streaming music, none of
            it needs the internet.
          </p>
          <TagRow
            tags={[
              'Speech to text: Whisper',
              'Local LLM: Qwen2.5 3B',
              'Voice: Piper',
              'Echo cancelling',
              'ESP32-S3 firmware in C',
              '3D digital twin',
              'No cloud'
            ]}
          />
          <div style={{ display: 'flex', gap: space.md, flexWrap: 'wrap', marginTop: space.xl }}>
            <Button as="a" href="#corvid" size="lg">
              Try the 3D house live →
            </Button>
            <Button as={Link} to="/projects" variant="secondary" size="lg">
              All projects
            </Button>
          </div>
          <p style={smallNoteStyle}>
            Two houses come up on this page. The Faery House is where Jarvis
            runs today. The Corvid House is my other house, where AI goes
            into every room next. It is being designed first as a simulated
            3D twin, and that twin is the house you can play with below.
            Nothing on this page reaches either house.
          </p>
        </Container>
      </section>

      {/* ============================ Why ============================ */}
      <Band id="why" soft>
        <Narrow>
          <HudLabel tone="corona">Why build it</HudLabel>
          <h2 style={sectionTitleStyle}>A real room is a harder place for AI than a chat window.</h2>
          <Prose>
            <p>
              A chat window hands a model clean text from one person who is
              paying attention. A house hands it none of that. There is music
              on, someone else talking, and the assistant&apos;s own voice
              coming back off the walls into its microphone. People say
              &ldquo;the hall light&rdquo; when the hall has two, change their
              minds halfway through a sentence, and expect
              &ldquo;brighter&rdquo; to mean the lights they just talked
              about. And the microphones are in rooms where people live and
              sleep.
            </p>
            <p>
              Three rules shaped all of it. First, everything runs on
              hardware in the house, from speech recognition to the language
              model to the voice, and every device is driven over its own
              local protocol, so the house works with the internet unplugged.
              The only cloud call left is a fallback for two old Tuya bulbs.
            </p>
            <p>
              Second, nothing about a particular house lives in the code. A
              house is a folder of configuration: its rooms, its devices, its
              floor plans. The same hub serves the Faery House for real and the
              Corvid House as a simulation, side by side.
            </p>
            <p>
              Third, an assistant that says &ldquo;done&rdquo; has to be
              right, and a device saying it did something is not proof that it
              did. The first Govee strip reported commands as applied while
              visibly ignoring them. Since then a light change counts when
              someone has seen it, and sound counts when a microphone has
              measured it.
            </p>
          </Prose>
        </Narrow>
      </Band>

      {/* ============================ System ============================ */}
      <Band id="system">
        <Narrow wide>
          <HudLabel tone="cyan">The system</HudLabel>
          <h2 style={sectionTitleStyle}>One hub in the middle, everything else replaceable.</h2>
          <Prose>
            <p>
              Screens, room boards and the voice client all talk to the hub,
              and only the hub talks to the devices. A screen is a web page, so
              a phone, a PC and a wall tablet all show the same thing.
            </p>
          </Prose>
        </Narrow>
        <Container>
          <Card padding={space.lg} style={{ marginTop: space.xl }}>
            <ArchitectureDiagram />
          </Card>
        </Container>
      </Band>

      {/* ============================ Voice ============================ */}
      <Band id="voice" soft>
        <Narrow>
          <HudLabel tone="magenta">Voice AI</HudLabel>
          <h2 style={sectionTitleStyle}>&ldquo;Hey Faery House&rdquo;: speech, language and a voice, all on my own CPU.</h2>
          <Prose>
            <p>
              The voice client hears a room board&apos;s microphone over the
              network. Whisper transcribes each utterance on the CPU in about
              0.3 s, and the wake phrase is matched against a list of
              Whisper&apos;s usual mishearings (&ldquo;Barry House&rdquo;
              missed it twice). The command then goes to Qwen2.5-3B-Instruct,
              quantised to 4 bits and served by llama.cpp on the CPU, which
              turns it into a three-field JSON action: room, action, value.
              Patterns take over if the model server is down. Alba, a Piper
              voice I picked from an audition of seven, answers through the
              board&apos;s speaker or the room&apos;s Sonos.
            </p>
          </Prose>
        </Narrow>
        <Container>
          <Card padding={space.lg} style={{ marginTop: space.xl }}>
            <VoicePipelineDiagram />
          </Card>
        </Container>
        <Container>
          <div className="jv-two" style={{ display: 'grid', gap: space['2xl'], marginTop: space['2xl'], alignItems: 'start' }}>
            <div>
              <h3 style={h3Style}>Which light did you mean?</h3>
              <Prose>
                <p>
                  Saying &ldquo;the hall light&rdquo; is ambiguous when the hall
                  has two. The voice client works out which lights a command
                  means: a room by any of its names (&ldquo;hallway&rdquo; is
                  the hall), the room&apos;s main lights, all of them, or one;
                  one by its number or a word of its name; or one by the colour
                  it shows right now, compared the way the eye sees colour, so
                  &ldquo;the purple hall light&rdquo; finds the lavender one
                  next to a teal one.
                </p>
                <p>
                  For 20 seconds after a change, no wake phrase is needed:
                  &ldquo;no, the other one&rdquo; puts the wrong light back
                  exactly and changes the right one, and &ldquo;both of
                  them&rdquo;, &ldquo;brighter&rdquo; or just &ldquo;blue&rdquo;
                  act on the same lights. A reply names a light it picked out of
                  several (&ldquo;Hallway 2 is red now&rdquo;), so a wrong pick
                  is heard. 63 phrasings are in the targeting tests.
                </p>
                <p>
                  My first prompt, one long instruction asking for five
                  fields, scored 7 of 15. Worked examples, kept as a cached
                  prefix, and three fields instead of five fixed it: the
                  command model now scores 24 of 24, including phrasings it
                  never saw, and 32 of 32 music commands, in about 1.2 s on
                  the CPU.
                </p>
              </Prose>
            </div>
            <div>
              <h3 style={h3Style}>Listening while Alba talks</h3>
              <Prose>
                <p>
                  The board&apos;s microphone hears the board&apos;s own speaker,
                  so at first the mic was muted while Alba spoke and anything
                  said over her was lost. The echo canceller fixes that. It
                  finds where each sound it played lands in what the mic heard
                  (101 to 123 ms after the board marks it as playing), learns
                  what the room does to it with a 96 ms filter, subtracts that,
                  and pushes down whatever is left per frequency.
                </p>
                <p>
                  Measured in the office with music playing: Alba reaches the
                  mic at &minus;21 dB and comes out at &minus;34 to &minus;39
                  dB, 13 to 18 dB quieter. A stand-in voice mixed over her
                  longest line at &minus;30 dB was understood 10 to 11 times
                  in 12, against 0 of 3 with the mic simply listening. And
                  because the mic now hears her, anything that is mostly her
                  voice is ignored unless it has the wake phrase, so her own
                  &ldquo;Turning the lights off&rdquo; can never set off a loop.
                </p>
              </Prose>
            </div>
          </div>
        </Container>
        <Narrow>
          <div style={{ marginTop: space['2xl'] }}>
            <h3 style={h3Style}>From 6 to 9 seconds down to about one</h3>
            <Prose>
              <p>
                One night the wait from the end of a sentence to the light
                changing was 6 to 9 seconds. Measuring each step found four
                causes: a game build had 87% of the CPU, so Whisper took 3 to
                4 seconds instead of 0.3 (the listener now runs at a higher
                priority), a 2-second wait on a language-model server that was
                not running (now a quarter-second check), the hub asking each
                light for its status one after another (now all at once, and
                only the lights the command can mean), and an old hall bulb
                that takes over a second to answer at all. Same night, about
                one second.
              </p>
            </Prose>
          </div>
        </Narrow>
      </Band>

      {/* ============================ Corvid House ============================ */}
      <Band id="corvid">
        <Narrow>
          <HudLabel tone="corona">The Corvid House</HudLabel>
          <h2 style={sectionTitleStyle}>Designing AI into a home before it is wired.</h2>
          <Prose>
            <p>
              The Corvid House is where Jarvis goes from one room with a
              microphone to a voice in every room. Instead of wiring the house
              first and fitting AI in afterwards, I am building it as a
              simulation first. A procedural Blender model, made from the
              remodel plans by one script I can re-run (every measurement from
              the plans in one place, every guessed number in one table, and a
              check that the geometry is clean), exports to a web model of
              3,138 triangles and two floor plans. The hub serves it as a
              second house, 14 rooms and 28 simulated lights and speakers, with
              the same screens and scenes as the real one. Swapping a simulated
              device for a real one is a change to configuration, not code. A
              copy runs from a USB drive with plain Python.
            </p>
            <p>
              The model is drawn as smoked plexiglass, with each room&apos;s
              light glowing through the walls. Tap a floor and the rest of the
              house lifts away while the camera rises and lands exactly on that
              floor&apos;s plan; tap a room for its controls.
            </p>
          </Prose>
        </Narrow>
        <Container>
          <div style={{ marginTop: space.xl }}>
            <CorvidHouseDemo />
          </div>
          <p style={{ ...smallNoteStyle, maxWidth: '72ch' }}>
            This is the hub&apos;s own model, plans and WebGL renderer, with
            the hub itself replaced by a simulation in your browser. Switches,
            sliders and the two scenes (Red Spirit walks the upper floor,
            Blue Tide the lower) change this page and nothing else. On a phone,
            drag sideways to turn the house; up and down scrolls the page.
          </p>
        </Container>
        <Container>
          <div className="jv-two" style={{ display: 'grid', gap: space['2xl'], marginTop: space['2xl'], alignItems: 'start' }}>
            <div>
              <h3 style={h3Style}>What the twin is for</h3>
              <Prose>
                <p>
                  Putting AI into a lived-in space is mostly decisions about
                  rooms, and the twin lets me make them before anything is
                  mounted on a wall. Where each room&apos;s ears and voice go:
                  a wall tablet that doubles as a voice point, or a small board
                  where a screen is wrong, such as a bedroom, a bathroom or
                  outdoors. When listening may be always on: only once the wake
                  word runs on the device itself, so nothing leaves the room
                  before someone says the house&apos;s name. And what a guest
                  controls: a physical switch with its own light that cuts a
                  microphone&apos;s power, tablet cameras turned off by policy,
                  and access that covers named rooms and ends by itself at a
                  set time.
                </p>
              </Prose>
            </div>
            <div>
              <h3 style={h3Style}>Next: a home LLM that knows the house</h3>
              <Prose>
                <p>
                  Today Jarvis is a command system, not a conversation: a
                  request it does not understand gets &ldquo;Sorry, I
                  didn&apos;t catch that.&rdquo; The end goal on record for the
                  Corvid House is a home LLM that answers a guest&apos;s
                  questions about the house, such as how the heating works or
                  what the guest Wi-Fi is, from the house&apos;s own
                  documentation. A 3B model is too small for that; the plan
                  sizes it as an 8B model on a local GPU with about 12 GB.
                </p>
                <p>
                  Part of what it needs already exists: the hub describes the
                  house as data, every room with its devices and what each
                  device can actually do, worked out from the device itself
                  rather than written by hand. The house manual it will read,
                  and the model, are phase 5 of the plan and not built yet.
                </p>
              </Prose>
            </div>
          </div>
        </Container>
      </Band>

      {/* ============================ Boards ============================ */}
      <Band id="boards" soft>
        <Narrow>
          <HudLabel tone="cyan">Room boards</HudLabel>
          <h2 style={sectionTitleStyle}>Ears and a voice in each room, that only the hub can order about.</h2>
          <Prose>
            <p>
              Each room board is an ESP32-S3 (16 MB flash, 8 MB PSRAM) with an
              INMP441 microphone, a MAX98357A amplifier and a small speaker.
              The firmware is C on Espressif&apos;s own ESP-IDF rather than
              Arduino, because the on-board wake word and echo cancelling the
              boards will need later only exist there. It is at version 0.6.0:
              settings in flash, Wi-Fi that says in plain words why a join
              failed, a console, a speaker driver, the microphone, and orders
              from the hub.
            </p>
          </Prose>
        </Narrow>
        <Container>
          <Card padding={space.lg} style={{ marginTop: space.xl }}>
            <BoardWiringDiagram />
            <p className="jvd-cap">
              The wiring as built, in the standard schematic manner. The
              firmware&apos;s pin file, the README and a 3D model of the board
              are checked against each other by a script, which fails if any
              of them names a different pin. The 3D model (top, underside,
              schematic and microphone views) exists to stop the classic
              mistake: turned over, the two pin rows swap sides.
            </p>
          </Card>
        </Container>

        <Container>
          <div className="jv-two" style={{ display: 'grid', gap: space['2xl'], marginTop: space['2xl'], alignItems: 'start' }}>
            <div>
              <h3 style={h3Style}>Orders are signed, and can&apos;t be replayed</h3>
              <Prose>
                <p>
                  These boards carry microphones, so nobody else on the Wi-Fi
                  should be able to make one play, restart or listen. A board
                  has no open port at all: it checks in with the hub every
                  5 seconds, and the hub answers that check-in with an order on
                  the same socket.
                </p>
                <p>
                  The hub claims a board once and gives it a random 32-byte
                  key. From then on every order is signed with it and carries a
                  one-time word from the board&apos;s latest check-in. A test
                  script stands in for an attacker and tries sixteen things that
                  must fail or must work: a forged claim, a second hub&apos;s
                  claim, a wrong key, an old word, another board&apos;s id, an
                  order changed after signing, a replay, a clip from another
                  address. All sixteen pass.
                </p>
                <p>
                  The microphone sends nothing until the hub orders it to:
                  one address, on the board&apos;s own network, for at most two
                  minutes. The voice client renews that every 20 seconds, so
                  when it stops, the board goes quiet within a minute. The one
                  known hole is the claim itself, which crosses the network
                  unsigned; the fix in the plan is to accept a claim only within
                  a minute of a press of the board&apos;s button.
                </p>
              </Prose>
            </div>
            <div style={{ minWidth: 0 }}>
              <CodePanel filename="an order" language="js" code={ORDER_CODE} status="16/16" maxHeight="420px" />
            </div>
          </div>
          <style>{`
            .jv-two { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
            @media (max-width: 900px) { .jv-two { grid-template-columns: 1fr; gap: 2rem !important; } }
          `}</style>
        </Container>

        <Container>
          <div style={{ marginTop: space['2xl'] }}>
            <h3 style={h3Style}>The crackle: three faults, found by measuring</h3>
            <Narrow inner>
              <Prose>
                <p>
                  The first board sounded bad for three unrelated reasons. The
                  firmware worked the chime out sample by sample while it played
                  and could not keep up: 1,100 ms of sound took 1,901 ms to send,
                  with 77 gaps. Now a sound is finished before it starts, and
                  every sound reports how long it took and how many gaps it had.
                  It has to be zero. Then the board&apos;s 5V pin turned out to
                  carry no USB power until a pair of solder pads is bridged, so
                  the amp was starving.
                </p>
                <p>
                  The crackle that was left was the amp&apos;s GAIN pin, left
                  unconnected next to fast signal wires, so the gain wandered.
                  I proved it with a straight swap, recording the board&apos;s
                  speaker with a microphone and measuring a 1 kHz tone (how far
                  the junk sits below the tone; more is cleaner):
                </p>
              </Prose>
            </Narrow>
            <Card padding={space.lg} style={{ marginTop: space.md, overflow: 'hidden', maxWidth: 760 }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={tableStyle}>
                  <thead>
                    <tr style={theadRowStyle}>
                      <th style={thStyle}>GAIN pin</th>
                      <th style={{ ...thStyle, textAlign: 'right' }}>Junk below the tone</th>
                      <th style={thStyle}>By ear</th>
                    </tr>
                  </thead>
                  <tbody>
                    {BOARD_SOUND.map((r, i) => (
                      <tr key={r.pin} style={{ background: i % 2 ? colors.bgSoft : 'transparent' }}>
                        <td style={tdStyle}>{r.pin}</td>
                        <td style={{ ...tdStyle, textAlign: 'right', fontFamily: fonts.mono, color: colors.accent, whiteSpace: 'nowrap' }}>{r.db}</td>
                        <td style={{ ...tdStyle, color: colors.textSecondary }}>{r.ear}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
            <Narrow inner>
              <Prose>
                <p>
                  The lesson that went into the notes: twice a fix looked proven
                  on the strength of one clean tone, and neither repeated,
                  because the fault came and went by itself. One good result meant nothing.
                  Six in a row, and an on, off, on swap, did. The same habit
                  found the microphone&apos;s faults: the chip&apos;s audio
                  driver delivered both halves of every frame when asked for
                  mono (32,000 samples a second, with a false tone at 8 kHz),
                  and the first INMP441 was deaf, hearing a test beep 3 to 7 dB
                  above its noise where the replacement heard it at 66 dB.
                </p>
              </Prose>
            </Narrow>
          </div>
        </Container>
      </Band>

      {/* ============================ Hub ============================ */}
      <Band id="hub">
        <Narrow>
          <HudLabel tone="corona">The hub</HudLabel>
          <h2 style={sectionTitleStyle}>Four kinds of device, one set of rooms.</h2>
          <Prose>
            <p>
              The hub is standard-library Python in one Docker container on my
              NAS. It uses about 4% of one CPU and 10 MB of memory while
              streaming effects at 30 frames a second, and writes nothing to
              disk while it runs. Each device type is a driver:
            </p>
            <ul style={proseListStyle}>
              <li>
                <strong style={{ color: colors.text }}>Govee strips</strong> over
                the LAN API, including the per-pixel streaming mode, so the hub
                runs its own effects: a slow magenta and teal &ldquo;vaporwave&rdquo;
                with a periwinkle pixel at each boundary, and two beat effects,
                DanceClub and BeatSaber, fed by a listener that sends loudness
                and beat counts, never audio.
              </li>
              <li>
                <strong style={{ color: colors.text }}>Tuya bulbs</strong>{' '}
                locally, with the cloud only as a fallback. The old bulbs speak
                an older data layout than the docs describe, and one of them
                takes a second to accept a connection, so a reachability check
                before every command cost 1.1 s. Dropping it took the hall&apos;s
                status from 1.25 s to 0.2 s.
              </li>
              <li>
                <strong style={{ color: colors.text }}>Nanoleaf panels</strong>{' '}
                with a colour per panel, drawn on screen exactly as they hang on
                the wall, plus gradients and motions you can build and save as
                a scene, like the Nanoleaf app.
              </li>
              <li>
                <strong style={{ color: colors.text }}>Sonos speakers</strong>{' '}
                over UPnP: music, volume, favourites by name, and announcements
                that snapshot what was playing, speak, then put the track back
                at the same position.
              </li>
            </ul>
            <p>
              On top of the drivers sit the things that make it a house rather
              than a remote control: scenes that walk a colour from room to
              room, lights that pulse with Alba&apos;s words as she speaks
              (the hub reads the loudness straight off the reply&apos;s audio),
              and an undo. Before the voice client changes a light, the hub
              keeps that light&apos;s exact state, so &ldquo;no, the other
              one&rdquo; can put the wrong light back before changing the right
              one.
            </p>
          </Prose>
        </Narrow>
        <Container>
          <div style={{ marginTop: space.xl }}>
            <h3 style={h3Style}>What the strip actually does</h3>
            <p style={{ ...smallNoteStyle, marginTop: space.xs, maxWidth: '64ch' }}>
              Measured on the first Govee H612D, by eye and on the wire. Each
              one changed the code.
            </p>
            <div className="jv-facts" style={{ display: 'grid', gap: space.md, marginTop: space.md }}>
              {STRIP_FACTS.map(([fact, fix]) => (
                <Card key={fact} padding={space.md}>
                  <p style={{ margin: 0, color: colors.text, fontSize: fontSizes.sm, lineHeight: 1.55 }}>{fact}</p>
                  <p style={{ margin: `${space.xs} 0 0`, color: colors.accent, fontSize: fontSizes.sm, lineHeight: 1.55 }}>→ {fix}</p>
                </Card>
              ))}
            </div>
            <style>{`
              .jv-facts { grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); }
            `}</style>
          </div>
        </Container>
      </Band>

      {/* ============================ HAL ============================ */}
      <Band id="hal" soft>
        <Narrow>
          <HudLabel tone="magenta">The easter egg</HudLabel>
          <h2 style={sectionTitleStyle}>&ldquo;Open the pod bay doors.&rdquo;</h2>
          <Prose>
            <p>
              Some phrases work without the wake phrase. They are triggers,
              each a pattern with its own sound, light effect and cooldown,
              checked against every transcription. The first one is for
              anyone who has seen <em>2001</em>: ask the house to open the pod
              bay doors and it answers the way HAL did, while the room&apos;s
              lights pulse red in time with his voice, then go back to exactly
              how they were.
            </p>
            <p>
              It also showed why the tests read Whisper&apos;s actual output.
              On the first live try through the board&apos;s microphone,
              &ldquo;Open the pod bay doors, HAL&rdquo; came out as
              &ldquo;&hellip;doors, out&rdquo; and missed. The trigger now
              accepts the sound-alikes, with twelve test cases, and since the
              echo canceller can take HAL back out of the mic too, a command
              said while he talks still gets answered.
            </p>
          </Prose>
        </Narrow>
      </Band>

      {/* ============================ Next ============================ */}
      <Band id="next">
        <Narrow>
          <HudLabel tone="cyan">The plan</HudLabel>
          <h2 style={sectionTitleStyle}>Wall tablets, pairing, and a voice in every room.</h2>
          <Prose>
            <p>
              The wall screens will be ordinary Android tablets, because the
              3D house needs a real browser engine. The rest is a 14-page
              plan, and the centre of it is one Android app with two modes:
            </p>
            <ul style={proseListStyle}>
              <li>
                <strong style={{ color: colors.text }}>Wall panel.</strong> The
                tablet belongs to the house. It boots into the app as the
                device owner, stays pinned on screen, shows its room, dims the
                real backlight when nobody is near, turns its cameras off by
                policy, and updates itself from the hub. No app store, no
                account.
              </li>
              <li>
                <strong style={{ color: colors.text }}>Personal.</strong> On a
                phone: every house you are paired with, the map and rooms, and
                notifications when something stops answering.
              </li>
            </ul>
            <p>
              Finding a house uses two paths at once, an mDNS service and a
              broadcast hello, because some phones and routers handle multicast
              badly. Pairing is a six-digit code shown on a screen that is
              already trusted, run through SRP-6a, the password-authenticated
              key exchange HomeKit uses for the same job: someone watching the
              Wi-Fi learns nothing, and anyone pretending to be either side
              gets one guess per try. The app then
              keeps a key in Android&apos;s hardware keystore and talks HTTPS
              pinned to the house&apos;s own certificate, with no certificate
              authority and no internet. Every device gets a role (owner,
              household, screen, guest, service), guest access ends by itself
              at a set time, and the screens get pushed changes instead of
              polling.
            </p>
            <p>
              The tablets can also be voice points, using the boards&apos;
              packet format and the same kind of signed, time-limited listen
              order. The wake word is to be trained with microWakeWord, which
              makes its training samples with Piper voices, so nobody&apos;s
              recordings are needed, and the same model file runs on the
              boards and in the app.
            </p>
          </Prose>
        </Narrow>
      </Band>

      {/* ============================ Status ============================ */}
      <Band id="status" soft>
        <Narrow>
          <HudLabel tone="corona">Measured vs planned</HudLabel>
          <h2 style={sectionTitleStyle}>What is proven, and what is still a plan.</h2>
          <Prose>
            <p>
              Each line says how it was checked. &ldquo;Partly checked&rdquo;
              means it works but not yet the way it will be used.
            </p>
          </Prose>
        </Narrow>
        <Container>
          <Card padding={space.lg} style={{ marginTop: space.xl, overflow: 'hidden' }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={tableStyle}>
                <thead>
                  <tr style={theadRowStyle}>
                    <th style={thStyle}>What</th>
                    <th style={thStyle}>Status</th>
                    <th style={{ ...thStyle, width: '45%' }}>How it was checked, or what it waits on</th>
                  </tr>
                </thead>
                <tbody>
                  {STATUS.map((r, i) => {
                    const look = STATE_LOOK[r.state];
                    return (
                      <tr key={r.what} style={{ background: i % 2 ? colors.bgSoft : 'transparent' }}>
                        <td style={{ ...tdStyle, color: colors.text }}>{r.what}</td>
                        <td style={tdStyle}>
                          <span
                            style={{
                              fontFamily: fonts.mono,
                              fontSize: fontSizes.xs,
                              padding: '0.15rem 0.55rem',
                              borderRadius: radii.full,
                              color: look.color,
                              background: look.bg,
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {look.label}
                          </span>
                        </td>
                        <td style={{ ...tdStyle, color: colors.textSecondary }}>{r.how}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </Container>
      </Band>

      {/* =========================== Closing CTA =========================== */}
      <section
        id="cta"
        style={{
          background: colors.surface,
          borderTop: `1px solid ${colors.border}`,
          paddingTop: space['3xl'],
          paddingBottom: space['3xl']
        }}
      >
        <Container narrow style={{ textAlign: 'center' }}>
          <HudLabel tone="magenta">Work with me</HudLabel>
          <h2
            style={{
              fontFamily: fonts.heading,
              fontSize: fontSizes['2xl'],
              fontWeight: fontWeights.bold,
              margin: `${space.md} 0 ${space.md}`,
              color: colors.text
            }}
          >
            AI in real spaces, measured.
          </h2>
          <p style={{ margin: 0, fontSize: fontSizes.md, color: colors.textSecondary, lineHeight: 1.6 }}>
            If you need AI that has to work in a real room, around real
            people, on hardware you own, I build that end to end, from the
            firmware to the model, and check it with instruments, not hope.
          </p>
          <div style={{ marginTop: space.xl, display: 'flex', gap: space.md, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Button as={Link} to="/contact" size="lg">
              Start a project →
            </Button>
            <Button as={Link} to="/projects" variant="secondary" size="lg">
              See other projects
            </Button>
          </div>
        </Container>
      </section>
    </>
  );
}

// ----------------------------- subcomponents ---------------------------- //

function BackLink() {
  return (
    <div style={{ paddingTop: space.lg }}>
      <Container>
        <Link
          to="/projects"
          style={{ color: colors.textSecondary, textDecoration: 'none', fontSize: fontSizes.sm, fontFamily: fonts.mono }}
        >
          ← All projects
        </Link>
      </Container>
    </div>
  );
}

function Band({ id, soft, children }) {
  return (
    <section
      id={id}
      style={{
        paddingTop: space['3xl'],
        paddingBottom: space['3xl'],
        background: soft ? colors.bgSoft : undefined,
        borderBottom: `1px solid ${colors.borderSubtle}`,
        scrollMarginTop: 80
      }}
    >
      {children}
    </section>
  );
}

function Narrow({ children, wide, inner }) {
  const body = <div style={{ maxWidth: wide ? '72ch' : '66ch' }}>{children}</div>;
  return inner ? body : <Container>{body}</Container>;
}

function TagRow({ tags }) {
  return (
    <div style={{ display: 'flex', gap: space.sm, flexWrap: 'wrap', marginTop: space.lg }}>
      {tags.map((tag) => (
        <span
          key={tag}
          style={{
            fontFamily: fonts.mono,
            fontSize: fontSizes.xs,
            padding: '0.2rem 0.6rem',
            background: colors.bg,
            border: `1px solid ${colors.border}`,
            borderRadius: radii.full,
            color: colors.textSecondary
          }}
        >
          {tag}
        </span>
      ))}
    </div>
  );
}

function Prose({ children }) {
  return (
    <div style={{ fontSize: fontSizes.md, lineHeight: 1.7, color: colors.textSecondary, fontFamily: fonts.body, marginTop: space.md }}>
      {children}
    </div>
  );
}

const h1Style = {
  fontFamily: fonts.heading,
  fontSize: 'clamp(2rem, 4vw, 3.25rem)',
  fontWeight: fontWeights.bold,
  lineHeight: 1.1,
  letterSpacing: '-0.02em',
  margin: `${space.md} 0 ${space.md}`,
  color: colors.text,
  maxWidth: '24ch'
};

const leadStyle = {
  margin: 0,
  maxWidth: '64ch',
  fontSize: fontSizes.lg,
  color: colors.textSecondary,
  lineHeight: 1.6
};

const smallNoteStyle = {
  margin: `${space.md} 0 0`,
  maxWidth: '64ch',
  fontSize: fontSizes.sm,
  color: colors.textMuted,
  lineHeight: 1.6
};

const sectionTitleStyle = {
  fontFamily: fonts.heading,
  fontSize: 'clamp(1.6rem, 3vw, 2.4rem)',
  fontWeight: fontWeights.bold,
  lineHeight: 1.15,
  letterSpacing: '-0.015em',
  margin: `${space.md} 0 0`,
  color: colors.text
};

const h3Style = {
  fontFamily: fonts.heading,
  fontSize: fontSizes.xl,
  fontWeight: fontWeights.semibold,
  margin: 0,
  color: colors.text
};

const proseListStyle = {
  margin: `${space.md} 0`,
  paddingLeft: space.lg,
  lineHeight: 1.7,
  display: 'grid',
  gap: space.sm
};

const tableStyle = {
  width: '100%',
  borderCollapse: 'collapse',
  fontFamily: fonts.body,
  fontSize: fontSizes.sm
};

const theadRowStyle = {
  color: colors.cyan,
  fontFamily: fonts.mono,
  fontSize: fontSizes.xs,
  textTransform: 'uppercase',
  letterSpacing: '0.08em'
};

const thStyle = {
  textAlign: 'left',
  padding: `${space.sm} ${space.md}`,
  borderBottom: `1px solid ${colors.border}`,
  fontWeight: fontWeights.semibold
};

const tdStyle = {
  padding: `${space.sm} ${space.md}`,
  borderBottom: `1px solid ${colors.borderSubtle}`,
  fontSize: fontSizes.sm,
  verticalAlign: 'top',
  lineHeight: 1.5
};
