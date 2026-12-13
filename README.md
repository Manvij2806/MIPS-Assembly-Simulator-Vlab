# MIPS Assembly Simulator

**Virtual Labs experiment** | Computer Organization and Architecture Virtual Laboratory | Computer Science and Engineering

An interactive, browser-based simulator for writing, assembling and executing MIPS32 assembly programs, with step-by-step visibility into registers, the Program Counter and data memory.

**Live demo:** https://mips-assembly-simulator-vlab.vercel.app/index.html

---

## Table of Contents
1. [Introduction](#introduction)
2. [Experiment Sections](#experiment-sections)
3. [Aim and Objectives](#aim-and-objectives)
4. [Tech Stack](#tech-stack)
5. [Run Locally](#run-locally)
6. [Running the Tests](#running-the-tests)
7. [Deployment](#deployment)
8. [Troubleshooting](#troubleshooting)
9. [Project Structure](#project-structure)
10. [Developer Details](#developer-details)
11. [Contributors](#contributors)

---

## Introduction

| | |
|---|---|
| **Discipline** | Computer Science and Engineering |
| **Lab** | Computer Organization and Architecture Virtual Laboratory |
| **Experiment** | MIPS Assembly Simulator |

Students write MIPS32 assembly code, assemble it into machine code and run it one instruction at a time. After every step they can see how the 32 general-purpose registers, the Program Counter (PC) and data memory change. Pre-test and post-test quizzes check their understanding.

## Experiment Sections

| Section | Page | Description |
|---|---|---|
| Aim | `index.html` | Aim and objectives of the experiment |
| Theory | `theory.html` | MIPS32 architecture, instruction formats and concepts |
| Pre-test | `pretest.html` | Quiz to check prior knowledge |
| Procedure | `procedure.html` | Step-by-step instructions for using the simulator |
| Simulation | `simulation.html` | The interactive MIPS assembler and CPU simulator |
| Post-test | `posttest.html` | Quiz to check what was learned |
| References | `references.html` | Books and resources used |
| Contributors | `contributors.html` | People who built the experiment |
| Feedback | `feedback.html` | Feedback form for students |

## Aim and Objectives

**Aim:** To understand the working of the MIPS32 architecture by writing, assembling, and executing assembly language programs using an interactive simulator.

**Objectives:**
1. Understand the fundamentals of MIPS32 assembly language, the instruction formats (R-type, I-type and J-type), and the role of the processor registers.
2. Study the fetch-decode-execute cycle and how MIPS instructions are translated into machine code and executed.
3. Design, write, assemble and execute basic programs using arithmetic, logical, data transfer, branch and jump instructions.
4. Observe step-by-step changes in the 32 general-purpose registers, the PC and data memory during execution.
5. Understand memory organization, address calculation, loading and storing data, and assembler directives such as `.text`, `.data`, `.word` and `.space`.
6. Analyse conditional branching, looping and control flow by watching the PC change.
7. Identify assembler syntax errors, invalid instructions and runtime errors, and understand their effect on execution.

## Tech Stack

- **HTML** for the page structure
- **CSS** for styling (`vlabs.css` for the lab layout, `simulator.css` for the simulator)
- **JavaScript** (vanilla, no frameworks) for the assembler, CPU, UI and quizzes
- **Vercel** for hosting

There are no build steps and no dependencies to install.

## Run Locally

**Option 1: Open directly**

Download or clone the project and double-click `index.html` to open it in your browser.

**Option 2: Use a local server (recommended)**

Some browsers restrict features when pages are opened as files, so a local server is more reliable. Run one of these from the project folder:

```bash
# Python 3
python -m http.server 8000

# or Node.js
npx serve .
```

Then open `http://localhost:8000/` (or the URL shown by `serve`).

**Option 3: VS Code**

Install the *Live Server* extension, right-click `index.html` and choose **Open with Live Server**.


## Deployment

The project is deployed on **Vercel** as a static site.

1. Push the project to a GitHub repository.
2. Sign in to [vercel.com](https://vercel.com) and click **Add New → Project**.
3. Import the repository.
4. Leave the framework preset as **Other**, and leave the build command and output directory empty.
5. Click **Deploy**. Vercel gives you a public URL, and every push to the main branch redeploys automatically.

Live site: https://mips-assembly-simulator-vlab.vercel.app/

To create a zip for submission, run `make-zip.sh` (Linux/macOS) or `make-zip.ps1` (Windows PowerShell). This produces `mips-vlab.zip`.

## Troubleshooting

| Problem | Fix |
|---|---|
| Page is blank or styles are missing | Use a local server (Option 2) instead of opening the file directly |
| `python` is not recognized | Try `python3` or `py -m http.server 8000` |
| Port is already in use | Use another port, for example `python -m http.server 8080` |
| Changes do not appear | Hard refresh with `Ctrl + Shift + R` |
| Assembler reports an error | Check the instruction name, register names (`$t0`, `$s1`, ...) and that all labels are defined |

## Project Structure

```
.
├── assets/
│   ├── fonts/
│   └── images/
├── css/
│   ├── simulator.css      Simulator styling
│   └── vlabs.css          Lab page styling
├── docs/
│   ├── report.html
│   └── report.md          Project report
├── js/
│   ├── assembler.js       Parses and assembles MIPS code
│   ├── cpu.js             Executes instructions, manages registers and memory
│   ├── layout.js          Page layout behaviour
│   ├── main.js            App entry point
│   ├── quiz.js            Pre-test and post-test logic
│   ├── samples.js         Sample assembly programs
│   └── ui.js              Simulator interface updates
├── tests/
│   ├── test-runner.html   Open in a browser to run tests
│   ├── tests.js           Test cases
│   └── verification.md    Verification notes
├── index.html             Aim
├── theory.html            Theory
├── pretest.html           Pre-test
├── procedure.html         Procedure
├── simulation.html        Simulation
├── posttest.html          Post-test
├── references.html        References
├── contributors.html      Contributors
├── feedback.html          Feedback
├── make-zip.ps1           Packaging script (Windows)
├── make-zip.sh            Packaging script (Linux/macOS)
└── README.md
```

## Developer Details

| | |
|---|---|
| **Institute** | Dayalbagh Educational Institute, Agra |
| **Developers** | Manvi Jain, Swarnima Gupta |
| **Subject Matter Expert** | Dr. V Prem Prakash |

## Contributors

### Subject Matter Experts

| S.No. | Name | Email | Institute |
|---|---|---|---|
| 1 | Dr. V Prem Prakash | vpremprakash@dei.ac.in | Dayalbagh Educational Institute |

### Developers

| S.No. | Name | Institute | Role |
|---|---|---|---|
| 1 | Manvi Jain | Dayalbagh Educational Institute | Developer |
| 2 | Swarnima Gupta | Dayalbagh Educational Institute | Developer |
