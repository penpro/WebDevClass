// Penumbra Tech landing page, second pass.
//
// This version pulls in the streaming overlay's visual vocabulary so the
// website actually feels like Penumbra rather than a generic dark-mode
// portfolio. The signature elements:
//
//   * Eclipse SVG anchored to the right of the hero
//   * Starfield behind everything in the hero section
//   * Corner brackets framing the hero region
//   * HUD-style bracketed monospace eyebrow labels
//   * A real code panel below the hero (a verbatim snippet from
//     Aphelion's engine.rs) as visible proof of "real code, not
//     stock photos"
//   * Magenta highlight word in the headline (the "BeginPlay()" treatment)
//
// Below the hero the layout follows the original structure: a 4-card
// services grid, a featured-work row, and a closing CTA.

import { Link } from 'react-router-dom';
import {
  colors,
  fonts,
  fontSizes,
  fontWeights,
  radii,
  space
} from '../theme.js';
import Container from '../components/Container.jsx';
import Button from '../components/Button.jsx';
import Card from '../components/Card.jsx';
import Eclipse from '../components/Eclipse.jsx';
import Stars from '../components/Stars.jsx';
import CornerBrackets from '../components/CornerBrackets.jsx';
import HudLabel from '../components/HudLabel.jsx';
import CodePanel from '../components/CodePanel.jsx';
import SectionRail from '../components/SectionRail.jsx';
import useDocumentMeta from '../hooks/useDocumentMeta.js';

const HOME_SECTIONS = [
  { id: 'hero',         num: '00', label: 'Intro' },
  { id: 'code-proof',   num: '01', label: 'The code' },
  { id: 'engagements',  num: '02', label: 'Engagements' },
  { id: 'testimonial',  num: '03', label: 'Trust' },
  { id: 'services',     num: '04', label: 'What I do' },
  { id: 'featured',     num: '05', label: 'Featured work' },
  { id: 'deeper-reads', num: '06', label: 'Free resources' },
  { id: 'lets-talk',    num: '07', label: 'Book a Call' }
];

// One place to swap the Cal.com booking URL. Update once and every
// booking CTA on the site picks it up.
const CAL_BOOKING_URL = 'https://cal.com/wesley-weaver-avi7mu/30min';

// First named-client testimonial. Sourced direct from Ryan at 360 Auto,
// June 2026. Numbers (20-30 -> 40-50 calls/week) are his.
const RYAN_QUOTE =
  '"Heyo! Ryan from 360 Auto here. Our website was in shambles and Wes was able to redesign it and brought up the calls and car count from 20-30 up to 40-50 a week. He treated our website like his own and really knocked it out of the park."';

const POC_OFFERS = [
  {
    badge: 'Start here',
    price: '$5K',
    title: 'Diagnostic Week',
    body:
      'A short, focused engagement to find your actual constraint and put a written plan against it. One week digging through your stack, your data, and the workflow you want AI to take over, then measuring what a model can and cannot do on it. End the week with a written plan plus a fixed-price build quote. The fee rolls into the build credit if we move forward; the plan is yours either way.',
    bestFor:
      'You think you know what is wrong, but you want a senior eye on it before committing to a 4-6 week sprint.'
  },
  {
    badge: 'Most common',
    price: '$10K – $25K',
    title: 'Build Sprint',
    body:
      '4-6 weeks of fixed-scope work with weekly demos. Half paid up front, half on acceptance. The second half is not owed if week-one deliverables miss the agreed criteria. Typical scopes: a private LLM deployment on your own hardware, an eval harness for a model you already use, an agent that drives an internal tool, a customer portal or backend rescue.',
    bestFor:
      'You have a defined project and you want it shipped reliably without having to manage it daily.'
  },
  {
    badge: 'Ongoing',
    price: '$250 / hr',
    title: 'Retainer',
    body:
      'Block-of-hours arrangement for ongoing operations, on-call backstop, smaller asks, or the long-tail mode after a build engagement wraps. Hours roll month to month; no minimum monthly commitment.',
    bestFor:
      'You want a senior engineer on speed-dial without hiring full-time.'
  }
];

