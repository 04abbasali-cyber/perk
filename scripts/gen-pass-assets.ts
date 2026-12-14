/** Generates the default Apple Wallet pass images and the app icons from the Punchline mark.
 *  Run: npx tsx scripts/gen-pass-assets.ts
 *  Pass images are a white knockout: they sit on the café's own brand colour, never ours. */
import sharp from "sharp";
import { readFileSync, writeFileSync } from "node:fs";

const mark = readFileSync("public/punchline-mark-white.svg");
const pass = async (name: string, w: number, h: number) => {
  const size = Math.round(h * 0.8);
  const markH = Math.round((size * 44) / 56);
  const png = await sharp(mark, { density: 600 })
    .resize(size, markH, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .extend({ top: Math.round((h - markH) / 2), bottom: h - markH - Math.round((h - markH) / 2), left: Math.round(h * 0.1), right: w - size - Math.round(h * 0.1), background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  writeFileSync(`public/pass/${name}`, png);
  console.log("wrote", name, w, h);
};

/** A single-image .ico (PNG inside), which every browser accepts. */
function ico(png: Buffer, size: number): Buffer {
  const head = Buffer.alloc(22);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4);
  head.writeUInt8(size, 6); head.writeUInt8(size, 7); head.writeUInt8(0, 8); head.writeUInt8(0, 9);
  head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18);
  return Buffer.concat([head, png]);
}

(async () => {
  await pass("icon.png", 29, 29);
  await pass("icon@2x.png", 58, 58);
  await pass("icon@3x.png", 87, 87);
  await pass("logo.png", 160, 50);
  await pass("logo@2x.png", 320, 100);
  await pass("logo@3x.png", 480, 150);

  const appIcon = readFileSync("app/icon.svg");
  // Apple touch icon: square, no transparency (iOS rounds the corners itself).
  const square = Buffer.from(appIcon.toString().replace('rx="24"', 'rx="0"'));
  writeFileSync("app/apple-icon.png", await sharp(square, { density: 600 }).resize(180, 180).flatten({ background: "#1F4D3A" }).png().toBuffer());
  writeFileSync("app/favicon.ico", ico(await sharp(appIcon, { density: 600 }).resize(32, 32).png().toBuffer(), 32));
  console.log("wrote app/apple-icon.png, app/favicon.ico");
})();
