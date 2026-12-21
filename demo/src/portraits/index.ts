import alex from "./1506794778202-cad84cf45f1d.jpg";
import alexandra from "./1524504388940-b1c1722653e1.jpg";
import avery from "./1580489944761-15a19d654956.jpg";
import dana from "./1573496359142-b8d87734a5a2.jpg";
import danaLee from "./1531123897727-8f129e1688ce.jpg";
import danaOrtiz from "./1494790108377-be9c29b29330.jpg";
import guest from "./1535713875002-d1d0cf377fde.jpg";
import maya from "./1534528741775-53994a69daeb.jpg";
import priya from "./1487412720507-e7ab37603c6f.jpg";
import samChen from "./1500648767791-00dcc994a43e.jpg";
import samRivera from "./1507003211169-0a1dd7228f2d.jpg";
import taylor from "./1594744803329-e58b31de8bf5.jpg";

const photos = new Map([
  ["guest", guest], ["you", guest], ["alex", alex], ["dana", dana],
  ["danalee", danaLee], ["danaortiz", danaOrtiz],
  ["sam", samRivera], ["samrivera", samRivera], ["samchen", samChen],
  ["maya", maya], ["mayachen", maya], ["priya", priya], ["priyashah", priya],
  ["averychen", avery], ["taylornguyen", taylor],
  ["alexandravillanuevamontgomeryharrington", alexandra],
]);

export function portraitFor(name: string): string {
  const key = name.trim().toLowerCase().replace(/^@/u, "").replace(/@company\.example$/u, "").replace(/[\s._-]+/gu, "");
  return photos.get(key) ?? (key ? illustratedPortrait(key) : guest);
}

function illustratedPortrait(key: string): string {
  let seed = 0;
  for (const letter of key) seed = (Math.imul(seed, 31) + (letter.codePointAt(0) ?? 0)) >>> 0;
  const hue = seed % 360;
  const skin = ["#ecc097", "#915639", "#ca855e", "#ffdbc1"][Math.floor(seed / 360) % 4] ?? "#ecc097";
  const hair = ["#2c2026", "#573629", "#b76837", "#412c24"][Math.floor(seed / 1440) % 4] ?? "#2c2026";
  const side = seed % 2 === 0 ? "M13 29Q8 8 31 7T51 29Q38 27 30 16Q25 26 13 29" : "M12 31Q7 6 30 6T52 32L45 21Q32 27 17 21Z";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <rect width="64" height="64" fill="hsl(${String(hue)} 58% 82%)"/>
    <path fill="hsl(${String((seed >>> 8) % 360)} 45% 34%)" d="M4 64Q8 46 32 46T60 64"/>
    <path fill="${skin}" d="M26 40H38V50Q32 56 26 50Z"/>
    <ellipse cx="32" cy="29" rx="17" ry="20" fill="${skin}"/>
    <path fill="${hair}" d="${side}"/>
    <path fill="none" stroke="#30232a" stroke-width="3" stroke-linecap="round" d="M25 30v1m14-1v1m-12 8q5 4 10 0"/>
  </svg>`;
  return "data:image/svg+xml," + encodeURIComponent(svg);
}
