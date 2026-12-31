// Makes the current daily challenge, for the GitHub job that publishes the site.
//
//   DAILY_KEY=... node tools/make-daily.mjs
//
// Every puzzle depends on DAILY_KEY, which is stored as a GitHub Actions secret.
// Without it, nobody can work out future puzzles from this code. Never commit the
// key or docs/daily.json, and never print a puzzle: the job's logs are public.

import { createHmac } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { dayNumber } from "../docs/daily.js";
import * as lettersSolver from "../docs/letters-solver.js";
import * as numbersSolver from "../docs/numbers-solver.js";
import { pick, seededRandom, shuffle } from "../docs/random.js";
import { CONUNDRUM_WORDS } from "./conundrum-words.mjs";

const docs = new URL("../docs/", import.meta.url);

const MIN_KEY_LENGTH = 32;
const MIN_LONGEST_WORD = 7;
const MIN_NUMBERS_NEEDED = 4;
// The nightly job publishes at 23:45 UTC, so the next challenge is ready by midnight.
// The page doesn't show it until its day begins.
const PUBLISH_EARLY_MS = 20 * 60 * 1000;

function makeLetters(random) {
  for (;;) {
    const letters = lettersSolver.drawLetters(pick([3, 4, 4, 4, 5], random), random);
    if (lettersSolver.solve(letters)[0]?.length >= MIN_LONGEST_WORD) return { letters };
  }
}

// Always possible to hit exactly, but never with just a couple of numbers.
function makeNumbers(random) {
  for (;;) {
    const numbers = numbersSolver.drawNumbers(pick([0, 1, 1, 2, 2, 3, 4], random), random);
    const target = numbersSolver.drawTarget(random);
    const { distance, solutions } = numbersSolver.findBestSolutions(target, numbers);
    if (distance === 0 && solutions[0].expression.match(/\d+/g).length >= MIN_NUMBERS_NEEDED) {
      return { numbers, target };
    }
  }
}

// The answer is left out on purpose: the page works it out from the word list.
function makeConundrum(answer, random) {
  for (;;) {
    const letters = shuffle([...answer], random).join("");
    const inPlace = [...letters].filter((letter, index) => letter === answer[index]).length;
    if (inPlace <= 2) return { letters };
  }
}

export function loadWordList() {
  lettersSolver.setWordList(readFileSync(new URL("wordlist/eowl_words.txt", docs), "utf8"));
}

export function makePuzzles(key, day) {
  const code = (text) => createHmac("sha256", key).update(text).digest("hex");
  const random = (type) => seededRandom(code(`${type} ${day}`));

  // Go through every word once, in an order only the key can give, then repeat.
  const words = CONUNDRUM_WORDS
    .map((word) => ({ word, position: code(`conundrum word ${word}`) }))
    .sort((a, b) => (a.position < b.position ? -1 : 1));
  const { word } = words[(((day - 1) % words.length) + words.length) % words.length];

  return {
    day,
    letters: makeLetters(random("letters")),
    numbers: makeNumbers(random("numbers")),
    conundrum: makeConundrum(word, random("conundrum")),
  };
}

function main() {
  const key = process.env.DAILY_KEY ?? "";
  if (key.length < MIN_KEY_LENGTH) {
    console.error(`DAILY_KEY is missing or shorter than ${MIN_KEY_LENGTH} characters.`);
    process.exit(1);
  }
  loadWordList();
  const now = Date.now();
  const days = [...new Set([dayNumber(now), dayNumber(now + PUBLISH_EARLY_MS)])];
  const puzzles = days.map((day) => makePuzzles(key, day));
  writeFileSync(new URL("daily.json", docs), `${JSON.stringify({ puzzles })}\n`);
  console.log(`Made challenge ${days.join(" and ")}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
