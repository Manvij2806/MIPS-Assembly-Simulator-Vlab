# Technical Report: MIPS Assembly Simulator Virtual Lab

**Student Name:** `[Student Name]`  
**Roll Number:** `[Roll Number]`  
**Institute:** `[Your Institute]`  
**Hosted URL:** `[https://your-project.vercel.app]`

---

## 1. Introduction and Objectives

First-time computer architecture students often struggle to connect high-level assembly source code with binary machine encoding, register state transitions, and byte-addressed memory layout. Professional desktop simulators such as SPIM and MARS provide rich instruction coverage but do not integrate structured pedagogy (pretest, theory, guided procedure, posttest) or step-by-step plain-English instruction decoding.

The **MIPS Assembly Simulator Virtual Lab** bridges this gap by combining an authentic Virtual Labs (`vlab.co.in`) learning environment with an interactive, zero-dependency browser-based MIPS32 assembler and CPU simulator.

**Key Objectives:**
1. Teach MIPS32 assembly syntax, register conventions, and the fetch-decode-execute cycle.
2. Provide an integrated two-pass assembler with line-numbered diagnostics and 32-bit hex encoding visibility.
3. Highlight register, Program Counter (`PC`), and data memory changes after every single instruction, including reversible **Step Back** execution.

---

## 2. Theory Summary

MIPS32 is a 32-bit RISC load-store architecture:
- **32 General-Purpose Registers (`$0`–`$31`):** `$zero` (`$0`) is hard-wired to `0`; `$t0`–`$t9` are temporaries; `$s0`–`$s7` are saved registers; `$sp` (`$29`) points to the stack top (`0x7FFFEFFC`); `$v0`/`$a0` handle syscall services.
- **Fixed 32-Bit Instruction Formats:**
  - **R-type:** `opcode (6) | rs (5) | rt (5) | rd (5) | shamt (5) | funct (6)`
  - **I-type:** `opcode (6) | rs (5) | rt (5) | immediate / word offset (16)`
  - **J-type:** `opcode (6) | word target (26)`
- **Control Flow:** Sequential execution sets `PC <- PC + 4`. Branches (`beq`, `bne`) compute `(PC + 4) + (signExt(imm16) << 2)`. Jumps (`j`) compute `{(PC + 4)[31:28], target26, 00}`.

---

## 3. System Design

### Architecture Pipeline
```text
+---------------+     +--------------------+     +-------------------+
|  Code Editor  | --> | Two-Pass Assembler | --> |   Memory Image    |
| (textarea +   |     | Pass 1: Labels     |     | .text 0x00400000  |
|  line gutter) |     | Pass 2: 32b Hex    |     | .data 0x10010000  |
+---------------+     +--------------------+     +-------------------+
                                                           |
                                                           v
+---------------+     +--------------------+     +-------------------+
|  Simulator UI | <-- |    Delta Stack     | <-- |   MipsCPU Engine  |
| Regs/Mem/PC/  |     |  (changedRegs,     |     | Fetch -> Decode   |
| Explanation   |     |   changedMem, PC)  |     | -> Execute        |
+---------------+     +--------------------+     +-------------------+
```

### Memory Map
| Segment | Base Address | Purpose |
|---|---|---|
| Reserved | `0x00000000` | Unmapped null/kernel protection guard |
| `.text` | `0x00400000` | Assembled 32-bit machine instructions |
| `.data` | `0x10010000` | Static `.word`, `.space`, and `.asciiz` data |
| Stack (`$sp`) | `0x7FFFEFFC` (grows downward) | Runtime stack segment |

---

## 4. Assembler Design (`js/assembler.js`)

The assembler operates in two deterministic passes:
1. **Pass 1 (Symbol Collection & Data Allocation):**
   - Strips `#` comments (preserving `#` inside quoted `.asciiz` strings), tracks section switches (`.data` / `.text`), and detects duplicate labels across both segments.
   - Allocates `.word` (4-byte aligned, little-endian), `.space`, and `.asciiz` bytes starting at `0x10010000`.
   - Computes `.text` addresses starting at `0x00400000`, accounting for 2-word pseudo-instruction expansions (`la` -> `lui` + `ori`, and 32-bit `li`).
2. **Pass 2 (Validation & 32-Bit Encoding):**
   - Validates register names (`$t0`–`$t9`, `$0`–`$31`), 16-bit signed (`-32768..32767`) and unsigned (`0..65535`) immediates, `offset(base)` syntax, and label targets.
   - Collects **all** errors with line numbers and Levenshtein-distance mnemonic suggestions (e.g., `addd -> add`) instead of stopping at the first error.
   - Encodes authentic 32-bit R/I/J machine words displayed in hexadecimal alongside source lines.

---

## 5. Execution Engine and Delta Model (`js/cpu.js`)

