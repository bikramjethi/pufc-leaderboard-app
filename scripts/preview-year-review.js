// Prints a player's Year in Review as text, from a bundled season file (no database needed).
//   node scripts/preview-year-review.js "Jethi"          -> 2026
//   node scripts/preview-year-review.js "Jethi" 2025
//   node scripts/preview-year-review.js --list           -> every player and how many slides they get
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { analyzeSeason, buildYearReview } from "../src/utils/year-review/index.js";

const [first, yearArg] = process.argv.slice(2);
const year = Number(yearArg) || 2026;
const file = path.join(path.dirname(fileURLToPath(import.meta.url)), `../src/data/attendance-data/${year}.json`);

if (!first) {
  console.error('Usage: node scripts/preview-year-review.js "<player name>" [year]   |   --list [year]');
  process.exit(1);
}
if (!fs.existsSync(file)) {
  console.error(`No bundled season file for ${year}.`);
  process.exit(1);
}

const matches = JSON.parse(fs.readFileSync(file, "utf8")).matches ?? [];
const analysis = analyzeSeason({ matches, year });

if (first === "--list") {
  [...analysis.squad.players.values()]
    .sort((a, b) => b.games - a.games)
    .forEach((player) => {
      const { slides } = buildYearReview({ analysis, memberName: player.name });
      console.log(`${player.name.padEnd(20)} ${String(player.games).padStart(3)} games  ${String(slides.length).padStart(2)} slides`);
    });
} else {
  const review = buildYearReview({ analysis, memberName: first });
  if (!review.hasData) {
    console.log(`${first} has no matches in ${year}.`);
  } else {
    console.log(`${review.memberName}'s ${year}: ${review.slides.length} slides\n`);
    review.slides.forEach((slide, i) => {
      console.log(`${String(i + 1).padStart(2)}. [${slide.id}] ${slide.headline}\n    ${slide.text}`);
      if (slide.data.cells) console.log(`    ${slide.data.cells.map((c) => `${c.label}:${c.state === "nogames" ? "·" : c.display}`).join("  ")}`);
    });
  }
}
