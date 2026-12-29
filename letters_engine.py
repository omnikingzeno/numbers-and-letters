"""Letters game solver engine.

Handles input validation, random letter draws, the word search, and scoring.
"""

from __future__ import annotations

import random
from collections import Counter
from collections import defaultdict
from functools import lru_cache
from itertools import combinations
from pathlib import Path
from typing import Any


LETTER_COUNT = 9
MIN_VOWELS = 3
MAX_VOWELS = 5
VOWELS = frozenset("aeiou")

# Tile counts for the show's two stacks. Producers adjust these now and then,
# so they drive random draws only and typed letters are not checked against them.
VOWEL_STACK_COUNTS = {"a": 15, "e": 21, "i": 13, "o": 13, "u": 5}
CONSONANT_STACK_COUNTS = {
    "b": 2,
    "c": 3,
    "d": 6,
    "f": 2,
    "g": 3,
    "h": 2,
    "j": 1,
    "k": 1,
    "l": 5,
    "m": 4,
    "n": 8,
    "p": 4,
    "q": 1,
    "r": 9,
    "s": 9,
    "t": 9,
    "v": 1,
    "w": 1,
    "x": 1,
    "y": 1,
    "z": 1,
}

# The word list lives with the web page, which needs its own access to it.
WORD_LIST_PATH = (
    Path(__file__).resolve().parent / "docs" / "wordlist" / "eowl_words.txt"
)


def parse_letters(raw: str) -> str:
    """Parse and validate nine letters, with or without spaces between them."""
    letters = "".join(raw.split()).lower()
    if not letters:
        raise ValueError("Letters are required.")
    if not (letters.isascii() and letters.isalpha()):
        raise ValueError("Use only the letters A to Z.")
    if len(letters) != LETTER_COUNT:
        raise ValueError(
            f"Enter exactly {LETTER_COUNT} letters (you entered {len(letters)})."
        )

    vowel_count = sum(letter in VOWELS for letter in letters)
    if not MIN_VOWELS <= vowel_count <= MAX_VOWELS:
        raise ValueError(
            f"Letters must include {MIN_VOWELS} to {MAX_VOWELS} vowels "
            f"(you entered {vowel_count})."
        )

    return letters


def parse_vowel_count(raw: str) -> int:
    """Parse and validate how many vowels to draw."""
    message = f"Choose from {MIN_VOWELS} to {MAX_VOWELS} vowels."
    try:
        vowel_count = int(raw.strip())
    except ValueError as exc:
        raise ValueError(message) from exc

    if not MIN_VOWELS <= vowel_count <= MAX_VOWELS:
        raise ValueError(message)

    return vowel_count


def draw_letters(vowel_count: int) -> str:
    """Draw nine letters at random from full vowel and consonant stacks."""
    if not MIN_VOWELS <= vowel_count <= MAX_VOWELS:
        raise ValueError(f"Choose from {MIN_VOWELS} to {MAX_VOWELS} vowels.")

    vowels = random.sample(
        list(VOWEL_STACK_COUNTS),
        vowel_count,
        counts=list(VOWEL_STACK_COUNTS.values()),
    )
    consonants = random.sample(
        list(CONSONANT_STACK_COUNTS),
        LETTER_COUNT - vowel_count,
        counts=list(CONSONANT_STACK_COUNTS.values()),
    )
    letters = vowels + consonants
    random.shuffle(letters)
    return "".join(letters)


@lru_cache(maxsize=None)
def _load_word_index() -> dict[str, tuple[str, ...]]:
    """Load the word list, grouping anagrams under their sorted letters."""
    index: defaultdict[str, list[str]] = defaultdict(list)
    with WORD_LIST_PATH.open(encoding="ascii") as word_file:
        for line in word_file:
            word = line.strip()
            if word:
                index["".join(sorted(word))].append(word)
    return {key: tuple(words) for key, words in index.items()}


def find_words_of_length(letters: str, length: int) -> tuple[str, ...]:
    """Return every word of the given length that the letters can make, A to Z."""
    index = _load_word_index()
    # Combinations of sorted letters are themselves sorted, so each one is a key.
    keys = {"".join(group) for group in combinations(sorted(letters), length)}
    return tuple(sorted(word for key in keys for word in index.get(key, ())))


def check_word(letters: str, word: str) -> str:
    """Check a player's word against the letters and the word list.

    Returns "valid", "letters" if it needs letters that are not available, or
    "unknown" if it is not in the word list.
    """
    cleaned = word.strip().lower()
    if Counter(cleaned) - Counter(letters):
        return "letters"
    if cleaned in _load_word_index().get("".join(sorted(cleaned)), ()):
        return "valid"
    return "unknown"


def score_points(length: int) -> int:
    """Score a word by length: one point per letter, or 18 for all nine."""
    return 18 if length == LETTER_COUNT else length


def solve(letters: str) -> dict[str, Any]:
    """Find the longest and second-longest words for validated letters.

    Each entry in "results" holds every word of one length, longest first.
    There are fewer than two entries if the letters make words of fewer lengths.
    """
    results: list[dict[str, Any]] = []
    for length in range(len(letters), 0, -1):
        words = find_words_of_length(letters, length)
        if words:
            results.append(
                {"length": length, "points": score_points(length), "words": words}
            )
        if len(results) == 2:
            break

    return {"letters": letters, "results": results}
