import { earnedBadges } from "./badges";
import { fmt, pAvg, pEco, pSR } from "./cricket";
import { skillAxes } from "./skills";
import { ROLE_PLURAL, type PlayerStats, type Role, type Team } from "./types";

// Instagram-story / WhatsApp-status portrait size.
export const CARD_W = 1080;
export const CARD_H = 1920;

const NAVY = "#0B1E34", CYAN = "#00C6FF", AQUA = "#00E699", GOLD = "#F59E0B", MUTED = "#A6BFD8";
const DISPLAY = '"Orbitron", "Arial Black", Arial, sans-serif';
const BODY = '"Poppins", Arial, sans-serif';

type Ctx = CanvasRenderingContext2D;
export interface CardImages { portrait?: CanvasImageSource | null; logo?: CanvasImageSource | null }
export interface PlayerCardData { player: PlayerStats; teamName?: string; pool: PlayerStats[] }
export interface TeamCardData { team: Team; squad: PlayerStats[] }

// ---------- drawing helpers ----------
function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

function fit(c: Ctx, text: string, maxW: number, start: number, min: number, weight: string, family: string) {
  let size = start;
  for (; size > min; size -= 2) { c.font = `${weight} ${size}px ${family}`; if (c.measureText(text).width <= maxW) break; }
  c.font = `${weight} ${size}px ${family}`;
  return size;
}

function text(c: Ctx, t: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = "center", glow?: string) {
  c.save(); c.font = font; c.fillStyle = color; c.textAlign = align; c.textBaseline = "middle";
  if (glow) { c.shadowColor = glow; c.shadowBlur = 18; }
  c.fillText(t, x, y); c.restore();
}

function frame(c: Ctx, subtitle: string) {
  const g = c.createLinearGradient(0, 0, 0, CARD_H);
  g.addColorStop(0, "#0E2A4A"); g.addColorStop(0.45, NAVY); g.addColorStop(1, "#06111F");
  c.fillStyle = g; c.fillRect(0, 0, CARD_W, CARD_H);

  const glow = c.createRadialGradient(540, 430, 20, 540, 430, 620);
  glow.addColorStop(0, "rgba(0,198,255,0.28)"); glow.addColorStop(1, "rgba(0,198,255,0)");
  c.fillStyle = glow; c.fillRect(0, 0, CARD_W, 1100);

  c.save(); c.strokeStyle = "rgba(0,198,255,0.05)"; c.lineWidth = 2;
  for (let i = -CARD_H; i < CARD_W; i += 90) { c.beginPath(); c.moveTo(i, CARD_H); c.lineTo(i + CARD_H, 0); c.stroke(); }
  c.restore();

  c.save(); c.strokeStyle = CYAN; c.lineWidth = 4; c.shadowColor = CYAN; c.shadowBlur = 26;
  rr(c, 28, 28, CARD_W - 56, CARD_H - 56, 36); c.stroke(); c.restore();

  text(c, "CRICKETIQ", 540, 98, `900 52px ${DISPLAY}`, CYAN, "center", CYAN);
  text(c, subtitle, 540, 148, `600 22px ${BODY}`, MUTED);
}

function footer(c: Ctx) {
  const d = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  text(c, `cricketiq  ·  ${d}`, 540, 1858, `400 24px ${BODY}`, MUTED);
}

const dim = (i: CanvasImageSource) => ({
  w: (i as HTMLImageElement).naturalWidth ?? (i as HTMLImageElement).width,
  h: (i as HTMLImageElement).naturalHeight ?? (i as HTMLImageElement).height,
});

