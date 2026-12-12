// The Corvid House as the demo plays it: every light and speaker the hub's
// simulated house has, with the same rooms and starting states, and the two
// scenes. Everything here is a simulation that lives in the page. There is
// no hub behind it, no address, no device id, and nothing is sent anywhere.
//
// Rooms use the hub's room names ("living room", "upper bath"), which is
// what house_map.json's rooms point at in their `hub` field.

// [room, name, kind, initial, accent]
//   initial for a light: [on, brightness, colour hex | kelvin number]
//   initial for a speaker: [playing, volume, what it plays]
//   accent: a mood light, left out of the room's single Lights switch
const DEVICES = [
  ['living room', 'Living Ceiling', 'light', [true, 40, 2700]],
  ['living room', 'Beam Wash', 'light', [true, 70, '3b9eff'], true],
  ['living room', 'Living Room Sonos', 'speaker', [true, 22, 'Evening Jazz']],
  ['kitchen', 'Kitchen Ceiling', 'light', [true, 80, 3000]],
  ['kitchen', 'Island Pendants', 'light', [true, 55, 2700]],
  ['kitchen', 'Cabinet Glow', 'light', [true, 60, 'ffb46e'], true],
  ['spa', 'Spa Ceiling', 'light', [true, 25, 2700]],
  ['spa', 'Niche Glow', 'light', [true, 80, '00e6c8'], true],
  ['spa', 'Spa Sonos', 'speaker', [false, 18, 'Spa Ambient']],
  ['upper bath', 'Vanity', 'light', [false, 70, 4000]],
  ['upper bedroom', 'Bedroom Ceiling', 'light', [false, 60, 2700]],
  ['upper bedroom', 'Bedside Lamps', 'light', [true, 20, 2700], true],
  ['upper bedroom', 'Bedroom Sonos', 'speaker', [false, 15, 'Rainy Day']],
  ['deck', 'Deck Rail', 'light', [true, 35, 'ffb46e']],
  ['lounge', 'Lounge Ceiling', 'light', [true, 50, 2700]],
  ['lounge', 'Fireplace Wash', 'light', [true, 55, 'ff6000'], true],
  ['lounge', 'Lounge Sonos', 'speaker', [true, 30, 'Deep House']],
  ['den', 'Den Ceiling', 'light', [false, 60, 2700]],
  ['den', 'Den Lamp', 'light', [true, 45, 'b090ff'], true],
  ['lower bedroom', 'Bedroom Ceiling', 'light', [false, 60, 2700]],
  ['lower bedroom', 'Bedside Lamp', 'light', [true, 18, 2700], true],
  ['hall', 'Hall Ceiling 1', 'light', [true, 30, 2700]],
  ['hall', 'Hall Ceiling 2', 'light', [true, 30, 2700]],
  ['lower bath', 'Vanity', 'light', [false, 70, 4000]],
  ['study', 'Study Ceiling', 'light', [true, 65, 4000]],
  ['study', 'Desk Strip', 'light', [true, 80, '3b9eff'], true],
  ['tool shed', 'Tool Shed Light', 'light', [false, 100, 4000]],
  ['storage', 'Storage Light', 'light', [false, 100, 4000]]
];

export function initialDevices() {
  return DEVICES.map(([room, name, kind, ini, accent], i) => {
    const key = `d${i}`;
    if (kind === 'speaker') {
      return { key, room, name, kind, playing: ini[0], volume: ini[1], favorite: ini[2] };
    }
    const [on, brightness, c] = ini;
    return {
      key,
      room,
      name,
      kind,
      main: !accent,
      on,
      brightness,
      color: typeof c === 'string' ? c : null,
      kelvin: typeof c === 'number' ? c : null
    };
  });
}

// The colours a light can be set to in the demo (the hub's room screen has
// twelve; these are the ones that read well on the model).
export const SWATCHES = [
  { label: 'Warm white', kelvin: 2700 },
  { label: 'White', kelvin: 4000 },
  { label: 'Red', color: 'ff2a2a' },
  { label: 'Amber', color: 'ffb46e' },
  { label: 'Magenta', color: 'ff4fd8' },
  { label: 'Violet', color: 'b090ff' },
  { label: 'Blue', color: '3b9eff' },
  { label: 'Teal', color: '00e6c8' }
];

// Scenes, as the hub's simulated house has them: a colour walks from room to
// room, and when it is over every light goes back to how it was.
export const SCENES = [
  {
    id: 'red',
    name: 'Red Spirit',
    about: 'A red presence drifts through the upper floor three times.',
    repeat: 3,
    cycle: 6.5,
    color: 'ff0000',
    rooms: ['living room', 'kitchen', 'upper bedroom', 'upper bath', 'spa'],
    step: 1.25,
    hold: 1.0
  },
  {
    id: 'blue',
    name: 'Blue Tide',
    about: 'A blue wash rolls through the lower floor twice.',
    repeat: 2,
    cycle: 4.25,
    color: '3b9eff',
    rooms: ['lounge', 'hall', 'study'],
    step: 1.25,
    hold: 1.0
  }
];

// What colour a light shows, as [r, g, b] 0..255. Whites are given the warm
// tint the hub's screens use, cooler as the colour temperature rises.
const WARM = [255, 211, 161];
const COOL = [238, 243, 255];
export function rgbOfLight(d) {
  if (d.color) {
    const n = parseInt(d.color, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const k = d.kelvin || 2700;
  const t = Math.min(1, Math.max(0, (k - 3000) / 3500));
  return WARM.map((w, i) => Math.round(w + (COOL[i] - w) * t));
}
export const cssRgb = (c) => `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
