// Letters game solver. A JavaScript version of letters_engine.py: keep the two
// in step, and run check_js_solvers.py after changing either one.

import { drawTiles, shuffle } from "./random.js";

const LETTER_COUNT = 9;

const VOWEL_STACK = "a".repeat(15) + "e".repeat(21) + "i".repeat(13) + "o".repeat(13) + "u".repeat(5);
const CONSONANT_STACK = Object.entries({
  b: 2, c: 3, d: 6, f: 2, g: 3, h: 2, j: 1, k: 1, l: 5, m: 4, n: 8,
  p: 4, q: 1, r: 9, s: 9, t: 9, v: 1, w: 1, x: 1, y: 1, z: 1,
}).map(([letter, count]) => letter.repeat(count)).join("");

const sortLetters = (text) => [...text].sort().join("");

let wordIndex = null; // Sorted letters -> every word that uses exactly those letters
let loading = null;

export function setWordList(text) {
  wordIndex = new Map();
  for (const word of text.split(/\s+/)) {
    if (!word) continue;
    const key = sortLetters(word);
    const anagrams = wordIndex.get(key);
    if (anagrams) anagrams.push(word);
    else wordIndex.set(key, [word]);
  }
}

// Load the word list once. A failed attempt can be tried again.
export function loadWordList() {
  loading ??= (async () => {
    const response = await fetch(new URL("wordlist/eowl_words.txt", import.meta.url));
    if (!response.ok) throw new Error(`Word list request failed: ${response.status}`);
    setWordList(await response.text());
  })().catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}

export function drawLetters(vowelCount, random) {
  return shuffle([
    ...drawTiles([...VOWEL_STACK], vowelCount, random),
    ...drawTiles([...CONSONANT_STACK], LETTER_COUNT - vowelCount, random),
  ], random).join("");
}

// Every group of `size` items, keeping their order.
function* combinations(items, size, start = 0) {
  if (size === 0) {
    yield [];
    return;
  }
  for (let i = start; i <= items.length - size; i += 1) {
    for (const rest of combinations(items, size - 1, i + 1)) yield [items[i], ...rest];
  }
}

function findWordsOfLength(letters, length) {
  const keys = new Set();
  for (const group of combinations([...letters].sort(), length)) keys.add(group.join(""));
  return [...keys].flatMap((key) => wordIndex.get(key) ?? []).sort();
}

// The longest and second-longest words, as [{ length, words }].
export function solve(letters) {
  const results = [];
  for (let length = letters.length; length > 0 && results.length < 2; length -= 1) {
    const words = findWordsOfLength(letters, length);
    if (words.length) results.push({ length, words });
  }
  return results;
}

// "valid", "letters" if it needs letters that are not available, or "unknown"
// if it is not in the word list.
export function checkWord(letters, word) {
  const cleaned = word.trim().toLowerCase();
  const available = [...letters];
  for (const letter of cleaned) {
    const index = available.indexOf(letter);
    if (index === -1) return "letters";
    available.splice(index, 1);
  }
  return wordIndex.get(sortLetters(cleaned))?.includes(cleaned) ? "valid" : "unknown";
}