const SERVICES = [
  {
    icon: ShieldIcon,
    title: 'Private AI deployment',
    body:
      'LLM systems that run on your own hardware, so client and patient data never leaves the building. Built on my own open-source apps, already in use at a law office.'
  },
  {
    icon: ChartIcon,
    title: 'AI research & evals',
    body:
      'Before anyone trusts a model with real work, I measure it: determinism checks, eval sets, baselines, and an honest report, including when the answer is that it does not help.'
  },
  {
    icon: ChipIcon,
    title: 'Agents & automation',
    body:
      'Agents that drive real software: MCP servers, agent-run test harnesses, and multi-agent code audits that found 9 critical defects across a 500+ file codebase.'
  },
  {
    icon: CloudIcon,
    title: 'Everything around the model',
    body:
      'The web apps, AWS backends, networks, and reliability work a deployment needs, from ten years of production installs with zero callbacks.'
  }
];

const FEATURED = [
  {
    to: '/projects/aphelion',
    badge: 'AI product · private deployment',
    title: 'Aphelion: local AI desktop app',
    body:
      'Runs language models entirely on your own machine: no cloud, no account, no telemetry. Picks a model sized to your GPU, answers from documents you grant it, and is in use at a law office to keep client information out of the cloud. Open source, MIT.'
  },
  {
    to: '/projects/jarvis',
    badge: 'AI in real spaces · voice AI',
    title: 'Jarvis: AI in a lived-in house',
    body:
      'AI that has to work in real rooms, not a chat window. Whisper, a local Qwen2.5 3B model and a Piper voice run on my own CPU, with an echo canceller I measured and room boards running firmware I wrote. Apart from streaming music, none of it needs the internet. The write-up includes a 3D twin of the next house you can turn and light, simulated in your browser.'
  },
  {
    to: '/syzygy',
    badge: 'AI research · open access',
    title: 'Syzygy: PolicyPad, free and local',
    body:
      'An independent, from-scratch rebuild of PolicyPad, a University of Washington research tool (CHI 2026) for writing the rules an AI follows, together. The original needs paid editor, cloud, and model subscriptions; Syzygy aims to run free, with no account, on your own GPU. The local AI workspace ships today; shared policy drafting is in progress.'
  },
  {
    href: 'https://github.com/penpro/Precognition',
    badge: 'AI research · evaluation',
    title: 'Precognition: can a model predict its own output?',
    body:
      'An eval harness on SDXL testing whether cheap internal signals can rank prompts before paying for a full generation. Determinism gates first, a measured judge, and a research log that reports the negative results too.'
  }
];

// Real snippet from Aphelion's engine.rs (github.com/penpro/Aphelion,
// frontend/src-tauri/src/engine.rs): starts the bundled llama.cpp server
// on loopback with a context window sized to the GPU. Verbatim, not a mock.
const HERO_CODE = `pub(crate) fn spawn_engine(app: &tauri::AppHandle, model: &Path) -> Option<Child> {
    let exe = llama_server_path(app)?;
    // Size the KV-cache context to detected VRAM — a 32K context is multiple GB on top of the
    // model weights and can OOM smaller cards. Unknown VRAM falls back to the previous 32K.
    let ctx: &str = match vram_total_mb() {
        Some(mb) if mb < 7000 => "4096",
        Some(mb) if mb < 11000 => "8192",
        Some(mb) if mb < 20000 => "16384",
        _ => "32768",
    };
    let mut cmd = Command::new(&exe);
    cmd.args([
        "-m",
        &model.to_string_lossy(),
        "--host",
        "127.0.0.1",
        "--port",
        &LLAMA_PORT.to_string(),
        "-ngl",
        "999",
        "-c",
        ctx,
        "--reasoning",
        "off",
    ]);
    // Don't inherit the parent's stdio: a chatty llama-server would fill its pipe buffer and
    // deadlock if nobody drains it. We read status over HTTP, not stdout.
    cmd.stdout(Stdio::null()).stderr(Stdio::null());`;

