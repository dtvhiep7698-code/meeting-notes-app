import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { logoShapes, logoSize } from "../src/ui/logoShapes.ts";

const chrome = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const workDirectory = mkdtempSync(join(tmpdir(), "meeting-notes-icons-"));

function render(file: string, size: number, logoWidth: number, background: string, color?: string) {
  const scale = logoWidth / logoSize.width;
  const x = (size - logoWidth) / 2;
  const y = (size - logoSize.height * scale) / 2;
  const paths = logoShapes
    .map(({ d, fill, stroke, width }) =>
      `<path d="${d}" fill="${fill ? (color ?? fill) : "none"}" stroke="${stroke ? (color && stroke.startsWith("#ff") ? color : stroke) : "none"}" stroke-width="${width ?? 0}"/>`)
    .join("");
  const html = `<style>*{margin:0}body{background:${background};overflow:hidden}</style><svg width="${size}" height="${size}" style="display:block"><g transform="translate(${x} ${y}) scale(${scale})">${paths}</g></svg>`;
  const page = join(workDirectory, `${file}.html`);
  writeFileSync(page, html);
  execFileSync(chrome, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
    `--user-data-dir=${join(workDirectory, "profile")}`, "--default-background-color=00000000",
    `--window-size=${size},${size}`, `--screenshot=${resolve("assets", file)}`, pathToFileURL(page).href,
  ], { stdio: "ignore", timeout: 30_000 });
}

render("icon.png", 1024, 820, "#0a0a0b");
render("android-icon-foreground.png", 1024, 690, "transparent");
render("android-icon-monochrome.png", 1024, 690, "transparent", "#ffffff");
render("splash-icon.png", 1024, 1000, "transparent");
