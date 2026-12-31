import * as daily from "./daily.js";
import { $, button, element, prettySum } from "./dom.js";
import * as lettersSolver from "./letters-solver.js";
import { ClockMusic } from "./music.js";
import * as numbersSolver from "./numbers-solver.js";
import { askForNumber, askForWorking } from "./working.js";

const ROUND_MS = ClockMusic.ROUND_SECONDS * 1000;
const WEDGE_LENGTH = 2 * Math.PI * 48;
const VISIBLE_SOLUTIONS = 3;
const LEAD_IN_SECONDS = 3; // Time to copy down the letters or numbers
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const ROUNDS = {
  letters: {
    name: "Letters round",
    tileCount: 9,
    revealMs: 220,
    entry: {
      label: "Your words",
      button: "Add",
      help: "Press Enter after each word. You'll see which ones are correct when time runs out.",
    },
    setup: {
      title: "How many vowels?",
      help: "The other letters will be consonants. Once all nine are out, you get 3 seconds to copy them down before the clock starts.",
      options: [3, 4, 5],
      unit: "vowels",
    },
    again: "Play another letters round",
    change: "Go to the numbers round",
    other: "numbers",
    dailyHelp: "Write down every word you can make from nine letters.",
  },
  numbers: {
    name: "Numbers round",
    tileCount: 6,
    revealMs: 300,
    setup: {
      title: "How many large numbers?",
      help: "Large numbers are 25, 50, 75 and 100. The rest will be from 1 to 10. Once the target is out, you get 3 seconds to copy everything down before the clock starts.",
      options: [0, 1, 2, 3, 4],
      unit: "large",
    },
    again: "Play another numbers round",
    change: "Go to the letters round",
    other: "letters",
    dailyHelp: "Reach the target from six numbers. Have a pen and paper ready.",
  },
  conundrum: {
    name: "Conundrum",
    tileCount: 9,
    revealMs: 120,
    entry: {
      label: "Your answer",
      button: "Check",
      help: "Unscramble all nine letters into one word. You can guess as often as you like.",
    },
    dailyHelp: "Unscramble one nine-letter word.",
  },
};

let roundType = null;
let isDaily = false;
let round = null; // What was dealt in the current round
let words = [];
let deadline = 0;
let timer = null;
let stoppedEarly = false;
// Goes up whenever a round starts or is left, so work left over from an old round is ignored.
let session = 0;

// Helpers

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function showError(message, retry) {
  const tryAgain = button("quiet", "Try again", () => {
    $("error").hidden = true;
    retry();
  });
  $("error").replaceChildren(
    message,
    tryAgain,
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
  if (timer && roundType === "letters") addWords(); // Keep a half-typed daily word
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
  isDaily = false;
  const { title, help, options, unit } = ROUNDS[type].setup;
  $("setup-title").textContent = title;
  $("setup-help").textContent = help;
  $("setup-options").replaceChildren(
    ...options.map((count) => {
      const option = button("option", "", () => startRound(count));
      option.append(element("strong", "", count), unit);
      return option;
    }),
  );
  showScreen("setup");
}

// Daily challenge

async function openDaily() {
  leaveRound();
  const current = session;
  try {
    await daily.openToday();
  } catch {
    if (current === session) {
      showError("Today's challenge isn't available right now. Check your internet connection, or try again in a few minutes. ", openDaily);
    }
    return;
  }
  if (current === session) showDaily();
}

// Stays on the challenge being played, even if a new day has just begun.
function showDaily() {
  leaveRound();
  const day = daily.getDay();
  const date = daily.dayStart(day).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  $("daily-date").textContent = `Number ${day}, ${date}`;
  const next = daily.dayStart(day + 1).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  $("daily-next").textContent = `The next challenge arrives at ${next} your time.`;
  $("daily-rounds").replaceChildren(
    ...daily.TYPES.map((type) => {
      const finished = daily.isFinished(type);
      const { name, dailyHelp } = ROUNDS[type];
      const item = element("li", finished ? "finished" : "");
      const text = element("div");
      text.append(element("strong", "", name), element("span", "", finished ? daily.describeResult(type) : dailyHelp));
      let action = "Play";
      if (finished) action = "See answers";
      else if (daily.getAttempt(type).deadline) action = "Continue";
      const open = button(finished ? "quiet" : "solid", action, () => startDailyRound(type));
      open.setAttribute("aria-label", `${action}: ${name}`);
      item.append(text, open);
      return item;
    }),
  );
  const complete = !daily.nextUnfinished();
  $("daily-rules").hidden = complete;
  $("daily-share").hidden = !complete;
  $("share-note").textContent = "";
  if (complete) $("share-text").textContent = daily.shareText();
  showScreen("daily");
}

// Phones get their share menu. Everything else copies the text.
async function shareDaily() {
  const text = daily.shareText();
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ text });
      return;
    } catch (error) {
      if (error.name === "AbortError") return; // The player closed the menu
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    $("share-note").textContent = "Copied. Paste it wherever you like.";
  } catch {
    getSelection().selectAllChildren($("share-text"));
    $("share-note").textContent = "Copying was blocked, so the text is selected for you to copy.";
  }
}

