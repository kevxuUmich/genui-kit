import { legible, ratio } from "../../core/kit-look";

type Color = { rgb: number[]; alpha: number };
const WHITE = [255, 255, 255];
const WHOLE = 255;
const LOST = 3;
const CLEAR = 4.8;
const CLEARER = 7;
const styleOf = (element: Element) => element.ownerDocument.defaultView?.getComputedStyle(element);

const PLAIN = /^(?:rgba?\(|color\(srgb )/u;

function colorOf(written = ""): Color {
  const [red = 0, green = 0, blue = 0, alpha = 1] = (written.match(/-?[\d.]+(?:e-?\d+)?/gu) ?? []).map(Number);
  const scale = written.startsWith("color(") ? WHOLE : 1;
  return { rgb: [red, green, blue].map((channel) => Math.min(WHOLE, Math.max(0, channel * scale))), alpha };
}

const over = ({ rgb, alpha }: Color, under: number[]) => rgb.map((channel, index) => channel * alpha + (under[index] ?? 0) * (1 - alpha));
const hexOf = (rgb: number[]) => `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("")}`;

function behind(element: Element): number[] | null {
  const layers: Color[] = [];
  for (let around: Element | null = element; around; around = around.parentElement) {
    const { backgroundColor = "", backgroundImage } = styleOf(around) ?? {};
    if (!PLAIN.test(backgroundColor) || backgroundImage !== "none") return null;
    const layer = colorOf(backgroundColor);
    layers.push(layer);
    if (layer.alpha === 1) break;
  }
  return layers.reduceRight((under, layer) => over(layer, under), WHITE);
}

export function clearText(root: HTMLElement): string[] {
  const unknown = new Set<string>();
  for (const element of root.querySelectorAll<HTMLElement>("[data-show]")) {
    if (element.textContent === "") continue;
    const ground = behind(element);
    const color = styleOf(element)?.color ?? "";
    if (!ground || !PLAIN.test(color)) {
      unknown.add(`${element.dataset.show ?? ""}: its colors cannot be read, so its contrast is not known.`);
      continue;
    }
    const [under, ink] = [hexOf(ground), hexOf(over(colorOf(color), ground))];
    const clear = legible(ink, under, ratio(ink, under) < LOST ? CLEARER : CLEAR);
    if (clear !== ink) element.style.setProperty("color", clear, "important");
  }
  return [...unknown];
}
