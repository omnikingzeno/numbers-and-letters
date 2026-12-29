import * as lettersSolver from "./letters-solver.js";
import { ClockMusic } from "./music.js";
import * as numbersSolver from "./numbers-solver.js";

const $ = (id) => document.getElementById(id);

const ROUND_MS = ClockMusic.ROUND_SECONDS * 1000;
const WEDGE_LENGTH = 2 * Math.PI * 48;
const VISIBLE_SOLUTIONS = 3;
const LEAD_IN_SECONDS = 3; // Time to copy down the letters or numbers
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const ROUNDS = {
  letters: {
    name: "Letters round",
    title: "How many vowels?",
    help: "The other letters will be consonants. Once all nine are out, you get 3 seconds to copy them down before the clock starts.",
    options: [3, 4, 5].map((count) => ({ count, label: "vowels" })),
    again: "Play another letters round",
    change: "Go to the numbers round",
    other: "numbers",
  },
  numbers: {
    name: "Numbers round",
    title: "How many large numbers?",
    help: "Large numbers are 25, 50, 75 and 100. The rest will be from 1 to 10. Once the target is out, you get 3 seconds to copy everything down before the clock starts.",
    options: [0, 1, 2, 3, 4].map((count) => ({ count, label: "large" })),
    again: "Play another numbers round",
    change: "Go to the letters round",
    other: "letters",
  },
};

let roundType = null;
let round = null; // What was dealt in the current round
let words = [];
let deadline = 0;
let timer = null;
let stoppedEarly = false;
// Goes up whenever a round starts or is left, so work left over from an old round is ignored.
let session = 0;

// Helpers

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function showWordListError(retry) {
  const button = element("button", "quiet", "Try again");
  button.type = "button";
  button.addEventListener("click", () => {
    $("error").hidden = true;
    retry();
  });
  $("error").replaceChildren(
    "The word list didn't load. Check your internet connection, then try again. ",
    button,
  );
  $("error").hidden = false;
}

function showScreen(name) {
  for (const screen of document.querySelectorAll(".screen")) {
    screen.hidden = screen.id !== `screen-${name}`;
  }
  $("error").hidden = true;
  $("announcer").textContent = "";
  document.querySelector(`#screen-${name} h1`).focus({ preventScroll: true });
  scrollTo(0, 0);
}

// Choosing a round

function leaveRound() {
  session += 1;
  clearInterval(timer);
  timer = null;
  ClockMusic.stop();
}

function goHome() {
  leaveRound();
  showScreen("home");
}

function openSetup(type) {
  leaveRound();
  roundType = type;
  const config = ROUNDS[type];
  $("setup-title").textContent = config.title;
  $("setup-help").textContent = config.help;
  $("setup-options").replaceChildren(
    ...config.options.map(({ count, label }) => {
      const button = element("button", "option");
      button.type = "button";
      button.append(element("strong", "", count), label);
      button.addEventListener("click", () => startRound(count));
      return button;
    }),
  );
  showScreen("setup");
}

// Dealing

function prepareRoundScreen() {
  const isLetters = roundType === "letters";
  words = [];
  round = null;
  $("round-title").textContent = ROUNDS[roundType].name;
  $("target").hidden = isLetters;
  $("target-value").textContent = "???";
  $("tiles").className = `tiles ${roundType}`;
  $("tiles").style.setProperty("--count", isLetters ? 9 : 6);
  $("tiles").replaceChildren(
    ...Array.from({ length: isLetters ? 9 : 6 }, () => element("li", "tile")),
  );
  $("play").hidden = false;
  $("play").classList.toggle("with-words", isLetters);
  $("play").classList.add("waiting");
  $("lead-in").hidden = true;
  $("word-form").hidden = !isLetters;
  $("word-input").value = "";
  setWordEntry(false);
  renderWords();
  $("stop-button").disabled = true;
  $("results").hidden = true;
  drawClock(ROUND_MS);
}

async function startRound(count) {
  ClockMusic.unlock();
  leaveRound();
  const current = session;
  const isLetters = roundType === "letters";
  prepareRoundScreen();
  showScreen("round");

  if (isLetters) {
    try {
      await lettersSolver.loadWordList();
    } catch {
      if (current === session) showWordListError(() => startRound(count));
      return;
    }
    if (current !== session) return;
  }

  const dealt = isLetters
    ? { letters: lettersSolver.drawLetters(count) }
    : { numbers: numbersSolver.drawNumbers(count), target: numbersSolver.drawTarget() };
  const values = isLetters ? [...dealt.letters.toUpperCase()] : dealt.numbers;
  for (const [index, tile] of [...$("tiles").children].entries()) {
    await wait(isLetters ? 220 : 300);
    if (current !== session) return;
    tile.textContent = values[index];
    tile.classList.add("shown");
  }
  if (!isLetters) {
    await rollTarget(dealt.target, current);
  }
  // A failure here only means playing without music.
  await ClockMusic.render().catch(() => {});
  if (current !== session) return;

  round = dealt;
  stoppedEarly = false;
  await showLeadIn(current);
  if (current === session) startClock(current);
}