export default function PenumbraHome() {
  useDocumentMeta({
    title: 'Penumbra Tech | Applied AI research and private AI deployment',
    description:
      "Applied AI practice of Wesley Weaver Jr. Private LLM deployments that keep your data on your own hardware, eval-first AI research, agents and automation, plus the web, cloud, and infrastructure around them. $5K Diagnostic Week, $10K-25K Build Sprint, $250/hr retainer.",
    canonical: 'https://penumbra-tech.com/'
  });
  return (
    <>
      <SectionRail sections={HOME_SECTIONS} />

      {/* ============================== Hero ============================== */}
      <section
        id="hero"
        style={{
          position: 'relative',
          overflow: 'hidden',
          paddingTop: space['4xl'],
          paddingBottom: space['4xl'],
          minHeight: '78vh',
          display: 'flex',
          alignItems: 'center',
          borderBottom: `1px solid ${colors.borderSubtle}`
        }}
      >
        <Stars density={220} heroDensity={20} colorTint="mixed" />
        <CornerBrackets size={36} inset={32} />

        {/* Eclipse positioned to the right, partially off-canvas so it
            reads as a presence rather than a literal logo placement.
            On narrow viewports it slides further off and dims. */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            right: '-12%',
            top: '50%',
            transform: 'translateY(-50%)',
            pointerEvents: 'none',
            zIndex: 0
          }}
          className="penumbra-eclipse-wrap"
        >
          <Eclipse size={620} glow={84} />
        </div>

        <Container style={{ position: 'relative', zIndex: 1, width: '100%' }}>
          <div style={{ maxWidth: '36rem' }}>
            <HudLabel tone="cyan" live>
              Applied AI · research and deployment
            </HudLabel>

            <h1
              style={{
                fontFamily: fonts.heading,
                fontSize: 'clamp(2.5rem, 5.5vw, 5rem)',
                fontWeight: fontWeights.bold,
                lineHeight: 1.04,
                letterSpacing: '-0.025em',
                margin: `${space.lg} 0 0`,
                color: colors.text
              }}
            >
              Private AI.{' '}
              <span
                style={{
                  color: colors.magenta,
                  textShadow: `0 0 28px rgba(192, 132, 252, 0.45)`,
                  whiteSpace: 'nowrap'
                }}
              >
                Actually deployed.
              </span>
            </h1>

            <p
              style={{
                marginTop: space.lg,
                maxWidth: '38rem',
                fontSize: fontSizes.lg,
                lineHeight: 1.6,
                color: colors.textSecondary
              }}
            >
              Penumbra Tech is the applied AI practice of Wesley
              Weaver Jr.{' '}
              <strong style={{ color: colors.text }}>
                I research how models behave, then deploy them where the
                data can&apos;t leave the building
              </strong>: local LLM systems built on my own open-source
              apps, eval harnesses that measure before anyone trusts a
              result, and the software, cloud, and network infrastructure
              around them. Alongside the practice, I&apos;m finishing my CS
              degree and preparing to go straight into a PhD, researching
              how to put AI tools in everyone&apos;s hands, not only the
              hands of those who can pay for the cloud.
            </p>

            <div
              style={{
                display: 'flex',
                gap: space.md,
                marginTop: space.xl,
                flexWrap: 'wrap'
              }}
            >
              <Button as={Link} to="/contact" size="lg">
                Start a project →
              </Button>
              <Button as={Link} to="/projects/aphelion" variant="secondary" size="lg">
                See the AI work
              </Button>
            </div>
          </div>
        </Container>

        {/* Hide the eclipse on narrow viewports, at phone widths the
            hero text needs the full canvas. */}
        <style>{`
          @media (max-width: 900px) {
            .penumbra-eclipse-wrap { opacity: 0.18; right: -30%; }
          }
        `}</style>
      </section>

      {/* ====================== Code panel "proof" ===================== */}
      <section
        id="code-proof"
        style={{
          background: colors.bgSoft,
          paddingTop: space['3xl'],
          paddingBottom: space['3xl'],
          borderBottom: `1px solid ${colors.borderSubtle}`,
          position: 'relative',
          overflow: 'hidden'
        }}
      >
        <Container>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.15fr)',
              gap: space['2xl'],
              alignItems: 'center'
            }}
            className="penumbra-code-grid"
          >
            <div>
              <HudLabel tone="corona">Engineering, not slides</HudLabel>
              <h2
                style={{
                  fontFamily: fonts.heading,
                  fontSize: 'clamp(1.75rem, 3.5vw, 2.75rem)',
                  fontWeight: fontWeights.bold,
                  lineHeight: 1.15,
                  letterSpacing: '-0.02em',
                  margin: `${space.md} 0 ${space.md}`,
                  color: colors.text
                }}
              >
                The actual code I write.
              </h2>
              <p
                style={{
                  margin: 0,
                  fontSize: fontSizes.md,
                  color: colors.textSecondary,
                  lineHeight: 1.6,
                  maxWidth: '40ch'
                }}
              >
                This is a real function from Aphelion, my local AI
                app: it starts the model server on loopback only, so
                nothing is reachable off the machine, and sizes the
                context window to the GPU so a smaller card doesn&apos;t
                run out of memory. Private deployment comes down to
                details like these.
              </p>
              <div style={{ marginTop: space.lg, display: 'flex', gap: space.md, flexWrap: 'wrap' }}>
                <Button
                  as={Link}
                  to="/projects/aphelion"
                  variant="secondary"
                  size="sm"
                >
                  Read the case study →
                </Button>
                <Button
                  as="a"
                  href="https://github.com/penpro/Aphelion"
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="ghost"
                  size="sm"
                >
                  Source on GitHub ↗
                </Button>
              </div>
            </div>
            <div style={{ minWidth: 0 }}>
              <CodePanel
                filename="engine.rs"
                language="rust"
                code={HERO_CODE}
                status="SHIPPED"
                maxHeight="420px"
              />
            </div>
          </div>
          <style>{`
            @media (max-width: 900px) {
              .penumbra-code-grid {
                grid-template-columns: 1fr !important;
                gap: 2rem !important;
              }
            }
          `}</style>
        </Container>
      </section>

      {/* ============================ Engagements ============================ */}
      <section
        id="engagements"
        style={{
          paddingTop: space['3xl'],
          paddingBottom: space['3xl'],
          borderBottom: `1px solid ${colors.borderSubtle}`,
          position: 'relative',
          background: colors.surface
        }}
      >
        <Container>
          <SectionHeading
            eyebrow="How engagements start"
            title="Three ways to work together"
            body="Concrete shapes with concrete prices. Pick one, or ask me which fits and I'll tell you if neither does."
            tone="cyan"
          />
          <div
            style={{
              display: 'grid',
              gridTemplateColumns:
                'repeat(auto-fit, minmax(280px, 1fr))',
              gap: space.lg,
              marginTop: space['2xl']
            }}
          >
            {POC_OFFERS.map((offer) => (
              <Card key={offer.title} variant="accent" padding={space.lg}>
                <span
                  style={{
                    fontFamily: fonts.mono,
                    fontSize: fontSizes.xs,
                    color: colors.cyan,
                    textTransform: 'uppercase',
                    letterSpacing: '0.12em'
                  }}
                >
                  {offer.badge}
                </span>
                <div
                  style={{
                    fontFamily: fonts.heading,
                    fontSize: fontSizes['2xl'],
                    fontWeight: fontWeights.bold,
                    color: colors.text,
                    marginTop: space.xs,
                    letterSpacing: '-0.01em'
                  }}
                >
                  {offer.price}
                </div>
                <h3
                  style={{
                    fontFamily: fonts.heading,
                    fontSize: fontSizes.lg,
                    fontWeight: fontWeights.semibold,
                    color: colors.text,
                    margin: `${space.xs} 0 ${space.sm}`
                  }}
                >
                  {offer.title}
                </h3>
                <p
                  style={{
                    margin: 0,
                    fontSize: fontSizes.sm,
                    lineHeight: 1.65,
                    color: colors.textSecondary
                  }}
                >
                  {offer.body}
                </p>
                <p
                  style={{
                    margin: `${space.md} 0 0`,
                    fontFamily: fonts.mono,
                    fontSize: fontSizes.xs,
                    color: colors.textMuted,
                    lineHeight: 1.55,
                    paddingTop: space.md,
                    borderTop: `1px dashed ${colors.borderSubtle}`
                  }}
                >
                  <strong style={{ color: colors.textSecondary, fontWeight: fontWeights.semibold }}>
                    Best for:
                  </strong>{' '}
                  {offer.bestFor}
                </p>
              </Card>
            ))}
          </div>
          <div
            style={{
              marginTop: space['2xl'],
              display: 'flex',
              gap: space.md,
              justifyContent: 'center',
              flexWrap: 'wrap'
            }}
          >
            <Button
              as="a"
              href={CAL_BOOKING_URL}
              target="_blank"
              rel="noreferrer noopener"
              size="lg"
            >
              Book a 30-min intro →
            </Button>
            <Button as={Link} to="/contact" variant="secondary" size="lg">
              Send a written brief
            </Button>
          </div>
          <p
            style={{
              marginTop: space.lg,
              fontFamily: fonts.mono,
              fontSize: fontSizes.xs,
              color: colors.textMuted,
              textAlign: 'center',
              letterSpacing: '0.04em',
              textTransform: 'uppercase'
            }}
          >
            Next intake window opens within ~2 weeks of intro call
          </p>
        </Container>
      </section>

      {/* =========================== Testimonial =========================== */}
      <section
        id="testimonial"
        style={{
          paddingTop: space['3xl'],
          paddingBottom: space['3xl'],
          borderBottom: `1px solid ${colors.borderSubtle}`,
          position: 'relative'
        }}
      >
        <Container narrow>
          <HudLabel tone="magenta">From the client side</HudLabel>
          <blockquote
            style={{
              margin: `${space.lg} 0 0`,
              padding: 0,
              fontFamily: fonts.heading,
              fontSize: fontSizes.xl,
              lineHeight: 1.4,
              color: colors.text,
              letterSpacing: '-0.01em',
              fontStyle: 'normal'
            }}
          >
            {RYAN_QUOTE}
          </blockquote>
          <p
            style={{
              margin: `${space.lg} 0 0`,
              fontSize: fontSizes.sm,
              color: colors.textSecondary,
              lineHeight: 1.55
            }}
          >
            Ryan, owner ·{' '}
            <a
              href="https://www.repair360auto.com/"
              target="_blank"
              rel="noreferrer noopener"
              style={{ color: colors.accent, textDecoration: 'none' }}
            >
              360 Auto
            </a>{' '}
            · Port Orchard, WA
          </p>
          <p
            style={{
              margin: `${space.sm} 0 0`,
              fontSize: fontSizes.xs,
              fontFamily: fonts.mono,
              color: colors.textMuted,
              letterSpacing: '0.04em'
            }}
          >
            Read the full engineering writeup:{' '}
            <Link
              to="/projects/repair360-auto"
              style={{ color: colors.cyan, textDecoration: 'none' }}
            >
              Repair360 case study →
            </Link>
          </p>
        </Container>
      </section>

      {/* =========================== Services =========================== */}
      <section
        id="services"
        style={{
          paddingTop: space['3xl'],
          paddingBottom: space['3xl'],
          borderBottom: `1px solid ${colors.borderSubtle}`,
          position: 'relative'
        }}
      >
        <Container>
          <SectionHeading
            eyebrow="What I do"
            title="AI research and deployment, end to end"
            body="Most AI projects stall between the demo and production. I take the whole path: measure what the model can do, deploy it where your data lives, and build everything it has to plug into."
          />

          <div
            style={{
              display: 'grid',
              gridTemplateColumns:
                'repeat(auto-fit, minmax(240px, 1fr))',
              gap: space.lg,
              marginTop: space['2xl']
            }}
          >
            {SERVICES.map((service) => (
              <Card key={service.title} variant="accent">
                <service.icon />
                <h3
                  style={{
                    fontFamily: fonts.heading,
                    fontSize: fontSizes.lg,
                    fontWeight: fontWeights.semibold,
                    marginTop: space.md,
                    marginBottom: space.sm,
                    color: colors.text
                  }}
                >
                  {service.title}
                </h3>
                <p
                  style={{
                    margin: 0,
                    fontSize: fontSizes.sm,
                    lineHeight: 1.6,
                    color: colors.textSecondary
                  }}
                >
                  {service.body}
                </p>
              </Card>
            ))}
          </div>

          <div style={{ marginTop: space.xl, textAlign: 'center' }}>
            <Button as={Link} to="/services" variant="ghost">
              Detailed services breakdown →
            </Button>
          </div>
        </Container>
      </section>

      {/* ========================== Featured work ========================== */}
      <section
        id="featured"
        style={{
          paddingTop: space['3xl'],
          paddingBottom: space['3xl']
        }}
      >
        <Container>
          <SectionHeading
            eyebrow="Featured work"
            title="Evidence, not promises"
            body="Shipped products and published research, with the source open. Click through to the real working software and the numbers."
            tone="corona"
          />

          <div
            style={{
              display: 'grid',
              // Four cards: two per row on desktop, one per row below ~890px.
              gridTemplateColumns:
                'repeat(auto-fit, minmax(min(100%, 420px), 1fr))',
              gap: space.lg,
              marginTop: space['2xl']
            }}
          >
            {FEATURED.map((item) => (
              <Card key={item.to || item.href} interactive>
                <FeaturedLink
                  item={item}
                  style={{
                    color: 'inherit',
                    textDecoration: 'none',
                    display: 'block'
                  }}
                >
                  <span
                    style={{
                      fontFamily: fonts.mono,
                      fontSize: fontSizes.xs,
                      color: colors.cyan,
                      textTransform: 'uppercase',
                      letterSpacing: '0.12em'
                    }}
                  >
                    {item.badge}
                  </span>
                  <h3
                    style={{
                      fontFamily: fonts.heading,
                      fontSize: fontSizes.lg,
                      fontWeight: fontWeights.semibold,
                      margin: `${space.sm} 0`,
                      color: colors.text
                    }}
                  >
                    {item.title}
                  </h3>
                  <p
                    style={{
                      margin: 0,
                      fontSize: fontSizes.sm,
                      lineHeight: 1.6,
                      color: colors.textSecondary
                    }}
                  >
                    {item.body}
                  </p>
                  <span
                    style={{
                      display: 'inline-block',
                      marginTop: space.md,
                      color: colors.accent,
                      fontSize: fontSizes.sm,
                      fontWeight: fontWeights.semibold
                    }}
                  >
                    {item.href ? 'Open on GitHub ↗' : 'Open the case study →'}
                  </span>
                </FeaturedLink>
              </Card>
            ))}
          </div>

          <div style={{ marginTop: space.xl, textAlign: 'center' }}>
            <Button as={Link} to="/projects" variant="ghost">
              All projects →
            </Button>
          </div>
        </Container>
      </section>

      {/* =========================== Deeper reads =========================== */}
      <section
        id="deeper-reads"
        style={{
          paddingTop: space['2xl'],
          paddingBottom: space['3xl'],
          borderTop: `1px solid ${colors.borderSubtle}`
        }}
      >
        <Container>
          <SectionHeading
            eyebrow="Three free resources"
            title="Pick whichever question you arrived with."
            body="Most prospects arrive with one of three unasked questions: what does this cost, why pay for an engineer when an LLM exists, or could I just do this myself. There's a long-form answer for each, so the 30-min intro can be about your project instead."
            tone="magenta"
          />
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: space.lg,
              marginTop: space['2xl']
            }}
          >
            <Card interactive padding={space.lg}>
              <Link
                to="/stack"
                style={{ color: 'inherit', textDecoration: 'none', display: 'block' }}
              >
                <span
                  style={{
                    fontFamily: fonts.mono,
                    fontSize: fontSizes.xs,
                    color: colors.cyan,
                    textTransform: 'uppercase',
                    letterSpacing: '0.12em'
                  }}
                >
                  &quot;What does all this cost?&quot;
                </span>
                <h3
                  style={{
                    fontFamily: fonts.heading,
                    fontSize: fontSizes.lg,
                    fontWeight: fontWeights.semibold,
                    color: colors.text,
                    margin: `${space.sm} 0`,
                    letterSpacing: '-0.005em'
                  }}
                >
                  Under the hood: every line of the AWS bill.
                </h3>
                <p
                  style={{
                    margin: 0,
                    color: colors.textSecondary,
                    fontSize: fontSizes.sm,
                    lineHeight: 1.65
                  }}
                >
                  Why this stack runs at ~$15/month, what Wix / Squarespace
                  / Shopify charge for the same feature set, and the
                  reason the gap exists. Cost transparency as a deliverable.
                </p>
                <span
                  style={{
                    display: 'inline-block',
                    marginTop: space.md,
                    color: colors.accent,
                    fontSize: fontSizes.sm,
                    fontWeight: fontWeights.semibold
                  }}
                >
                  See the breakdown →
                </span>
              </Link>
            </Card>
            <Card interactive padding={space.lg}>
              <Link
                to="/judgment"
                style={{ color: 'inherit', textDecoration: 'none', display: 'block' }}
              >
                <span
                  style={{
                    fontFamily: fonts.mono,
                    fontSize: fontSizes.xs,
                    color: colors.magenta,
                    textTransform: 'uppercase',
                    letterSpacing: '0.12em'
                  }}
                >
                  &quot;Why not just use an LLM?&quot;
                </span>
                <h3
                  style={{
                    fontFamily: fonts.heading,
                    fontSize: fontSizes.lg,
                    fontWeight: fontWeights.semibold,
                    color: colors.text,
                    margin: `${space.sm} 0`,
                    letterSpacing: '-0.005em'
                  }}
                >
                  The judgement is the product.
                </h3>
                <p
                  style={{
                    margin: 0,
                    color: colors.textSecondary,
                    fontSize: fontSizes.sm,
                    lineHeight: 1.65
                  }}
                >
                  Seven real incidents where accepting the model&apos;s
                  first answer would have shipped a bug, a crash, or a
                  wasted afternoon. What the engineer adds, with receipts.
                </p>
                <span
                  style={{
                    display: 'inline-block',
                    marginTop: space.md,
                    color: colors.accent,
                    fontSize: fontSizes.sm,
                    fontWeight: fontWeights.semibold
                  }}
                >
                  Read the case →
                </span>
              </Link>
            </Card>
            <Card interactive padding={space.lg}>
              <Link
                to="/guide"
                style={{ color: 'inherit', textDecoration: 'none', display: 'block' }}
              >
                <span
                  style={{
                    fontFamily: fonts.mono,
                    fontSize: fontSizes.xs,
                    color: colors.accent,
                    textTransform: 'uppercase',
                    letterSpacing: '0.12em'
                  }}
                >
                  &quot;Should I just do this myself?&quot;
                </span>
                <h3
                  style={{
                    fontFamily: fonts.heading,
                    fontSize: fontSizes.lg,
                    fontWeight: fontWeights.semibold,
                    color: colors.text,
                    margin: `${space.sm} 0`,
                    letterSpacing: '-0.005em'
                  }}
                >
                  The whole playbook. Free, downloadable.
                </h3>
                <p
                  style={{
                    margin: 0,
                    color: colors.textSecondary,
                    fontSize: fontSizes.sm,
                    lineHeight: 1.65
                  }}
                >
                  Every step from AWS signup to working production
                  site, with the honest part about the 80 hours
                  it takes and the maintenance bill that follows.
                  Save as PDF, take it with you.
                </p>
                <span
                  style={{
                    display: 'inline-block',
                    marginTop: space.md,
                    color: colors.accent,
                    fontSize: fontSizes.sm,
                    fontWeight: fontWeights.semibold
                  }}
                >
                  Open the guide →
                </span>
              </Link>
            </Card>
          </div>
        </Container>
      </section>

      {/* =========================== Closing CTA =========================== */}
      <section
        id="lets-talk"
        style={{
          background: colors.surface,
          borderTop: `1px solid ${colors.border}`,
          paddingTop: space['3xl'],
          paddingBottom: space['3xl']
        }}
      >
        <Container narrow style={{ textAlign: 'center' }}>
          <HudLabel tone="magenta">Let&apos;s talk</HudLabel>
          <h2
            style={{
              fontFamily: fonts.heading,
              fontSize: fontSizes['2xl'],
              fontWeight: fontWeights.bold,
              margin: `${space.md} 0 0`,
              color: colors.text
            }}
          >
            Have something tangled you want untangled?
          </h2>
          <p
            style={{
              marginTop: space.md,
              fontSize: fontSizes.md,
              color: colors.textSecondary,
              lineHeight: 1.6
            }}
          >
            Send a quick note describing what you&apos;re building or
            what&apos;s stuck. I&apos;ll reply with whether I think I can
            help. No commitment, no template-bot follow-up sequence.
          </p>
          <div
            style={{
              marginTop: space.xl,
              display: 'flex',
              gap: space.md,
              justifyContent: 'center',
              flexWrap: 'wrap'
            }}
          >
            <Button
              as="a"
              href={CAL_BOOKING_URL}
              target="_blank"
              rel="noreferrer noopener"
              size="lg"
            >
              Book a 30-min intro →
            </Button>
            <Button as={Link} to="/contact" variant="secondary" size="lg">
              Send a written brief
            </Button>
          </div>
        </Container>
      </section>
    </>
  );
}

