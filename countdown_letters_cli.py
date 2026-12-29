"""Countdown letters game CLI.

Lets the player type nine letters or draw them at random each round, then
shows the longest and second-longest words those letters can make.
"""

from __future__ import annotations

import textwrap
from typing import Any

from countdown_letters_engine import draw_letters
from countdown_letters_engine import parse_letters
from countdown_letters_engine import parse_vowel_count
from countdown_letters_engine import solve


def parse_letter_mode(raw: str) -> str:
    """Parse and validate letter mode selection."""
    cleaned = raw.strip().lower()
    if cleaned in {"m", "manual"}:
        return "manual"
    if cleaned in {"r", "random"}:
        return "random"

    raise ValueError("Choose M to type letters or R for random letters.")


def format_letters(letters: str) -> str:
    """Render letters as spaced capitals."""
    return " ".join(letters.upper())


def print_word_group(label: str, group: dict[str, Any]) -> None:
    """Print all words of one length under a heading."""
    words = group["words"]
    noun = "word" if len(words) == 1 else "words"
    print(
        f"\n{label}: {group['length']} letters, {group['points']} points "
        f"({len(words)} {noun})"
    )
    print(
        textwrap.fill(
            ", ".join(word.upper() for word in words),
            width=78,
            initial_indent="  ",
            subsequent_indent="  ",
        )
    )


def run_cli_loop() -> None:
    """Run the interactive letters game loop."""
    print("Countdown Letters Solver")
    print("Nine letters: 3 to 5 vowels, the rest consonants")
    print("Choose letter mode each round: manual or random")

    while True:
        while True:
            raw_mode = input("\nLetter mode (M=manual, R=random): ")
            try:
                letter_mode = parse_letter_mode(raw_mode)
                break
            except ValueError as error:
                print(f"Invalid letter mode: {error}")

        if letter_mode == "manual":
            while True:
                raw_letters = input("Enter 9 letters: ")
                try:
                    letters = parse_letters(raw_letters)
                    break
                except ValueError as error:
                    print(f"Invalid letters: {error}")
        else:
            while True:
                raw_vowels = input("How many vowels? (3/4/5): ")
                try:
                    vowel_count = parse_vowel_count(raw_vowels)
                    break
                except ValueError as error:
                    print(f"Invalid choice: {error}")
            letters = draw_letters(vowel_count)

        results = solve(letters)["results"]

        print("\nResult")
        print(f"Letters: {format_letters(letters)}")
        if not results:
            print("No words found.")
        for label, group in zip(("Longest", "Second longest"), results):
            print_word_group(label, group)

        again = input("\nSolve another round? (Y/N): ").strip().lower()
        if again not in {"y", "yes"}:
            print("Exiting Countdown Letters Solver.")
            break


if __name__ == "__main__":
    run_cli_loop()
