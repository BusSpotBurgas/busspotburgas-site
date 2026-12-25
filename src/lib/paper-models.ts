/** Размерите са в метри: дължина, ширина и междуосие са по данни на производителя, вратите и прозорците – по снимки. */
export type Pt = [dx: number, z: number];
export type RoofBox = { x0: number; x1: number; w: number; h: number; fill: "main" | "low" | "dark"; name: "gas" | "ac" | "power" | "battery" };
export type Paint = { main: string; low: string; roof: string };
export type PaperModel = {
  id: string;
  name: string;
  face: "solaris" | "metro" | "irizar" | "yutong" | "jest" | "atak";
  W: number;
  H: number;
  /** долният ръб на каросерията над земята */
  floor: number;
  /** частите: при съчленените са две */
  parts: [number, number][];
  axles: number[];
  wheel: number;
  /** вратите отдясно */
  doors: [number, number][];
  /** черната ивица с прозорците, височината на вратите и горният ръб на долния цвят */
  band: [number, number];
  door: number;
  low: number;
  /** профил отпред и отзад: колко навътре е всяка точка, от покрива надолу */
  front: Pt[];
  rear: Pt[];
  boxes: RoofBox[];
  poles?: boolean;
  led: string;
  plate: (digits: string) => string;
  num: string;
  paint: Paint;
};

const NAVY = "#1d3463";
const BLUE = "#1c86d6";
const WHITE = "#f3f4f2";
type Base = Pick<PaperModel, "face" | "W" | "H" | "floor" | "wheel" | "band" | "door" | "front" | "rear" | "led">;
const solaris: Base = { face: "solaris", W: 2.55, H: 2.85, floor: 0.32, wheel: 0.96, band: [1.12, 2.72], door: 2.45, front: [[0.3, 2.85], [0.1, 2.7], [0, 1.2], [0.05, 0.32]], rear: [[0.12, 2.85], [0.02, 2.65], [0, 0.32]], led: "#ff9d1c" };
const irizar: Base & Pick<PaperModel, "low" | "boxes" | "paint"> = { face: "irizar", W: 2.55, H: 3.2, floor: 0.32, wheel: 0.96, band: [0.95, 3.02], door: 2.4, low: 0.95, front: [[0.75, 3.2], [0.3, 2.85], [0, 1.25], [0.06, 0.32]], rear: [[0.3, 3.2], [0, 1.5], [0.06, 0.32]], led: "#ff9d1c", boxes: [], paint: { main: "#20262b", low: BLUE, roof: BLUE } };

