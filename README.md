# Countdown Game Solvers

Small Python solvers for two rounds of the Countdown game show.

- **Numbers game:** given 4, 5 or 6 numbers, finds the arithmetic expression that
  gets closest to a target from 100 to 999.
- **Letters game:** given nine letters, finds the longest and second-longest words.

Contents
- `countdown_engine.py` — numbers solver
- `countdown_cli.py` — numbers CLI
- `countdown_numbers_game_rules.md` — numbers game rules
- `countdown_letters_engine.py` — letters solver
- `countdown_letters_cli.py` — letters CLI
- `countdown_letters_game_rules.md` — letters game rules
- `wordlist/` — word list for the letters game, with its copyright notice
- `datagenetics_countdown.html` — saved background article on the numbers game

Quick start

Requires Python 3.9 or later and no other packages.

```bash
python countdown_cli.py
python countdown_letters_cli.py
```

Word list

The show uses the Oxford Dictionary of English, which isn't free to share. This
project uses the English Open Word List instead, so some answers will differ from
the show's. In particular, it accepts American spellings such as FLAVOR.

The list is derived from the UK Advanced Cryptics Dictionary, Copyright (c)
J Ross Beresford 1993-2000. All Rights Reserved. See `wordlist/NOTICE.txt`.
