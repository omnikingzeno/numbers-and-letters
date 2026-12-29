"""Check that the web page's JavaScript solvers match the Python ones.

Plays the same random rounds through both and compares every answer. Needs
Node.js 22 or later. Run it after changing a solver in either language:

    python check_js_solvers.py
"""

from __future__ import annotations

import argparse
import json
import random
import subprocess
import sys
from pathlib import Path
from typing import Any

import letters_engine
import numbers_engine

DOCS_DIR = Path(__file__).resolve().parent / "docs"

NODE_SCRIPT = """
const [docs, wordList] = process.argv.slice(1);
const { readFileSync } = await import("node:fs");
const letters = await import(docs + "/letters-solver.js");
const numbers = await import(docs + "/numbers-solver.js");
letters.setWordList(readFileSync(wordList, "utf8"));
const rounds = JSON.parse(readFileSync(0, "utf8"));
console.log(JSON.stringify({
  numbers: rounds.numbers.map((r) => numbers.findBestSolutions(r.target, r.numbers)),
  letters: rounds.letters.map((r) => ({
    best: letters.solve(r.letters),
    checks: r.words.map((word) => letters.checkWord(r.letters, word)),
  })),
}));
"""


def make_rounds(count: int, seed: int) -> dict[str, list[dict[str, Any]]]:
    """Make random rounds, with a mix of right and wrong words to check."""
    random.seed(seed)
    all_words = letters_engine.WORD_LIST_PATH.read_text(encoding="ascii").split()
    rounds: dict[str, list[dict[str, Any]]] = {"numbers": [], "letters": []}
    for index in range(count):
        rounds["numbers"].append(
            {
                "numbers": numbers_engine.draw_numbers(index % 5),
                "target": numbers_engine.draw_target(),
            }
        )
        letters = letters_engine.draw_letters(3 + index % 3)
        words = [word for g in letters_engine.solve(letters)["results"] for word in g["words"]]
        words += random.sample(all_words, 5)
        words += ["".join(random.sample(letters, 4)), "don't", letters.upper()]
        rounds["letters"].append({"letters": letters, "words": words})
    return rounds


def solve_in_python(rounds: dict[str, list[dict[str, Any]]]) -> dict[str, Any]:
    """Answer every round with the Python solvers."""
    return {
        "numbers": [
            numbers_engine.find_best_solutions(r["target"], tuple(r["numbers"]))
            for r in rounds["numbers"]
        ],
        "letters": [
            {
                "best": [
                    {"length": group["length"], "words": list(group["words"])}
                    for group in letters_engine.solve(r["letters"])["results"]
                ],
                "checks": [
                    letters_engine.check_word(r["letters"], word) for word in r["words"]
                ],
            }
            for r in rounds["letters"]
        ],
    }


def solve_in_javascript(rounds: dict[str, list[dict[str, Any]]]) -> dict[str, Any]:
    """Answer every round with the JavaScript solvers, using Node.js."""
    completed = subprocess.run(
        [
            "node",
            "--input-type=module",
            "-e",
            NODE_SCRIPT,
            DOCS_DIR.as_uri(),
            str(letters_engine.WORD_LIST_PATH),
        ],
        input=json.dumps(rounds),
        stdout=subprocess.PIPE,
        encoding="utf-8",
        check=True,
    )
    return json.loads(completed.stdout)


def main() -> int:
    """Compare both versions and report any difference."""
    parser = argparse.ArgumentParser(description="Compare JavaScript and Python solvers.")
    parser.add_argument("--rounds", type=int, default=200, help="Rounds of each game.")
    parser.add_argument("--seed", type=int, default=1)
    args = parser.parse_args()

    rounds = make_rounds(args.rounds, args.seed)
    expected = solve_in_python(rounds)
    actual = solve_in_javascript(rounds)

    failures = 0
    for game in ("numbers", "letters"):
        for given, want, got in zip(rounds[game], expected[game], actual[game], strict=True):
            if want != got:
                failures += 1
                print(f"Different {game} answer for {given}\n  Python: {want}\n  JavaScript: {got}")

    if failures:
        print(f"{failures} rounds differ.")
        return 1
    print(f"All {args.rounds} numbers rounds and {args.rounds} letters rounds match.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