// -------------------------------------------------------------------- //
// Small bits.

// Featured cards link to an internal route (`to`) or an external URL
// (`href`, opened in a new tab).
function FeaturedLink({ item, style, children }) {
  if (item.href) {
    return (
      <a href={item.href} target="_blank" rel="noopener noreferrer" style={style}>
        {children}
      </a>
    );
  }
  return (
    <Link to={item.to} style={style}>
      {children}
    </Link>
  );
}

function SectionHeading({ eyebrow, title, body, tone = 'cyan' }) {
  return (
    <div style={{ maxWidth: '60ch' }}>
      <HudLabel tone={tone}>{eyebrow}</HudLabel>
      <h2
        style={{
          fontFamily: fonts.heading,
          fontSize: fontSizes['2xl'],
          fontWeight: fontWeights.bold,
          margin: `${space.md} 0 ${space.md}`,
          color: colors.text,
          letterSpacing: '-0.01em'
        }}
      >
        {title}
      </h2>
      <p
        style={{
          margin: 0,
          fontSize: fontSizes.md,
          color: colors.textSecondary,
          lineHeight: 1.6
        }}
      >
        {body}
      </p>
    </div>
  );
}

// Service icons rebuilt as cleaner geometric forms, the previous
// gamepad and a few others were squished. These all share the same
// 22px viewBox so they line up in the card grid.
function IconWrap({ children }) {
  return (
    <div
      style={{
        width: 44,
        height: 44,
        borderRadius: radii.md,
        background: colors.accentMuted,
        border: `1px solid ${colors.accentBorder}`,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: colors.accent,
        boxShadow: `0 0 16px rgba(94, 234, 212, 0.25) inset`
      }}
    >
      {children}
    </div>
  );
}


