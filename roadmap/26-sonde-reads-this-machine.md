# 26 — Sonde reads the machine it runs on

## Goal

`examples/sonde/` showed a real machine on Linux only: on a Mac or on Windows it refused and proposed its made-up laptop.
It now reads and changes the machine it runs on, whichever of the three it is.

## Written on 28 December 2026

1. **A system is chosen, not assumed** (`src/systems.mjs`): its parts, its words, how it is asked. The page, the plans, the
   undo and "Keep it?" are the same for all three.
2. **A machine that is asked** (`src/telling.mjs`, `src/asked.mjs`). On Linux a value is a file; on macOS and Windows it is
   what a program says. Each value has a path all the same, so one way to plan, note, read back and undo serves all.
   Answers that take seconds are kept: the page gets the last one at once, and the next is asked beside.
3. **macOS** (`src/mac/`) and **Windows** (`src/windows/`): nine parts each, and the settings that have a program to set
   them and a way back.
4. **Proof against another source** (`test/machines/prove.mjs`), on the three systems, at each change of Sonde.

## Decisions

| Question | Decision | Why |
|---|---|---|
| A library that reads the three systems? | No: the programs each system comes with | Nothing to install, and what is asked is seen in one file |
| Windows through its classes or its programs? | Classes, as JSON; of the older programs only numbers | Their words change with the language of Windows |
| Which PowerShell? | The one of Windows, with the modules named and no profile | It is on every machine. Left to look for its modules, each question took a minute on a machine with many |
| Where is a change noted? | Where only an administrator writes | What an undo goes back to must not come from anyone else |
| Services and drivers on macOS and Windows? | Only read | Their way back was not proven yet |
| `nvram`, serial numbers, the name of the user? | Never shown nor saved: a mark takes the place of the serial number in a Windows device's number | They are not needed, and a saved state is made to be shared |

## Proof

`test/mac`, `test/windows` and `test/systems` read what real machines answered. `prove.mjs` compares with other programs, changes
a value, takes it back, and stops Sonde in the middle of a change of the network. It found, on the first real Windows, that
its version, its networks and the way out were missing: two of the questions were not valid, and nothing had said so.

## What is left

A laptop of each system: its battery, its Wi-Fi switch, its heat. Windows in another language. `node
examples/sonde/test/machines/prove.mjs` says there, without changing anything, whether Sonde and the system agree.