// Dealing

function prepareRoundScreen() {
  const { name, tileCount, entry } = ROUNDS[roundType];
  words = [];
  round = null;
  stoppedEarly = false;
  $("round-title").textContent = name;
  $("target").hidden = roundType !== "numbers";
  $("target-value").textContent = "???";
  $("tiles").className = `tiles ${roundType}`;
  $("tiles").style.setProperty("--count", tileCount);
  $("tiles").replaceChildren(...Array.from({ length: tileCount }, () => element("li", "tile")));
  $("play").hidden = false;
  $("play").classList.toggle("with-words", Boolean(entry));
  $("play").classList.add("waiting");
  $("lead-in").hidden = true;
  $("word-form").hidden = !entry;
  if (entry) {
    $("word-label").textContent = entry.label;
    $("word-submit").textContent = entry.button;
    $("word-help").textContent = entry.help;
  }
  $("word-input").value = "";
  setWordEntry(false);
  renderWords();
  $("stop-button").disabled = true;
  $("results").hidden = true;
  drawClock(ROUND_MS);
}

// Show the empty round screen, then get what will be dealt. Returns null if the
// player left or the word list failed to load.
async function dealRound(deal, retry) {
  ClockMusic.unlock();
  leaveRound();
  const current = session;
  prepareRoundScreen();
  showScreen("round");
  if (roundType !== "numbers") {
    try {
      await lettersSolver.loadWordList();
    } catch {
      if (current === session) {
        showError("The word list didn't load. Check your internet connection, then try again. ", retry);
      }
      return null;
    }
    if (current !== session) return null;
  }
  round = deal();
  return current;
}

async function startRound(count) {
  const current = await dealRound(
    () => (roundType === "letters"
      ? { letters: lettersSolver.drawLetters(count) }
      : { numbers: numbersSolver.drawNumbers(count), target: numbersSolver.drawTarget() }),
    () => startRound(count),
  );
  if (current !== null) revealAndStart(current);
}

// Start, carry on with or look back at one of today's rounds.
async function startDailyRound(type) {
  roundType = type;
  isDaily = true;
  const current = await dealRound(
    () => daily.getPuzzle(type),
    () => startDailyRound(type),
  );
  if (current === null) return;

  const attempt = daily.getAttempt(type);
  if (!attempt.deadline) {
    // Save this before anything is shown, so leaving now doesn't give extra time.
    const { tileCount, revealMs } = ROUNDS[type];
    const beforeClock = tileCount * revealMs + LEAD_IN_SECONDS * 1000 + 2000;
    daily.saveAttempt(type, { deadline: Date.now() + beforeClock + ROUND_MS });
    revealAndStart(current);
    return;
  }

  showAllTiles();
  words = attempt.words ?? [];
  renderWords();
  const msLeft = Math.min(ROUND_MS, attempt.deadline - Date.now());
  if (attempt.result) showResults();
  else if (msLeft > 0) startClock(current, msLeft);
  else endRound();
}

const tileValues = () =>
  (roundType === "numbers" ? round.numbers : [...round.letters.toUpperCase()]);

function showTile(tile, value) {
  tile.textContent = value;
  tile.classList.add("shown");
}

function showAllTiles() {
  const values = tileValues();
  [...$("tiles").children].forEach((tile, index) => showTile(tile, values[index]));
  if (roundType === "numbers") $("target-value").textContent = round.target;
}

