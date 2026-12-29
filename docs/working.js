// After a daily numbers round, the player says what number they reached, then
// shows how. Nothing here has a time limit or reveals the answer.

import { button, element, prettySum } from "./dom.js";
import { joinExpressions } from "./numbers-solver.js";

const OPERATORS = {
  "+": { name: "plus", apply: (a, b) => a + b },
  "-": { name: "minus", apply: (a, b) => a - b },
  "*": { name: "times", apply: (a, b) => a * b },
  "/": { name: "divided by", apply: (a, b) => a / b },
};

// Ask for the number reached. Calls onDeclare with it, or null for no answer.
export function askForNumber(onDeclare) {
  const form = element("form", "declare");
  const label = element("label", "", "Your number");
  const row = element("div", "word-entry");
  const input = element("input");
  const submit = element("button", "solid", "That's my number");
  const note = element("p", "note");
  input.id = "declared-number";
  input.inputMode = "numeric";
  input.autocomplete = "off";
  input.maxLength = 6;
  label.htmlFor = input.id;
  submit.type = "submit";
  note.setAttribute("role", "status");
  row.append(input, submit);
  form.append(label, row, note, button("quiet", "I didn't get one", () => onDeclare(null)));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const typed = input.value.trim();
    if (/^[1-9]\d*$/.test(typed)) onDeclare(Number(typed));
    else note.textContent = "Type a whole number, such as 250.";
  });
  return [
    element("h2", "", "What number did you reach?"),
    element("p", "", "Next, you'll show how you made it. You'll see the answers after that."),
    form,
  ];
}

// Let the player build their sum. Calls onFinish with the expression, or null.
export function askForWorking(numbers, declared, onFinish) {
  const panel = element("div", "working");
  const start = numbers.map((value) => ({ value, expression: String(value) }));
  let history = []; // Earlier states, for undoing
  let state = { tiles: start, steps: [] };
  let chosen = null; // Position of the first number tapped
  let operator = null;
  let message = "";

  function reset() {
    chosen = null;
    operator = null;
    message = "";
  }

  function combine(position) {
    const left = state.tiles[chosen];
    const right = state.tiles[position];
    const value = OPERATORS[operator].apply(left.value, right.value);
    const sum = prettySum(`${left.value} ${operator} ${right.value}`);
    if (value < 0 || !Number.isInteger(value)) {
      reset();
      message = `${sum} doesn't give a whole number of zero or more, so it isn't allowed.`;
      return;
    }
    const joined = { value, expression: joinExpressions(left.expression, operator, right.expression) };
    history.push(state);
    state = {
      tiles: [...state.tiles.filter((_, i) => i !== chosen && i !== position), joined],
      steps: [...state.steps, `${sum} = ${value}`],
    };
    reset();
    if (value === declared) onFinish(joined.expression);
  }

  function tapNumber(position) {
    message = "";
    if (chosen === position) reset();
    else if (chosen !== null && operator) combine(position);
    else chosen = position;
  }

  // Redraw, keeping keyboard focus on the same control where it still exists.
  function draw() {
    const focused = panel.contains(document.activeElement) ? document.activeElement.dataset.key : null;

    const tiles = element("div", "working-tiles");
    state.tiles.forEach(({ value }, position) => {
      const tile = button("working-tile", String(value), () => { tapNumber(position); draw(); });
      tile.setAttribute("aria-pressed", String(chosen === position));
      tile.dataset.key = `tile-${position}`;
      tiles.append(tile);
    });

    const operators = element("div", "working-operators");
    for (const [symbol, { name }] of Object.entries(OPERATORS)) {
      const control = button("working-operator", prettySum(symbol), () => { operator = symbol; draw(); });
      control.disabled = chosen === null;
      control.setAttribute("aria-label", name);
      control.setAttribute("aria-pressed", String(operator === symbol));
      control.dataset.key = `operator-${symbol}`;
      operators.append(control);
    }

    const steps = element("ol", "working-steps");
    steps.append(...state.steps.map((step) => element("li", "", step)));

    const undo = button("quiet", "Undo", () => { state = history.pop(); reset(); draw(); });
    undo.disabled = history.length === 0;
    undo.dataset.key = "undo";
    const giveUp = button("quiet", "I can't make it", () => onFinish(null));
    giveUp.dataset.key = "give-up";
    const actions = element("div", "actions");
    actions.append(undo, giveUp);

    const note = element("p", "note", message);
    note.setAttribute("role", "status");
    panel.replaceChildren(tiles, operators, note, steps, actions);
    if (focused) {
      (panel.querySelector(`[data-key="${focused}"]:not(:disabled)`) ?? panel.querySelector("button")).focus();
    }
  }

  draw();
  return [
    element("h2", "", `Show how you made ${declared}`),
    element("p", "", "Tap a number, then a sign, then another number."),
    panel,
  ];
}
