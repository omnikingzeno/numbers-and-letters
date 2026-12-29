// Numbers game solver. A JavaScript version of numbers_engine.py: keep the two
// in step, and run check_js_solvers.py after changing either one.

import { drawTiles } from "./random.js";

const LARGE_NUMBERS = [25, 50, 75, 100];
const SMALL_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((number) => [number, number]);
const ROUND_NUMBER_COUNT = 6;

export function drawNumbers(largeCount, random) {
  return [
    ...drawTiles(LARGE_NUMBERS, largeCount, random),
    ...drawTiles(SMALL_NUMBERS, ROUND_NUMBER_COUNT - largeCount, random),
  ];
}

export const drawTarget = (random = Math.random) => 100 + Math.floor(random() * 900);

function compareLists(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return a.length - b.length;
}

// Every group of `size` positions from 0 to count - 1, in order.
function positionGroups(count, size, start = 0) {
  if (size === 0) return [[]];
  const groups = [];
  for (let i = start; i <= count - size; i += 1) {
    for (const rest of positionGroups(count, size - 1, i + 1)) groups.push([i, ...rest]);
  }
  return groups;
}

// Every different way to split sorted numbers into two groups.
function splitInTwo(numbers) {
  const seen = new Set();
  const splits = [];
  for (let size = 1; size <= numbers.length / 2; size += 1) {
    for (const positions of positionGroups(numbers.length, size)) {
      // When the halves are equal in size, each split would come up twice.
      if (size * 2 === numbers.length && positions[0] !== 0) continue;
      const left = positions.map((position) => numbers[position]);
      const right = numbers.filter((_, position) => !positions.includes(position));
      const split = compareLists(left, right) <= 0 ? [left, right] : [right, left];
      const key = split.join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      splits.push(split);
    }
  }
  return splits;
}

// Whether the first bracket closes at the very end of the expression.
function isGrouped(expression) {
  if (!expression.startsWith("(") || !expression.endsWith(")")) return false;
  let depth = 0;
  for (let i = 0; i < expression.length - 1; i += 1) {
    if (expression[i] === "(") depth += 1;
    else if (expression[i] === ")") depth -= 1;
    if (depth === 0) return false;
  }
  return true;
}

const wrap = (expression) =>
  /^\d+$/.test(expression) || isGrouped(expression) ? expression : `(${expression})`;

// Join two expressions, adding brackets where they are needed.
export const joinExpressions = (left, operator, right) =>
  `${wrap(left)} ${operator} ${wrap(right)}`;

// Every value that uses all of these sorted numbers, each with its simplest
// expression. `known` remembers groups of numbers already worked out.
function reachableValues(numbers, known) {
  const key = numbers.join(",");
  const remembered = known.get(key);
  if (remembered) return remembered;

  let entries;
  if (numbers.length === 1) {
    entries = [{ value: numbers[0], expression: String(numbers[0]), depth: 0, order: 0 }];
  } else {
    const best = new Map();
    let order = 0;
    const offer = (value, depth, left, operator, right) => {
      const existing = best.get(value);
      if (!existing || depth < existing.depth) {
        best.set(value, { value, depth, order, left, operator, right });
      }
      order += 1;
    };

    for (const [leftNumbers, rightNumbers] of splitInTwo(numbers)) {
      const rightEntries = reachableValues(rightNumbers, known);
      for (const left of reachableValues(leftNumbers, known)) {
        for (const right of rightEntries) {
          const a = left.value;
          const b = right.value;
          const depth = Math.max(left.depth, right.depth) + 1;
          offer(a + b, depth, left, "+", right);
          if (a !== 1 && b !== 1) offer(a * b, depth, left, "*", right);
          if (a >= b) offer(a - b, depth, left, "-", right);
          if (b >= a) offer(b - a, depth, right, "-", left);
          if (b > 1 && a % b === 0) offer(a / b, depth, left, "/", right);
          if (a > 1 && b % a === 0) offer(b / a, depth, right, "/", left);
        }
      }
    }

    entries = [...best.values()].sort((x, y) => x.order - y.order);
    for (const entry of entries) {
      entry.expression = joinExpressions(entry.left.expression, entry.operator, entry.right.expression);
    }
  }

  known.set(key, entries);
  return entries;
}

// The closest reachable results, simplest first, with one expression for each
// different group of numbers that gets equally close to the target.
export function findBestSolutions(target, numbers) {
  const subsets = new Map();
  for (let size = 1; size <= numbers.length; size += 1) {
    for (const positions of positionGroups(numbers.length, size)) {
      const subset = positions.map((position) => numbers[position]).sort((a, b) => a - b);
      subsets.set(subset.join(","), subset);
    }
  }

  const known = new Map();
  let distance = Infinity;
  let found = [];
  for (const subset of subsets.values()) {
    for (const { value, expression, depth } of reachableValues(subset, known)) {
      const gap = Math.abs(value - target);
      if (gap > distance) continue;
      if (gap < distance) {
        distance = gap;
        found = [];
      }
      found.push({ value, expression, depth, size: subset.length });
    }
  }

  found.sort((a, b) =>
    a.size - b.size || a.depth - b.depth || (a.expression < b.expression ? -1 : 1));
  return {
    distance,
    solutions: found.map(({ expression, value }) => ({ expression, value })),
  };
}