/** Circular image (cover-fit) with a neon ring, or an initials fallback. */
function avatar(c: Ctx, cx: number, cy: number, r: number, img: CanvasImageSource | null | undefined, initials: string, ring = 8) {
  c.save();
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.clip();
  if (img) {
    const { w, h } = dim(img), s = Math.max((r * 2) / w, (r * 2) / h);
    c.drawImage(img, cx - (w * s) / 2, cy - (h * s) / 2, w * s, h * s);
  } else {
    const g = c.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    g.addColorStop(0, CYAN); g.addColorStop(1, "#0072FF");
    c.fillStyle = g; c.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  c.restore();
  if (!img) text(c, initials, cx, cy + 4, `900 ${Math.round(r * 0.8)}px ${DISPLAY}`, NAVY);
  c.save(); c.strokeStyle = CYAN; c.lineWidth = ring; c.shadowColor = CYAN; c.shadowBlur = 30;
  c.beginPath(); c.arc(cx, cy, r + ring / 2, 0, Math.PI * 2); c.stroke(); c.restore();
}

function pills(c: Ctx, items: string[], cy: number, maxW = 900, h = 54, gap = 16): number {
  c.font = `600 26px ${BODY}`;
  const widths = items.map((t) => c.measureText(t).width + 44);
  const rows: number[][] = [[]];
  let rowW = 0;
  widths.forEach((w, i) => {
    if (rows[rows.length - 1].length && rowW + gap + w > maxW) { rows.push([]); rowW = 0; }
    rows[rows.length - 1].push(i); rowW += (rowW ? gap : 0) + w;
  });
  rows.forEach((row, ri) => {
    const total = row.reduce((s, i) => s + widths[i], 0) + gap * (row.length - 1);
    let x = 540 - total / 2; const y = cy + ri * (h + 12);
    row.forEach((i) => {
      c.save(); c.fillStyle = "rgba(0,198,255,0.14)"; c.strokeStyle = "rgba(0,198,255,0.5)"; c.lineWidth = 2;
      rr(c, x, y - h / 2, widths[i], h, h / 2); c.fill(); c.stroke(); c.restore();
      text(c, items[i], x + widths[i] / 2, y + 1, `600 26px ${BODY}`, "#fff");
      x += widths[i] + gap;
    });
  });
  return cy + (rows.length - 1) * (h + 12) + h / 2;
}

function radar(c: Ctx, cx: number, cy: number, r: number, axes: { skill: string; value: number }[]) {
  const n = axes.length, ang = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  c.save(); c.strokeStyle = "rgba(166,191,216,0.28)"; c.lineWidth = 2;
  [0.25, 0.5, 0.75, 1].forEach((k) => { c.beginPath(); c.arc(cx, cy, r * k, 0, Math.PI * 2); c.stroke(); });
  axes.forEach((_, i) => { c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + r * Math.cos(ang(i)), cy + r * Math.sin(ang(i))); c.stroke(); });
  c.restore();
  c.save(); c.beginPath();
  axes.forEach((a, i) => { const k = Math.max(0.04, a.value / 100); const x = cx + r * k * Math.cos(ang(i)), y = cy + r * k * Math.sin(ang(i)); i ? c.lineTo(x, y) : c.moveTo(x, y); });
  c.closePath(); c.fillStyle = "rgba(0,198,255,0.30)"; c.fill();
  c.strokeStyle = CYAN; c.lineWidth = 5; c.shadowColor = CYAN; c.shadowBlur = 16; c.stroke(); c.restore();
  axes.forEach((a, i) => {
    const k = Math.max(0.04, a.value / 100);
    c.save(); c.fillStyle = "#fff"; c.beginPath(); c.arc(cx + r * k * Math.cos(ang(i)), cy + r * k * Math.sin(ang(i)), 8, 0, Math.PI * 2); c.fill(); c.restore();
    // side labels sit beside the ring (left/right aligned) so a 100% dot never touches the text
    const cs = Math.cos(ang(i)), sn = Math.sin(ang(i));
    const align: CanvasTextAlign = cs > 0.3 ? "left" : cs < -0.3 ? "right" : "center";
    const lx = cx + (r + (align === "center" ? 0 : 30)) * cs, ly = cy + (r + (align === "center" ? 34 : 0)) * sn;
    text(c, a.skill.toUpperCase(), lx, ly, `600 24px ${BODY}`, MUTED, align);
  });
}

