# MIPS Assembly Simulator — Virtual Lab

A self-contained, zero-dependency Virtual Lab (VLab) experiment modeled on the official Virtual Labs (`vlab.co.in`) interface (IIT Kharagpur Computer Organisation and Architecture Lab style). Designed for first-time learners of computer architecture to write, assemble, step through, and inspect 32-bit MIPS assembly programs directly in the browser.

## Features

- **Virtual Labs 9-Page Shell:** Aim, Theory, Pretest, Procedure, Simulation, Posttest, References, Contributors, and Feedback sharing one header, sidebar, and footer via `js/layout.js` and `css/vlabs.css`.
- **Two-Pass MIPS32 Assembler (`js/assembler.js`):**
  - Core instructions: `add`, `sub`, `and`, `or`, `slt`, `addi`, `lw`, `sw`, `beq`, `bne`, `j`.
  - Documented bonus instructions: `nop`, `li`, `move`, `la`, `sll`, `andi`, `ori`, `slti`, `jr`, `lui`, `mul`, `syscall` (`$v0=1` print int, `$v0=4` print string, `$v0=10` exit, `$v0=11` print char).
  - Directives: `.data`, `.text`, `.word`, `.space`, `.asciiz`, `.ascii`, `.globl`.
  - Collects **all** syntax/semantic errors with line numbers, friendly suggestions (e.g. `addd -> add`), and click-to-jump editor navigation.
- **Fetch-Decode-Execute CPU Engine (`js/cpu.js`):**
  - Step, Step Back (undo via delta stack), Run (with speed slider & 100,000-instruction infinite-loop guard), Pause, Reset, and gutter Breakpoints (+ Continue).
  - Real-time yellow highlighting for modified registers/memory (`old -> new` tooltip), green PC row, HEX/DEC/BIN register toggle, and plain-English instruction explanation with decoded bit-fields.
- **Assessments & Offline Support:** 5-question Pretest & Posttest with `localStorage` score improvement tracking, client-side Feedback form, and full offline compatibility (`file://` and static HTTP).

## Folder Structure

```text
mips-vlab/
├── index.html          # Aim
├── theory.html         # Theory + inline SVG diagrams
├── pretest.html        # 5-question Pretest
├── procedure.html      # Simulator procedure & experiments
├── simulation.html     # Interactive MIPS simulator
├── posttest.html       # 5-question Posttest + Pre->Post improvement
├── references.html     # Textbooks, specs & VLab references
├── contributors.html   # Team & institute placeholders
├── feedback.html       # Client-side feedback form (localStorage)
├── css/
│   ├── vlabs.css       # Shared VLab shell & theme (#4076e0)
│   └── simulator.css   # Simulator layout & highlights
├── js/
│   ├── layout.js       # Injects shared header, sidebar, footer
│   ├── assembler.js    # Two-pass MIPS32 assembler
│   ├── cpu.js          # Fetch-decode-execute CPU + delta undo stack
│   ├── samples.js      # Pre-loaded sample programs
│   ├── ui.js           # Simulator DOM controller
│   ├── quiz.js         # Pretest/Posttest quiz engine
│   └── main.js         # Simulator entry point
├── assets/images/
│   └── vlabs-logo.svg  # Offline SVG logo
├── tests/
│   ├── test-runner.html
│   ├── tests.js
│   └── verification.md
├── docs/
│   ├── report.md
│   └── report.html     # Print-friendly 4-6 page technical report
├── README.md
├── vercel.json
├── make-zip.sh
└── make-zip.ps1
```

## Run Locally

1. **Direct Offline Mode:** Double-click `index.html` (or `simulation.html`) to open directly in Chrome or Firefox (`file://`). No server or build step is required.
2. **Local HTTP Server (recommended for testing):**
   ```bash
   python -m http.server 8000
   # or
   npx serve .
   ```
   Then open `http://localhost:8000/index.html`.

## Run Tests

Open `tests/test-runner.html` in a browser (via `file://` or `http://localhost:8000/tests/test-runner.html`). The page automatically executes test cases `T1`–`T7` and displays a pass/fail summary table. Hand-calculated traces are documented in `tests/verification.md`.

## Deploy to Vercel

`vercel.json` sets `"cleanUrls": false` so all `.html` navigation links resolve cleanly.

- **Option A — Vercel CLI:**
  ```bash
  vercel --prod
  ```
- **Option B — GitHub Import:** Push this directory to a GitHub repository, import the project in Vercel, keep **Root Directory** as `.` (or `mips-vlab` if nested), leave **Build Command** empty, and **Output Directory** as `.`.

## Supported Instructions Summary

| Tier | Format | Instructions |
|---|---|---|
| Core | R-type | `add`, `sub`, `and`, `or`, `slt` |
| Core | I-type | `addi`, `lw`, `sw`, `beq`, `bne` |
| Core | J-type | `j` |
| Bonus | R / I / Pseudo | `nop`, `sll`, `andi`, `ori`, `slti`, `lui`, `jr`, `mul`, `syscall`, `li`, `move`, `la` |

## Limitations

- Single-cycle behavioral execution model (no multi-cycle pipeline stalls or cache simulation).
- `add`/`addi` perform 32-bit two's-complement wraparound; arithmetic overflow traps are not modeled.
- Word-aligned `lw`/`sw` only (4-byte alignment enforced); byte/halfword loads (`lb`/`lh`) are omitted for beginner clarity.
- Feedback and quiz scores are stored locally in browser `localStorage` (no backend server).
