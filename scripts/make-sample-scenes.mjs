// Generates the SVG scenes of the sample lesson (lessons/packet-travel/scenes/).
//
// Scenes use only the Studio's theme classes (nw-device, nw-link, nw-label…)
// instead of fixed colours, so they render correctly in the dark and light
// themes. Element ids are what lesson.json refers to; keep them in sync.
//
// Usage: node scripts/make-sample-scenes.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "../lessons/packet-travel/scenes");

const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">\n${body}\n</svg>\n`;
const label = (x, y, text, cls = "nw-label") =>
  `<text class="${cls}" x="${x}" y="${y}" text-anchor="middle">${text}</text>`;

// ---------- network.svg ----------
// Device centres. The packet is drawn at host-a; lesson.json moves it with
// offsets relative to that position (switch +340,0; R1 +670,-120;
// R2 +1000,0; server +1340,0).
const D = {
  hostA: [130, 320],
  sw: [470, 320],
  r1: [800, 200],
  r3: [800, 450],
  r2: [1130, 320],
  serverB: [1470, 320],
};

const link = (id, [x1, y1], [x2, y2]) =>
  `<line id="${id}" class="nw-link" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;

const router = (id, [cx, cy], name) => `  <g id="${id}">
    <circle class="nw-router" cx="${cx}" cy="${cy}" r="58"/>
    <path class="nw-router-arrows" d="M${cx - 26} ${cy - 10} h52 m-12 -12 l12 12 l-12 12 M${cx + 26} ${cy + 14} h-52 m12 -12 l-12 12 l12 12"/>
    ${label(cx, cy + 96, name)}
  </g>`;

const network = svg(
  1600,
  640,
  `  <g id="links">
    ${link("link-a-sw", D.hostA, D.sw)}
    ${link("link-sw-r1", D.sw, D.r1)}
    ${link("link-sw-r3", D.sw, D.r3)}
    ${link("link-r1-r2", D.r1, D.r2)}
    ${link("link-r3-r2", D.r3, D.r2)}
    ${link("link-r2-b", D.r2, D.serverB)}
  </g>
  <g id="host-a">
    <rect class="nw-device" x="${D.hostA[0] - 80}" y="${D.hostA[1] - 50}" width="160" height="96" rx="10"/>
    <rect class="nw-device" x="${D.hostA[0] - 96}" y="${D.hostA[1] + 46}" width="192" height="14" rx="5"/>
    ${label(D.hostA[0], D.hostA[1] + 106, "Host A")}
  </g>
  <g id="switch">
    <rect class="nw-device" x="${D.sw[0] - 85}" y="${D.sw[1] - 35}" width="170" height="70" rx="10"/>
    <path class="nw-link" d="M${D.sw[0] - 55} ${D.sw[1] - 10} h110 M${D.sw[0] - 55} ${D.sw[1] + 12} h110"/>
    ${label(D.sw[0], D.sw[1] + 80, "Switch")}
  </g>
  <g id="routers">