function tile(c: Ctx, x: number, y: number, w: number, h: number, value: string, label: string) {
  c.save(); c.fillStyle = "rgba(31,58,96,0.55)"; c.strokeStyle = "rgba(0,198,255,0.28)"; c.lineWidth = 2;
  rr(c, x, y, w, h, 22); c.fill(); c.stroke(); c.restore();
  const v = value === "N/A" ? "–" : value;
  c.font = `900 46px ${DISPLAY}`;
  fit(c, v, w - 28, 46, 24, "900", DISPLAY);
  text(c, v, x + w / 2, y + h * 0.42, c.font, CYAN, "center", "rgba(0,198,255,0.6)");
  fit(c, label.toUpperCase(), w - 20, 22, 14, "600", BODY);
  text(c, label.toUpperCase(), x + w / 2, y + h * 0.78, c.font, MUTED);
}

// ---------- player card ----------
export function drawPlayerCard(c: Ctx, d: PlayerCardData, img: CardImages = {}) {
  const p = d.player;
  frame(c, "PLAYER CARD");

  avatar(c, 540, 440, 195, img.portrait, p.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase());
  if (p.isCaptain) {
    c.save(); c.fillStyle = GOLD; c.shadowColor = GOLD; c.shadowBlur = 24;
    c.beginPath(); c.arc(540 + 150, 440 - 150, 46, 0, Math.PI * 2); c.fill(); c.restore();
    text(c, "C", 690, 292, `900 48px ${DISPLAY}`, "#1a1200");
  }

  fit(c, p.name.toUpperCase(), 920, 70, 34, "900", DISPLAY);
  text(c, p.name.toUpperCase(), 540, 730, c.font, "#fff", "center", "rgba(0,198,255,0.5)");
  text(c, p.role.toUpperCase(), 540, 786, `600 32px ${BODY}`, AQUA);
  if (d.teamName) {
    c.font = `400 30px ${BODY}`;
    const tw = c.measureText(d.teamName).width;
    if (img.logo) avatar(c, 540 - tw / 2 - 36, 836, 24, img.logo, "", 3);
    text(c, d.teamName, 540 + (img.logo ? 30 : 0), 836, `400 30px ${BODY}`, MUTED);
  }

  const badges = earnedBadges(p).map((b) => `${b.emoji} ${b.label}`);
  if (badges.length) pills(c, badges, 908);
  else text(c, "No badges earned yet", 540, 908, `400 26px ${BODY}`, MUTED);

  radar(c, 540, 1235, 175, skillAxes(p, d.pool));

  const tw = 220, gap = 20, x0 = (CARD_W - (4 * tw + 3 * gap)) / 2;
  const row1: [string, string][] = [[String(p.runs), "Runs"], [fmt(pAvg(p)), "Average"], [fmt(pSR(p)), "Strike rate"], [String(p.highestScore), "High score"]];
  const row2: [string, string][] = [[String(p.wickets), "Wickets"], [fmt(pEco(p), 2), "Economy"], [`${p.centuries}/${p.halfCenturies}/${p.thirties}`, "100s / 50s / 30s"], [`${p.threeWickets}/${p.fiveWickets}`, "3W / 5W hauls"]];
  [row1, row2].forEach((row, ri) => row.forEach(([v, l], i) => tile(c, x0 + i * (tw + gap), 1500 + ri * 170, tw, 150, v, l)));
  footer(c);
}

// ---------- team card ----------
const ROLE_ORDER: Role[] = ["Batsman", "Wicketkeeper", "All-Rounder", "Bowler"];

