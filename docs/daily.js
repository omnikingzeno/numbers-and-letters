// The daily challenge: one letters round, one numbers round and one conundrum,
// the same for everybody each day, with one attempt at each.

export const TYPES = ["letters", "numbers", "conundrum"];

const SITE_URL = "https://omnikingzeno.github.io/numbers-and-letters/";
const STORAGE_KEY = "daily";
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const FIRST_DAY = Date.UTC(2026, 11, 29); // Challenge number 1

// Every challenge starts at midnight UTC, so it changes for everybody at once.
export const dayNumber = (time) => Math.floor((time - FIRST_DAY) / MS_PER_DAY) + 1;
export const dayStart = (day) => new Date(FIRST_DAY + (day - 1) * MS_PER_DAY);

// The player's attempts today, saved so that reloading does not give another go.
// Each round holds: deadline (when its clock ends), what was entered, and once it
// is over, a result.

let today = { day: null, rounds: {} };
let puzzles = null;

// Load the current challenge, picking up any saved attempts at it. Only puzzles
// that have been published can be loaded: they are made by tools/make-daily.mjs.
export async function openToday() {
  const response = await fetch("daily.json", { cache: "no-cache" });
  if (!response.ok) throw new Error(`Daily challenge request failed: ${response.status}`);
  const published = (await response.json()).puzzles;

  // Go by the server's clock, so a wrong date on the player's device doesn't matter.
  const serverTime = Date.parse(response.headers.get("date"));
  const day = dayNumber(Number.isNaN(serverTime) ? Date.now() : serverTime);
  const current = published.find((puzzle) => puzzle.day === day);
  if (!current) throw new Error(`Challenge ${day} has not been published`);

  puzzles = current;
  if (today.day === day) return;
  today = { day, rounds: {} };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.day === day && saved.rounds) today = saved;
  } catch {
    // Nothing usable was saved, so start afresh.
  }
}

export const getPuzzle = (type) => puzzles[type];
export const getDay = () => today.day;
export const getAttempt = (type) => today.rounds[type] ?? {};
export const isFinished = (type) => Boolean(getAttempt(type).result);
export const nextUnfinished = () => TYPES.find((type) => !isFinished(type));

export function saveAttempt(type, changes) {
  today.rounds[type] = { ...getAttempt(type), ...changes };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(today));
  } catch {
    // Attempts still count until the page is closed.
  }
}

// Results in words, without giving any answers away.

export function describeResult(type) {
  const { result } = getAttempt(type);
  if (type === "letters") {
    return result.length ? `${result.length} letters out of a possible ${result.best}` : "No word this time";
  }
  if (type === "numbers") {
    if (result.distance === null) return "No answer this time";
    return result.distance === 0 ? "Hit the target" : `${result.distance} away`;
  }
  return result.seconds === null ? "Not solved" : `Solved in ${result.seconds}s`;
}

export function shareText() {
  const letters = getAttempt("letters").result;
  const numbers = getAttempt("numbers").result;
  const conundrum = getAttempt("conundrum").result;

  const lettersBar = "🟩".repeat(letters.length) + "⬜".repeat(letters.best - letters.length);
  let numbersMark = "⬜";
  if (numbers.distance === 0) numbersMark = "🟩";
  else if (numbers.distance !== null && numbers.distance <= 10) numbersMark = "🟨";
  const conundrumMark = conundrum.seconds === null ? "⬜" : "🟩";

  return [
    `Numbers and Letters daily #${today.day}`,
    "",
    `Letters ${lettersBar} ${letters.length}/${letters.best}`,
    `Numbers ${numbersMark} ${describeResult("numbers")}`,
    `Conundrum ${conundrumMark} ${describeResult("conundrum")}`,
    "",
    SITE_URL,
  ].join("\n");
}