async function revealAndStart(current) {
  const values = tileValues();
  for (const [index, tile] of [...$("tiles").children].entries()) {
    await wait(ROUNDS[roundType].revealMs);
    if (current !== session) return;
    showTile(tile, values[index]);
  }
  if (roundType === "numbers") await rollTarget(round.target, current);
  // A failure here only means playing without music.
  await ClockMusic.render().catch(() => {});
  if (current !== session) return;

  await showLeadIn(current);
  if (current === session) startClock(current, ROUND_MS);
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
  const dealt = roundType === "numbers"
    ? `Your numbers are ${round.numbers.join(", ")}. The target is ${round.target}.`
    : `Your letters are ${tileValues().join(", ")}.`;
  $("announcer").textContent = `${dealt} The round starts in ${LEAD_IN_SECONDS} seconds.`;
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

function startClock(current, msLeft) {
  ClockMusic.play(() => current === session, (ROUND_MS - msLeft) / 1000).catch(() => {});
  deadline = performance.now() + msLeft;
  if (isDaily) daily.saveAttempt(roundType, { deadline: Date.now() + msLeft });
  $("lead-in").hidden = true;
  $("play").classList.remove("waiting");
  $("stop-button").disabled = false;
  $("announcer").textContent = "The clock has started.";
  if (ROUNDS[roundType].entry) {
    setWordEntry(true);
    $("word-input").focus({ preventScroll: true });
  }
  timer = setInterval(() => {
    const left = Math.max(0, deadline - performance.now());
    drawClock(left);
    if (left === 0) endRound();
  }, 50);
}

function endRound() {
  if (roundType === "letters") addWords(); // Count a word that was typed but not entered yet
  if (roundType === "conundrum" && timer && isAnswer($("word-input").value)) {
    finishConundrum();
    return;
  }
  stopRound();
  if (!isDaily) {
    showResults();
    return;
  }

  daily.saveAttempt(roundType, { deadline: Date.now() });
  if (roundType === "numbers") {
    askForDailyNumber();
    return;
  }
  daily.saveAttempt(roundType, {
    result: roundType === "letters" ? bestLettersResult() : { seconds: null },
  });
  showResults();
}

function stopRound() {
  clearInterval(timer);
  timer = null;
  $("stop-button").disabled = true;
  $("announcer").textContent = "";
  setWordEntry(false);
}

// Writing words

function setWordEntry(enabled) {
  $("word-input").disabled = !enabled;
  $("word-submit").disabled = !enabled;
}

function addWords() {
  const typed = $("word-input").value.toLowerCase().split(/[\s,]+/).filter(Boolean);
  $("word-input").value = "";
  setWords([...new Set([...words, ...typed])]);
}

function setWords(updated) {
  words = updated;
  if (isDaily) daily.saveAttempt("letters", { words });
  renderWords();
}

function renderWords() {
  $("word-list").replaceChildren(
    ...words.map((word) => {
      const item = element("li");
      const remove = button("", word, () => {
        if (!timer) return;
        setWords(words.filter((other) => other !== word));
        $("word-input").focus();
      });
      const cross = element("span", "", "×");
      cross.setAttribute("aria-hidden", "true");
      remove.setAttribute("aria-label", `Remove ${word}`);
      remove.append(cross);
      item.append(remove);
      return item;
    }),
  );
}

// Solving the conundrum

// Only one word uses all nine letters, so the answer never has to be published.
const conundrumAnswer = () => lettersSolver.solve(round.letters)[0].words[0];
const isAnswer = (guess) => guess.trim().toLowerCase() === conundrumAnswer();

function guessConundrum() {
  const guess = $("word-input").value.trim();
  if (!guess) return;
  if (isAnswer(guess)) {
    finishConundrum();
    return;
  }
  $("word-input").value = "";
  $("word-help").textContent = `${guess.toUpperCase()} isn't it. Keep going.`;
  $("announcer").textContent = $("word-help").textContent;
}

function finishConundrum() {
  const secondsUsed = Math.ceil((ROUND_MS - Math.max(0, deadline - performance.now())) / 1000);
  stopRound();
  ClockMusic.stop();
  daily.saveAttempt("conundrum", {
    deadline: Date.now(),
    result: { seconds: Math.max(1, secondsUsed) },
  });
  showResults();
}

// Checking a daily numbers answer

function askForDailyNumber() {
  const finish = (expression, distance) => {
    daily.saveAttempt("numbers", { result: { expression, distance } });
    showResults();
  };
  const { declared } = daily.getAttempt("numbers");
  if (declared === undefined) {
    showPanel(askForNumber((number) => {
      if (number === null) {
        finish(null, null);
        return;
      }
      daily.saveAttempt("numbers", { declared: number });
      askForDailyNumber();
    }));
    return;
  }
  const distance = Math.abs(declared - round.target);
  if (round.numbers.includes(declared)) {
    finish(String(declared), distance); // One of the tiles, so no working needed
    return;
  }
  showPanel(askForWorking(round.numbers, declared, (expression) => {
    finish(expression, expression === null ? null : distance);
  }));
}

// Results

// Swap the clock for a panel, with its heading focused for screen readers.
function showPanel(nodes) {
  $("results-body").replaceChildren(...nodes);
  $("results-actions").hidden = true;
  $("play").hidden = true;
  $("results").hidden = false;
  const heading = $("results-body").querySelector("h2");
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

function showResults() {
  const makeResults = { letters: letterResults, numbers: numberResults, conundrum: conundrumResults };
  showPanel(makeResults[roundType]());
  $("results-actions").hidden = false;
  if (isDaily) {
    const next = daily.nextUnfinished();
    $("again-button").textContent = next ? `Next: ${ROUNDS[next].name.toLowerCase()}` : "See today's result";
    $("switch-button").textContent = "Back to the daily challenge";
    $("switch-button").hidden = !next;
  } else {
    $("again-button").textContent = ROUNDS[roundType].again;
    $("switch-button").textContent = ROUNDS[roundType].change;
    $("switch-button").hidden = false;
  }
}

function playNext() {
  if (!isDaily) openSetup(roundType);
  else if (daily.nextUnfinished()) startDailyRound(daily.nextUnfinished());
  else showDaily();
}

function bestLettersResult() {
  const valid = words.filter((word) => lettersSolver.checkWord(round.letters, word) === "valid");
  return {
    length: Math.max(0, ...valid.map((word) => word.length)),
    best: lettersSolver.solve(round.letters)[0].length,
  };
}

function conundrumResults() {
  const { seconds } = daily.getAttempt("conundrum").result;
  const answer = element("p", "conundrum-answer");
  answer.append("The answer was ", element("strong", "", conundrumAnswer().toUpperCase()));
  return [
    element("h2", "", seconds === null ? "Not this time" : `You got it in ${seconds} ${seconds === 1 ? "second" : "seconds"}`),
    answer,
  ];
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
  if (isDaily) return [...dailyNumberHeading(), ...numberAnswers()];

  // Nothing about the answers is shown until the player asks, not even whether
  // the target can be made.
  const reveal = button("solid reveal", "Show the answers", () => {
    const answers = numberAnswers();
    invitation.remove();
    reveal.replaceWith(...answers);
    answers[0].tabIndex = -1;
    answers[0].focus({ preventScroll: true });
  });
  const invitation = element("p", "", "Keep working on it, or see how close you could get.");
  return [element("h2", "", "Did you get it?"), invitation, reveal];
}

function numberAnswers() {
  const { distance, solutions } = numbersSolver.findBestSolutions(round.target, round.numbers);
  const pretty = ({ expression, value }) => `${prettySum(expression)} = ${value}`;
  const nodes = [];
  const many = solutions.length > 1;
  if (distance === 0) {
    nodes.push(element("p", "", many
      ? `Here are some ways to make ${round.target}:`
      : `Here's a way to make ${round.target}:`));
  } else {
    nodes.push(element("p", "", `${round.target} can't be made with these numbers. The closest you can get is ${distance} away:`));
  }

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

function dailyNumberHeading() {
  const { result, declared } = daily.getAttempt("numbers");
  if (result.expression === null) return [element("h2", "", "Not this time")];
  const working = declared === Number(result.expression)
    ? `You used the ${declared} on its own.`
    : `Your answer: ${prettySum(result.expression)} = ${declared}`;
  return [
    element("h2", "", result.distance === 0 ? "You got it" : `You were ${result.distance} away`),
    element("p", "your-working", working),
  ];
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
$("choose-daily").addEventListener("click", openDaily);
$("share-button").addEventListener("click", shareDaily);
$("again-button").addEventListener("click", playNext);
$("switch-button").addEventListener("click", () => {
  if (isDaily) showDaily();
  else openSetup(ROUNDS[roundType].other);
});
$("stop-button").addEventListener("click", () => {
  if (!timer) return;
  ClockMusic.stop();
  stoppedEarly = true;
  endRound();
});
$("word-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!timer) return;
  if (roundType === "conundrum") guessConundrum();
  else addWords();
});

applyMuted();
ClockMusic.render().catch(() => {});
lettersSolver.loadWordList().catch(() => {}); // Retried when a letters round starts