export function drawTeamCard(c: Ctx, d: TeamCardData, img: CardImages = {}) {
  const t = d.team;
  frame(c, "TEAM CARD");
  avatar(c, 540, 380, 150, img.logo, t.shortName.slice(0, 3).toUpperCase());
  fit(c, t.name.toUpperCase(), 920, 66, 32, "900", DISPLAY);
  text(c, t.name.toUpperCase(), 540, 620, c.font, "#fff", "center", "rgba(0,198,255,0.5)");

  // win% ring
  const cx = 540, cy = 860, r = 130, pct = Math.max(0, Math.min(100, t.winPercentage));
  c.save(); c.lineWidth = 26; c.lineCap = "round";
  c.strokeStyle = "rgba(166,191,216,0.2)"; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke();
  if (pct > 0) { c.strokeStyle = AQUA; c.shadowColor = AQUA; c.shadowBlur = 24; c.beginPath(); c.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + (pct / 100) * Math.PI * 2); c.stroke(); }
  c.restore();
  text(c, `${Math.round(pct)}%`, cx, cy - 8, `900 64px ${DISPLAY}`, "#fff", "center", "rgba(0,230,153,0.5)");
  text(c, "WIN RATE", cx, cy + 48, `600 22px ${BODY}`, MUTED);

  const tw = 280, gap = 30, x0 = (CARD_W - (3 * tw + 2 * gap)) / 2;
  [[String(t.matchesPlayed), "Played"], [String(t.matchesWon), "Won"], [String(t.matchesLost), "Lost"]]
    .forEach(([v, l], i) => tile(c, x0 + i * (tw + gap), 1050, tw, 150, v, l));

  text(c, "SQUAD", 540, 1262, `700 28px ${DISPLAY}`, CYAN);
  let y = 1320;
  const total = d.squad.length;
  for (const role of ROLE_ORDER) {
    const names = d.squad.filter((p) => p.role === role).map((p) => p.name + (p.isCaptain ? " (C)" : ""));
    if (!names.length || y > 1760) continue;
    text(c, ROLE_PLURAL[role].toUpperCase(), 540, y, `600 22px ${BODY}`, AQUA); y += 38;
    c.font = `400 28px ${BODY}`;
    let line = "";
    const flush = () => { if (line) { text(c, line, 540, y, `400 28px ${BODY}`, "#fff"); y += 40; line = ""; } };
    for (const n of names) {
      const next = line ? `${line}   ·   ${n}` : n;
      if (c.measureText(next).width > 900) { flush(); line = n; } else line = next;
    }
    flush(); y += 14;
  }
  if (!total) text(c, "No players assigned yet", 540, 1340, `400 28px ${BODY}`, MUTED);
  footer(c);
}

// ---------- browser glue ----------
async function loadFonts() {
  try {
    await Promise.race([
      Promise.all(["900 48px Orbitron", "700 28px Orbitron", "400 28px Poppins", "600 28px Poppins"].map((f) => document.fonts.load(f))),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch { /* fall back to system fonts */ }
}

function loadImage(url?: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const i = new Image();
    i.crossOrigin = "anonymous"; // keeps the canvas exportable; a CORS failure just falls back to initials
    i.onload = () => resolve(i);
    i.onerror = () => resolve(null);
    i.src = url;
  });
}

function makeCanvas(): { canvas: HTMLCanvasElement; ctx: Ctx } {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W; canvas.height = CARD_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser can’t create images.");
  return { canvas, ctx };
}

export async function renderPlayerCard(d: PlayerCardData & { imageUrl?: string | null; logoUrl?: string | null }): Promise<HTMLCanvasElement> {
  const [, portrait, logo] = await Promise.all([loadFonts(), loadImage(d.imageUrl ?? d.player.imageUrl), loadImage(d.logoUrl)]);
  const { canvas, ctx } = makeCanvas();
  drawPlayerCard(ctx, d, { portrait, logo });
  return canvas;
}

export async function renderTeamCard(d: TeamCardData): Promise<HTMLCanvasElement> {
  const [, logo] = await Promise.all([loadFonts(), loadImage(d.team.logoUrl)]);
  const { canvas, ctx } = makeCanvas();
  drawTeamCard(ctx, d, { logo });
  return canvas;
}

export function downloadCanvas(canvas: HTMLCanvasElement, filename: string): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error("Could not create the image."));
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        resolve();
      }, "image/png");
    } catch (e) { reject(e instanceof Error ? e : new Error("Could not create the image.")); }
  });
}

export const cardFileName = (name: string, kind: "player" | "team") =>
  `cricketiq-${kind}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "card"}.png`;