async function rollTarget(target, current) {
  const spins = reducedMotion.matches ? 0 : 12;
  for (let spin = 0; spin < spins && current === session; spin += 1) {
    $("target-value").textContent = 100 + Math.floor(Math.random() * 900);
    await wait(60);
  }
  if (current === session) $("target-value").textContent = target;
}

async function showLeadIn(current) {
  $("announcer").textContent = roundType === "letters"
    ? `Your letters are ${[...round.letters.toUpperCase()].join(", ")}. The round starts in ${LEAD_IN_SECONDS} seconds.`
    : `Your numbers are ${round.numbers.join(", ")}. The target is ${round.target}. The round starts in ${LEAD_IN_SECONDS} seconds.`;
  for (let count = LEAD_IN_SECONDS; count > 0 && current === session; count -= 1) {
    $("lead-in-count").textContent = count;
    $("lead-in").hidden = false;
    await wait(1000);
  }
}

// Clock

for (let second = 0; second < 30; second += 1) {
  const tick = document.createElementNS("http://www.w3.org/2000/svg", "line");
  const major = second % 5 === 0;
  tick.setAttribute("class", major ? "clock-tick major" : "clock-tick");
  tick.setAttribute("y1", -94);
  tick.setAttribute("y2", major ? -80 : -87);
  tick.setAttribute("transform", `rotate(${second * 12})`);
  $("clock-ticks").append(tick);
}

function drawClock(msLeft) {
  const elapsed = 1 - msLeft / ROUND_MS;
  $("clock-hand").setAttribute("transform", `rotate(${elapsed * 360})`);
  $("clock-wedge").style.strokeDasharray = `${elapsed * WEDGE_LENGTH} ${WEDGE_LENGTH}`;
  $("clock-seconds").textContent = Math.ceil(msLeft / 1000);
}

function startClock(current) {
  ClockMusic.play(() => current === session).catch(() => {});
  deadline = performance.now() + ROUND_MS;
  $("lead-in").hidden = true;
  $("play").classList.remove("waiting");
  $("stop-button").disabled = false;
  $("announcer").textContent = "The clock has started.";
  if (roundType === "letters") {
    setWordEntry(true);
    $("word-input").focus({ preventScroll: true });
  }
  timer = setInterval(() => {
    const msLeft = Math.max(0, deadline - performance.now());
    drawClock(msLeft);
    if (msLeft === 0) endRound();
  }, 50);
}

function endRound() {
  clearInterval(timer);
  timer = null;
  $("stop-button").disabled = true;
  $("announcer").textContent = "";
  if (roundType === "letters") {
    addWords(); // Count a word that was typed but not entered yet
    setWordEntry(false);
  }
  showResults();
}

// Writing words

function setWordEntry(enabled) {
  $("word-input").disabled = !enabled;
  $("word-form").querySelector("[type=submit]").disabled = !enabled;
}

function addWords() {
  const typed = $("word-input").value.toLowerCase().split(/[\s,]+/).filter(Boolean);
  $("word-input").value = "";
  words = [...new Set([...words, ...typed])];
  renderWords();
}

function renderWords() {
  $("word-list").replaceChildren(
    ...words.map((word) => {
      const item = element("li");
      const button = element("button", "", word);
      const cross = element("span", "", "×");
      cross.setAttribute("aria-hidden", "true");
      button.type = "button";
      button.setAttribute("aria-label", `Remove ${word}`);
      button.append(cross);
      button.addEventListener("click", () => {
        if (!timer) return;
        words = words.filter((other) => other !== word);
        renderWords();
        $("word-input").focus();
      });
      item.append(button);
      return item;
    }),
  );
}

// Results