export const PAPER_MODELS: PaperModel[] = [
  { ...solaris, id: "u12", name: "Solaris Urbino III 12 CNG", parts: [[0, 12]], axles: [2.7, 8.6], doors: [[0.5, 1.72], [5.15, 6.4], [9.75, 11]], low: 0.72, boxes: [{ x0: 1.3, x1: 7.3, w: 2, h: 0.42, fill: "main", name: "gas" }], plate: (n) => `A ${n} MB`, num: "3455", paint: { main: WHITE, low: NAVY, roof: WHITE } },
  { ...solaris, id: "u18", name: "Solaris Urbino III 18", parts: [[0, 10.2], [11.1, 18]], axles: [2.7, 7.83, 14.6], doors: [[0.5, 1.72], [4.75, 6], [11.7, 12.95], [15.8, 17.05]], low: 0.72, boxes: [{ x0: 3.2, x1: 5.6, w: 1.8, h: 0.24, fill: "main", name: "ac" }, { x0: 12.4, x1: 14.8, w: 1.8, h: 0.24, fill: "main", name: "ac" }], plate: (n) => `A ${n} MB`, num: "2946", paint: { main: "#24427c", low: NAVY, roof: "#24427c" } },
  { ...solaris, face: "metro", id: "u18m", name: "Solaris Urbino III 18 MetroStyle", H: 3.1, parts: [[0, 10.2], [11.1, 18]], axles: [2.95, 7.95, 14.6], doors: [[1.1, 2.2], [4.75, 6], [11.7, 12.95], [15.8, 17.05]], band: [1.12, 2.62], low: 0.72, front: [[1.35, 3.1], [0.95, 2.9], [0.12, 1.12], [0, 0.8], [0.12, 0.32]], rear: [[0.3, 3.1], [0, 2.5], [0, 0.32]], boxes: [], plate: (n) => `A ${n} MX`, num: "9188", paint: { main: "#214c8f", low: "#f3f4f2", roof: "#214c8f" } },
  { ...irizar, id: "i12", name: "Irizar ie bus 12", parts: [[0, 12.16]], axles: [2.8, 8.755], doors: [[0.75, 1.85], [5.2, 6.4], [9.6, 10.7]], plate: (n) => `A ${n} PA`, num: "0878" },
  { ...irizar, id: "i18", name: "Irizar ie bus 18", parts: [[0, 10.15], [11.1, 18.73]], axles: [2.81, 8.79, 15.33], doors: [[0.75, 1.85], [5.2, 6.4], [12.6, 13.8], [16.15, 17.25]], plate: (n) => `A ${n} HX`, num: "4156" },
  { ...solaris, id: "tr", name: "Škoda 26Tr Solaris III", parts: [[0, 12]], axles: [2.7, 8.6], doors: [[0.5, 1.72], [5.15, 6.4], [9.75, 11]], low: 0.72, boxes: [{ x0: 1.6, x1: 3.6, w: 1.9, h: 0.3, fill: "main", name: "ac" }, { x0: 4.4, x1: 8.6, w: 1.9, h: 0.36, fill: "main", name: "power" }], poles: true, plate: (n) => n, num: "13523", paint: { main: WHITE, low: NAVY, roof: WHITE } },
  { id: "y9", name: "Yutong E9", face: "yutong", W: 2.42, H: 2.95, floor: 0.32, parts: [[0, 8.94]], axles: [2.3, 6.75], wheel: 0.88, doors: [[0.45, 1.5], [4, 5.2]], band: [1.2, 2.72], door: 2.45, low: 0.75, front: [[0.3, 2.95], [0.12, 2.78], [0, 1.15], [0.05, 0.32]], rear: [[0.12, 2.95], [0, 2.7], [0, 0.32]], boxes: [{ x0: 1.4, x1: 8.2, w: 2, h: 0.34, fill: "low", name: "battery" }], led: "#f4f7ff", plate: (n) => `A ${n} HX`, num: "7685", paint: { main: "#1b4b8c", low: BLUE, roof: BLUE } },
  { id: "kj", name: "Karsan Jest+", face: "jest", W: 2.055, H: 2.63, floor: 0.27, parts: [[0, 5.845]], axles: [1.2, 4.95], wheel: 0.7, doors: [[1.95, 3.15]], band: [1.2, 2.4], door: 2.3, low: 0.6, front: [[1.05, 2.63], [0.8, 2.52], [0.22, 1.35], [0, 0.95], [0.04, 0.27]], rear: [[0.35, 2.63], [0.05, 1.5], [0, 0.27]], boxes: [{ x0: 2.4, x1: 4.2, w: 1.4, h: 0.17, fill: "main", name: "ac" }], led: "#ff9d1c", plate: (n) => `A ${n} MT`, num: "9561", paint: { main: WHITE, low: WHITE, roof: WHITE } },
  { id: "ka", name: "Karsan Atak", face: "atak", W: 2.436, H: 2.9, floor: 0.32, parts: [[0, 8.315]], axles: [2.15, 6.73], wheel: 0.84, doors: [[0.5, 1.45], [4.5, 5.7]], band: [1.15, 2.65], door: 2.4, low: 0.6, front: [[0.3, 2.9], [0.12, 2.75], [0, 1.15], [0.05, 0.32]], rear: [[0.15, 2.9], [0, 2.7], [0, 0.32]], boxes: [{ x0: 2.6, x1: 5, w: 1.7, h: 0.17, fill: "main", name: "ac" }], led: "#ff9d1c", plate: (n) => `A ${n} HH`, num: "1681", paint: { main: WHITE, low: WHITE, roof: WHITE } },
];

/** Дължините на сгъвките на профила: начало и край по развивката за всяка част */
export function folds(profile: Pt[]) {
  let v = 0;
  return profile.slice(1).map((b, i) => {
    const a = profile[i];
    const len = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const out = { a, b, len, v0: v, v1: v + len };
    v += len;
    return out;
  });
}
export const unrolled = (profile: Pt[]) => folds(profile).reduce((s, f) => s + f.len, 0);
/** Височина над земята → място по развивката */
export function along(profile: Pt[]) {
  const f = folds(profile);
  return (z: number) => {
    const s = f.find((x) => z >= x.b[1]) ?? f[f.length - 1];
    return s.v0 + ((s.a[1] - z) / (s.a[1] - s.b[1] || 1)) * s.len;
  };
}
/** Правата задна/предна стена при съчленението */
export const FLAT = (H: number, floor: number): Pt[] => [[0, H], [0, floor]];