Each `cpu.step()` call performs Fetch (`instrMap.get(pc)`), Decode (bit-field extraction from the 32-bit word), and Execute, returning a structured delta:
```js
{
  pc_before, pc_after, instr,
  changedRegs: [{ idx, old, new }],
  changedMem:  [{ addr, old, new }],
  pcChanged, halted, error,
  explanation, fields
}
```
- **Step Back (Undo):** Every successful step pushes its delta onto `undoStack`. Clicking **Step Back** pops the delta and restores `PC`, modified registers, modified memory words, and console output in \(O(1)\) time.
- **Breakpoints & Infinite-Loop Guard:** `cpu.run()` halts *before* executing any instruction matching a line breakpoint and resumes past it on **Continue**. An upper bound of `100,000` instructions per run prevents browser freezes on accidental infinite loops.
- **Runtime Safety:** Unaligned `lw`/`sw` addresses (`addr % 4 !== 0`) and null/reserved addresses (`< 0x10010000`) raise clear runtime errors.

---

## 6. UI/UX and Virtual Labs Integration

The site mirrors the IIT Kharagpur COA Lab ("Ripple Carry Adder") layout:
- **Shared Shell (`js/layout.js`, `css/vlabs.css`):** Injects the Virtual Labs header, breadcrumbs, `#4076e0` active sidebar (9 ordered pages), mobile hamburger menu, and community/license footer. All scripts use classic globals so every page works offline over `file://` without a server.
- **Learning Features (`js/ui.js`):**
  - **Last Instruction Explanation:** Translates machine execution into plain English (e.g. `add $t0, $t1, $t2 -> $t0 = 5 + 7 = 12`) plus decoded fields (`opcode`, `rs`, `rt`, `rd`, `shamt`, `funct`).
  - **Visual Cues:** Yellow cells (`old -> new` tooltip) for changes, green row for current `PC`, red dots for breakpoints, and clickable red error links that scroll and highlight the offending line.
  - **Assessment Loop:** Pretest and Posttest (`js/quiz.js`) store scores in `localStorage` and compute `Pre X/5 -> Post Y/5` improvement.

---

## 7. Test Cases and Verification Results

All 7 automated tests (`T1`–`T7`) in `tests/test-runner.html` pass:

| Test ID | Scenario | Hand-Calculated Expected Result | Simulator Actual Result | Status |
|---|---|---|---|---|
| `T1` | Array Sum `{3,7,2,9,4}` | `$t0 = 25`, `Mem[0x10010018] = 25`, 52 instrs | `$t0 = 25`, `Mem[0x10010018] = 25`, 52 instrs | **PASS** |
| `T2` | Factorial (`5!`, `0!`, `1!`) | `5! = 120`, `0! = 1`, `1! = 1` | `5! = 120`, `0! = 1`, `1! = 1` | **PASS** |
| `T3` | Array Max `{12,45,7,89,23,56}` | `$t0 = 89`, `Mem[0x1001001C] = 89` | `$t0 = 89`, `Mem[0x1001001C] = 89` | **PASS** |
| `T4` | Negatives, `0x7FFFFFFF+1`, `$zero` | `-2`, `-8`, `slt=1`, `-2147483648`, `$zero=0` | Matches all assertions | **PASS** |
| `T5` | 32-bit Encoding (`add`,`addi`,`lw`,`beq`,`bne`,`j`) | `0x012A4020`, `0x20080005`, `0x8E080000`, `0x11090002`, `0x1509FFFB`, `0x08100000` | Exact match on all 6 encodings | **PASS** |
| `T6` | Syntax & Semantic Diagnostics | Line numbers 3, 4, 5, 7, 9, 12 with suggestions | All 6 errors reported at exact lines | **PASS** |
| `T7` | Breakpoints, Unaligned `lw`, Step Back | Halt before `sw`, catch unaligned `lw`, undo `sw` | Verified end-to-end | **PASS** |

---

## 8. Limitations and Future Work

- **Limitations:** Behavioral single-cycle execution (no 5-stage pipeline hazard/forwarding visualization), no integer overflow traps, word-only `lw`/`sw` data transfers, and `localStorage`-only persistence for quizzes and feedback.
- **Future Work:** Add a 5-stage pipeline timing diagram (`IF/ID/EX/MEM/WB`), `jal`/`jalr` call-stack frame inspector, byte/halfword memory ops (`lb`/`sb`), and optional backend telemetry for instructor analytics.

---

## 9. Conclusion

The **MIPS Assembly Simulator Virtual Lab** delivers a complete, offline-ready, standards-compliant Virtual Labs experiment. By pairing real 32-bit MIPS assembly/encoding with step-reversible visual state tracking and pre/post assessments, it provides an effective hands-on learning tool for introductory computer architecture courses.