function showResults() {
  $("results-body").replaceChildren(
    ...(roundType === "letters" ? letterResults() : numberResults()),
  );
  $("again-button").textContent = ROUNDS[roundType].again;
  $("switch-button").textContent = ROUNDS[roundType].change;
  $("play").hidden = true;
  $("results").hidden = false;
  const heading = $("results-body").querySelector("h2");
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

function letterResults() {
  const checked = words.map((word) => ({
    word,
    status: lettersSolver.checkWord(round.letters, word),
  }));
  const best = lettersSolver.solve(round.letters);
  const correct = checked.filter(({ status }) => status === "valid");
  const incorrect = checked.filter(({ status }) => status !== "valid");
  correct.sort((a, b) => b.word.length - a.word.length);
  const found = new Set(correct.map(({ word }) => word));

  let summary = `${correct.length} of your ${checked.length} words are correct.`;
  if (checked.length === 0) summary = "You didn't write any words this time.";
  if (checked.length === 1) summary = `Your word is ${correct.length ? "correct" : "not correct"}.`;

  const nodes = [element("h2", "", stoppedEarly ? "How you did" : "Time's up"), element("p", "", summary)];

  if (checked.length) {
    const list = element("ul", "verdicts");
    for (const { word, status } of [...correct, ...incorrect]) {
      const item = element("li", status === "valid" ? "correct" : "incorrect");
      const mark = element("span", "mark", status === "valid" ? "✓" : "✗");
      mark.setAttribute("role", "img");
      mark.setAttribute("aria-label", status === "valid" ? "Correct" : "Incorrect");
      const reason = {
        valid: `${word.length} letters`,
        letters: "Uses letters you didn't have",
        unknown: "Not in the word list",
      }[status];
      const detail = element("div");
      detail.append(element("b", "", word.toUpperCase()), " ", element("span", "", reason));
      item.append(mark, detail);
      list.append(item);
    }
    nodes.push(element("h3", "", "Your words"), list);
  }

  if (!best.length) nodes.push(element("p", "", "There are no words in these letters."));
  best.forEach((group, index) => {
    const name = index === 0 ? "Longest possible" : "Second longest";
    const list = element("ul", "best-words");
    for (const word of group.words) {
      const got = found.has(word);
      list.append(element("li", got ? "found" : "", got ? `${word.toUpperCase()} (you got it)` : word.toUpperCase()));
    }
    nodes.push(element("h3", "", `${name}: ${group.length} letters`), list);
  });
  return nodes;
}

function numberResults() {
  const { distance, solutions } = numbersSolver.findBestSolutions(round.target, round.numbers);
  const nodes = [element("h2", "", "Did you get it?")];
  const many = solutions.length > 1;
  if (distance === 0) {
    nodes.push(element("p", "", many
      ? `Here are some ways to make ${round.target}:`
      : `Here's a way to make ${round.target}:`));
  } else {
    nodes.push(element("p", "", `${round.target} can't be made with these numbers. The closest you can get is ${distance} away:`));
  }

  const pretty = ({ expression, value }) =>
    `${expression.replaceAll("*", "×").replaceAll("/", "÷").replaceAll("-", "−")} = ${value}`;
  const listOf = (items) => {
    const list = element("ul", "solutions");
    list.append(...items.map((item) => element("li", "", pretty(item))));
    return list;
  };
  nodes.push(listOf(solutions.slice(0, VISIBLE_SOLUTIONS)));

  const rest = solutions.slice(VISIBLE_SOLUTIONS);
  if (rest.length) {
    const more = element("details");
    more.append(element("summary", "", `Show ${rest.length} more`), listOf(rest));
    nodes.push(more);
  }
  return nodes;
}

// Music setting

function readMuted() {
  try {
    return localStorage.getItem("music") === "off";
  } catch {
    return false;
  }
}

let muted = readMuted();

function applyMuted() {
  ClockMusic.setMuted(muted);
  $("music-button").textContent = muted ? "Unmute music" : "Mute music";
}

$("music-button").addEventListener("click", () => {
  muted = !muted;
  applyMuted();
  try {
    localStorage.setItem("music", muted ? "off" : "on");
  } catch {
    // The setting still applies until the page is closed.
  }
});

$("home-button").addEventListener("click", goHome);
$("choose-letters").addEventListener("click", () => openSetup("letters"));
$("choose-numbers").addEventListener("click", () => openSetup("numbers"));
$("again-button").addEventListener("click", () => openSetup(roundType));
$("switch-button").addEventListener("click", () => openSetup(ROUNDS[roundType].other));
$("stop-button").addEventListener("click", () => {
  if (!timer) return;
  ClockMusic.stop();
  stoppedEarly = true;
  endRound();
});
$("word-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (timer) addWords();
});

applyMuted();
ClockMusic.render().catch(() => {});
lettersSolver.loadWordList().catch(() => {}); // Retried when a letters round starts