function CloudIcon() {
  return (
    <IconWrap>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path
          d="M7 18 a4 4 0 0 1 -1 -7.8 a5 5 0 0 1 9.8 -1.2 A4 4 0 0 1 18 18 Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      </svg>
    </IconWrap>
  );
}


// Bar chart with a rising line: measurement / evals.
function ChartIcon() {
  return (
    <IconWrap>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <line x1="4" y1="20" x2="20" y2="20" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        <rect x="5.5" y="13" width="3" height="5" rx="0.6" stroke="currentColor" strokeWidth="1.5" />
        <rect x="10.5" y="9" width="3" height="9" rx="0.6" stroke="currentColor" strokeWidth="1.5" />
        <rect x="15.5" y="5" width="3" height="13" rx="0.6" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </IconWrap>
  );
}

// Processor with pins: agents / automation.
function ChipIcon() {
  return (
    <IconWrap>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <rect x="6" y="6" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.7" />
        <rect x="9.5" y="9.5" width="5" height="5" rx="0.8" stroke="currentColor" strokeWidth="1.4" />
        {[9, 12, 15].map((p) => (
          <g key={p} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
            <line x1={p} y1="3" x2={p} y2="6" />
            <line x1={p} y1="18" x2={p} y2="21" />
            <line x1="3" y1={p} x2="6" y2={p} />
            <line x1="18" y1={p} x2="21" y2={p} />
          </g>
        ))}
      </svg>
    </IconWrap>
  );
}

function ShieldIcon() {
  return (
    <IconWrap>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path
          d="M12 3 L20 6 V12 a8 8 0 0 1 -8 8 a8 8 0 0 1 -8 -8 V6 Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="M9 12 l2 2 l4 -4"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </IconWrap>
  );
}