${router("router-1", D.r1, "Router R1")}
${router("router-3", D.r3, "Router R3")}
${router("router-2", D.r2, "Router R2")}
  </g>
  <g id="server-b">
    <rect class="nw-device" x="${D.serverB[0] - 55}" y="${D.serverB[1] - 75}" width="110" height="150" rx="10"/>
    <path class="nw-link" d="M${D.serverB[0] - 32} ${D.serverB[1] - 40} h64 M${D.serverB[0] - 32} ${D.serverB[1] - 10} h64 M${D.serverB[0] - 32} ${D.serverB[1] + 20} h64"/>
    ${label(D.serverB[0], D.serverB[1] + 112, "Server B")}
  </g>
  <g id="route-table">
    <rect class="nw-callout" x="420" y="4" width="330" height="134" rx="10"/>
    ${label(585, 40, "R1 routing table", "nw-label nw-small")}
    ${label(585, 82, "10.0.2.0/24 → R2", "nw-label nw-small nw-mono")}
    ${label(585, 120, "0.0.0.0/0 → R3", "nw-muted-text nw-small nw-mono")}
  </g>
  <g id="packet">
    <rect class="nw-accent" x="${D.hostA[0] - 40}" y="${D.hostA[1] - 22}" width="80" height="44" rx="10"/>
    ${label(D.hostA[0], D.hostA[1] + 9, "IP", "nw-on-accent")}
  </g>`,
);

// ---------- latency.svg ----------
// The packet starts at the sender; lesson.json moves it +1300,0 to the receiver.
const SENDER = [150, 170];
const RECEIVER = [1450, 170];
const BAR_Y = 360;
const segments = [
  ["seg-propagation", 300, 760, "Propagation", "nw-c1"],
  ["seg-transmission", 760, 1010, "Transmission", "nw-c2"],
  ["seg-processing", 1010, 1170, "Processing", "nw-c3"],
  ["seg-queuing", 1170, 1450, "Queuing", "nw-c4"],
];
const expected = [420, 760, 1100];
const actual = [420, 640, 1180];

const latency = svg(
  1600,
  640,
  `  <line class="nw-link" x1="${SENDER[0]}" y1="${SENDER[1]}" x2="${RECEIVER[0]}" y2="${RECEIVER[1]}"/>
  <g id="sender">
    <rect class="nw-device" x="${SENDER[0] - 70}" y="${SENDER[1] - 45}" width="140" height="90" rx="10"/>
    ${label(SENDER[0], SENDER[1] + 85, "Sender")}
  </g>
  <g id="receiver">
    <rect class="nw-device" x="${RECEIVER[0] - 70}" y="${RECEIVER[1] - 45}" width="140" height="90" rx="10"/>
    ${label(RECEIVER[0], RECEIVER[1] + 85, "Receiver")}
  </g>
  <g id="clock">
    <circle class="nw-device" cx="170" cy="${BAR_Y + 30}" r="58"/>
    <!-- Rotation is around the element's bounding-box centre, so the hand is a
         group whose invisible circle centres that box on the clock's centre. -->
    <g id="clock-hand">
      <circle cx="170" cy="${BAR_Y + 30}" r="46" fill="none"/>
      <line class="nw-clock-hand" x1="170" y1="${BAR_Y + 30}" x2="170" y2="${BAR_Y - 16}"/>
    </g>
    <circle class="nw-accent" cx="170" cy="${BAR_Y + 30}" r="7"/>
  </g>
  <g id="delay-bar">
${segments
  .map(
    ([id, x1, x2, name, cls]) => `    <g id="${id}">
      <rect class="${cls}" x="${x1}" y="${BAR_Y}" width="${x2 - x1}" height="60"/>
      ${label((x1 + x2) / 2, BAR_Y + 100, name, "nw-label nw-small")}
    </g>`,
  )
  .join("\n")}
  </g>
  <g id="jitter">
    ${label(170, 560, "Arrivals", "nw-label nw-small")}
    <line class="nw-link" x1="300" y1="550" x2="1450" y2="550"/>
${expected.map((x) => `    <line class="nw-expected" x1="${x}" y1="515" x2="${x}" y2="585"/>`).join("\n")}
${actual.map((x, i) => `    <circle id="arrival-${i + 1}" class="nw-accent" cx="${x}" cy="550" r="14"/>`).join("\n")}
  </g>
  <g id="packet-l">
    <rect class="nw-accent" x="${SENDER[0] - 40}" y="${SENDER[1] - 22}" width="80" height="44" rx="10"/>
    ${label(SENDER[0], SENDER[1] + 9, "IP", "nw-on-accent")}
  </g>`,
);

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "network.svg"), network);
writeFileSync(join(OUT, "latency.svg"), latency);
console.log(`wrote ${OUT}/network.svg and latency.svg`);
