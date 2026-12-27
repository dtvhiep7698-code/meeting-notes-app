export type LogoShape = { d: string; fill?: string; stroke?: string; width?: number };

const red = "#ff3b30";
const wave = [
  { x: 31, half: 5 },
  { x: 34, half: 10 },
  { x: 37, half: 15 },
  { x: 40, half: 10 },
  { x: 43, half: 5 },
];
const waveBars = wave
  .flatMap(({ x, half }) => [x, 108 - x].map((position) => `M${position} ${50 - half}V${50 + half}`))
  .join(" ");

export const logoSize = { width: 108, height: 100 };

export const logoShapes: LogoShape[] = [
  { d: "M38 18H22V35 M70 18H86V35 M38 82H22V65 M70 82H86V65", stroke: red, width: 4.5 },
  { d: "M24 37L11 50L24 63 M84 37L97 50L84 63", stroke: red, width: 4.5 },
  { d: "M47.5 12L45.5 18.5L36.5 28.5L33.5 26.5Z M60.5 12L62.5 18.5L71.5 28.5L74.5 26.5Z M47.5 88L45.5 81.5L36.5 71.5L33.5 73.5Z M60.5 88L62.5 81.5L71.5 71.5L74.5 73.5Z", fill: "#8b8586" },
  { d: "M32 28.5L35 30.5L31.5 35L25.5 39L27 34Z M76 28.5L73 30.5L76.5 35L82.5 39L81 34Z M32 71.5L35 69.5L31.5 65L25.5 61L27 66Z M76 71.5L73 69.5L76.5 65L82.5 61L81 66Z", fill: "#6d6768" },
  { d: `M17 50H31 M91 50H77 ${waveBars}`, stroke: red, width: 1.7 },
  { d: "M54 3L58.5 13V17H49.5V13Z", fill: "#c9c9cc" },
  { d: "M49.5 17H58.5L59.5 38H48.5Z", fill: "#77777c" },
  { d: "M49 20.5H59 M49 24.5H59 M48.8 28.5H59.2 M48.6 32.5H59.4 M48.5 36H59.5", stroke: "#1b1b1e", width: 1.5 },
  { d: "M44 38H64L65.5 41L63 43.5H45L42.5 41Z", fill: "#a5a5aa" },
  { d: "M48.5 43.5H54V97L48.5 82Z", fill: "#dcdcdf" },
  { d: "M54 43.5H59.5V82L54 97Z", fill: "#8f8f95" },
  { d: "M54 46V58", stroke: "#4a4a4f", width: 1.8 },
];
