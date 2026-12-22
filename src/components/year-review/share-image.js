import { MONTH_SLIDE_IDS, slideIcon } from "./slide-meta.js";

/**
 * Draws a slide as a PNG (1080 x 1350) with the native canvas, so no image library is needed. It
 * only uses text, shapes and emoji: no photos, which also keeps the canvas from being tainted by
 * other sites' images. Only what is already on the slide is drawn (public stats, never private data).
 */

const WIDTH = 1080;
const HEIGHT = 1350;
const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const CARD = { played: "#16a34a", missed: "#dc2626", nogames: "#475569" };

/** Breaks `text` into lines no wider than `maxWidth` for the font currently set on `ctx`. */
const wrap = (ctx, text, maxWidth) => {
  const lines = [];
  let line = "";
  String(text).split(/\s+/).forEach((word) => {
    const attempt = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(attempt).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = attempt;
    }
  });
  if (line) lines.push(line);
  return lines;
};

const drawParagraph = (ctx, text, x, y, maxWidth, lineHeight) => {
  const lines = wrap(ctx, text, maxWidth);
  lines.forEach((line, index) => ctx.fillText(line, x, y + index * lineHeight));
  return y + lines.length * lineHeight;
};

const roundRect = (ctx, x, y, w, h, r) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};

const drawMonthCards = (ctx, cells, top) => {
  const cardW = 230;
  const cardH = 170;
  const gap = 24;
  const left = (WIDTH - (4 * cardW + 3 * gap)) / 2;
  cells.forEach((cell, index) => {
    const x = left + (index % 4) * (cardW + gap);
    const y = top + Math.floor(index / 4) * (cardH + gap);
    ctx.fillStyle = CARD[cell.state];
    roundRect(ctx, x, y, cardW, cardH, 24);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.font = `600 30px ${FONT}`;
    ctx.fillText(cell.label, x + cardW / 2, y + 16);
    ctx.fillStyle = "#fff";
    ctx.font = `800 72px ${FONT}`;
    ctx.fillText(cell.state === "nogames" ? "·" : cell.display, x + cardW / 2, y + 62);
  });
  return top + 3 * cardH + 2 * gap;
};

const drawTiles = (ctx, tiles, top) => {
  const tileW = 220;
  const gap = 20;
  const left = (WIDTH - (tiles.length * tileW + (tiles.length - 1) * gap)) / 2;
  tiles.forEach((tile, index) => {
    const x = left + index * (tileW + gap);
    ctx.fillStyle = "rgba(255,255,255,0.1)";
    roundRect(ctx, x, top, tileW, 170, 24);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = `800 58px ${FONT}`;
    ctx.fillText(String(tile.value), x + tileW / 2, top + 30);
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.font = `500 26px ${FONT}`;
    ctx.fillText(tile.label, x + tileW / 2, top + 112);
  });
  return top + 170;
};

const extraTiles = (slide) => {
  const { id, data } = slide;
  if (id === "numbers") {
    return [
      { value: data.games, label: "games" },
      { value: `${data.wins}-${data.draws}-${data.losses}`, label: "W-D-L" },
      { value: data.goals, label: "goals" },
    ];
  }
  if (id === "poster") {
    return [
      { value: data.games, label: "games" },
      { value: `${data.wins}-${data.draws}-${data.losses}`, label: "W-D-L" },
      { value: data.goals, label: "goals" },
      { value: data.activeMonths, label: "months" },
    ];
  }
  if (id === "squad-recap") {
    return [
      { value: data.matches, label: "matches" },
      { value: data.goals, label: "goals" },
      { value: data.players, label: "players" },
    ];
  }
  return null;
};

/** Draws the slide and resolves with a PNG Blob. */
export const renderSlideImage = ({ slide, year, name }) =>
  new Promise((resolve, reject) => {
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      reject(new Error("Your browser could not draw the image."));
      return;
    }

    const background = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
    background.addColorStop(0, "#052e16");
    background.addColorStop(1, "#0f172a");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#86efac";
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText(`PUFC · ${year} YEAR IN REVIEW`, WIDTH / 2, 70);
    ctx.fillStyle = "#fff";
    ctx.font = `600 40px ${FONT}`;
    ctx.fillText(name, WIDTH / 2, 124);

    ctx.font = `120px ${FONT}`;
    ctx.fillText(slideIcon(slide), WIDTH / 2, 230);

    ctx.fillStyle = "#fff";
    ctx.font = `800 70px ${FONT}`;
    let y = drawParagraph(ctx, slide.headline, WIDTH / 2, 400, WIDTH - 160, 84);

    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.font = `500 42px ${FONT}`;
    y = drawParagraph(ctx, slide.text, WIDTH / 2, y + 20, WIDTH - 200, 58) + 40;

    if (MONTH_SLIDE_IDS.has(slide.id)) {
      drawMonthCards(ctx, slide.data.cells, Math.min(y, 800));
    } else {
      const tiles = extraTiles(slide);
      if (tiles) y = drawTiles(ctx, tiles, y) + 30;
      if (slide.id === "poster" && slide.data.awards.length > 0) {
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.font = `500 34px ${FONT}`;
        drawParagraph(ctx, `🏅 ${slide.data.awards.join(" · ")}`, WIDTH / 2, y, WIDTH - 200, 48);
      }
    }

    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = `500 30px ${FONT}`;
    ctx.textBaseline = "alphabetic";
    ctx.fillText("PUFC Leaderboard", WIDTH / 2, HEIGHT - 60);

    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not create the image."))), "image/png");
  });

/**
 * Shares the slide as an image through the phone/desktop share sheet when the browser can share
 * files, otherwise downloads the PNG. Resolves with "shared", "downloaded" or "cancelled".
 */
export const shareSlideImage = async ({ slide, year, name }) => {
  const blob = await renderSlideImage({ slide, year, name });
  const fileName = `pufc-${year}-${slide.id}.png`;
  const file = new File([blob], fileName, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `${name}'s ${year} with PUFC` });
      return "shared";
    } catch (error) {
      if (error?.name === "AbortError") return "cancelled";
      // otherwise fall back to a download
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
};
