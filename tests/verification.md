# Verification Report — MIPS Assembly Simulator

All verification tests (`T1`–`T7`) are automated in [tests/test-runner.html](test-runner.html) via [tests/tests.js](tests.js). Below are the hand-calculated step-by-step traces compared against the simulator's actual execution.

---

## T1. Array Sum `{3, 7, 2, 9, 4}` -> `25`

### Program Source (`array_sum`)
```mips
.data
arr:    .word 3, 7, 2, 9, 4      # 0x10010000 .. 0x10010010
len:    .word 5                  # 0x10010014
result: .word 0                  # 0x10010018

.text
main:
    la   $s0, arr                # 2 instrs (lui + ori)
    la   $s1, len                # 2 instrs
    lw   $t1, 0($s1)             # $t1 = 5
    addi $t0, $zero, 0           # sum = 0
    addi $t2, $zero, 0           # i = 0
loop:
    slt  $t3, $t2, $t1           # $t3 = (i < 5)
    beq  $t3, $zero, done
    lw   $t4, 0($s0)
    add  $t0, $t0, $t4
    addi $s0, $s0, 4
    addi $t2, $t2, 1
    j    loop
done:
    la   $s2, result             # 2 instrs
    sw   $t0, 0($s2)
    move $a0, $t0
    li   $v0, 1
    syscall
    li   $v0, 10
    syscall
```

### Hand-Calculated Step-by-Step Trace
| Phase / Iteration | `$s0` | `$t2` (`i`) | `$t4` (`arr[i]`) | `$t0` (`sum`) | Instructions Executed |
|---|---|---:|---:|---:|---:|
| Setup (`la`, `la`, `lw`, `addi`, `addi`) | `0x10010000` | `0` | `0` | `0` | 7 |
| Iteration 1 (`i=0`) | `0x10010004` | `1` | `3` | `3` | +7 = 14 |
| Iteration 2 (`i=1`) | `0x10010008` | `2` | `7` | `10` | +7 = 21 |
| Iteration 3 (`i=2`) | `0x1001000C` | `3` | `2` | `12` | +7 = 28 |
| Iteration 4 (`i=3`) | `0x10010010` | `4` | `9` | `21` | +7 = 35 |
| Iteration 5 (`i=4`) | `0x10010014` | `5` | `4` | `25` | +7 = 42 |
| Loop exit check (`slt`, `beq` taken) | `0x10010014` | `5` | `4` | `25` | +2 = 44 |
| Store & syscalls (`done:`) | `0x10010014` | `5` | `4` | `25` | +8 = **52** |

- **Expected Final State:** `$t0 = 25`, `Mem[0x10010018] = 25`, Console = `"25"`, Instruction count = `52`.
- **Actual Simulator State:** `$t0 = 25`, `Mem[0x10010018] = 25`, Console = `"25"`, Instruction count = `52`.
- **Status:** **PASS**

---

## T2. Factorial of `5` -> `120` (plus `0!` and `1!` Edge Cases)

### Program Source (`factorial`)
Uses nested `add` loops (repeated addition, no `mul`). `n_val` is at `0x10010000` and `fact` is at `0x10010004`.

### Hand-Calculated Trace (`n = 5`)
| Outer Iteration (`$t1 = i`) | Inner Additions (`acc = res * i`) | `$t0` (`res`) after `inner_done` |
|---:|---|---:|
| Init | `res = 1, i = 1` | `1` |
| `i = 1` | `1` added `1` time (`acc = 1`) | `1` |
| `i = 2` | `1` added `2` times (`acc = 2`) | `2` |
| `i = 3` | `2` added `3` times (`acc = 6`) | `6` |
| `i = 4` | `6` added `4` times (`acc = 24`) | `24` |
| `i = 5` | `24` added `5` times (`acc = 120`) | `120` |
| `i = 6` | `slt $t2, $s0, $t1` (`5 < 6` = `1`), `bne` exits | `120` |

- **Edge Case `0!` (`n_val = 0`):** `res = 1, i = 1`, `slt` evaluates `0 < 1` = `1`, `bne` exits immediately -> `$t0 = 1`, `Mem[fact] = 1`.
- **Edge Case `1!` (`n_val = 1`):** `i = 1` produces `1`, `i = 2` exits -> `$t0 = 1`, `Mem[fact] = 1`.
- **Expected vs Actual:** `5! -> 120`, `0! -> 1`, `1! -> 1` in both `$t0` and `Mem[0x10010004]`.
- **Status:** **PASS**

---

## T3. Maximum of `{12, 45, 7, 89, 23, 56}` -> `89`

### Hand-Calculated Trace
- Initial: `$t0 = nums[0] = 12`, `$s0 = 0x10010004`, `$t2 (i) = 1`, `$t1 (count) = 6`.
- `i = 1`: `nums[1] = 45`. `12 < 45` (`$t4 = 1`) -> `$t0 = 45`.
- `i = 2`: `nums[2] = 7`. `45 < 7` (`$t4 = 0`) -> branch to `skip`, `$t0 = 45`.
- `i = 3`: `nums[3] = 89`. `45 < 89` (`$t4 = 1`) -> `$t0 = 89`.
- `i = 4`: `nums[4] = 23`. `89 < 23` (`$t4 = 0`) -> `$t0 = 89`.
- `i = 5`: `nums[5] = 56`. `89 < 56` (`$t4 = 0`) -> `$t0 = 89`.
- `i = 6`: `6 < 6` (`$t5 = 0`) -> exits to `done`, stores `89` at `Mem[0x1001001C]`.
- **Expected vs Actual:** `$t0 = 89`, `Mem[0x1001001C] = 89`.
- **Status:** **PASS**

---

## T4. Instruction Semantics, Negatives, Overflow Wraparound & `$zero` Immutability

| Instruction | Inputs | Expected Result | Actual Simulator Result |
|---|---|---|---|
| `add $t3, $t1, $t2` | `$t1 = -5`, `$t2 = 3` | `$t3 = -2` | `-2` |
| `sub $t4, $t1, $t2` | `$t1 = -5`, `$t2 = 3` | `$t4 = -8` | `-8` |
| `and $t5, $t1, $t2` | `0xFFFFFFFB & 0x00000003` | `$t5 = 3` | `3` |
| `or  $t6, $t1, $t2` | `0xFFFFFFFB | 0x00000003` | `$t6 = -5` | `-5` |
| `slt $t7, $t1, $t2` | `-5 < 3` (signed) | `$t7 = 1` | `1` |
| `addi $s2, $s1, 1` | `$s1 = 0x7FFFFFFF` | `$s2 = -2147483648` (`0x80000000`) | `-2147483648` |
| `addi $zero, $t2, 99` | write to `$zero` | `$zero = 0` | `0` |

- **Status:** **PASS**

---

## T5. 32-Bit Machine Code Encoding Verification

| Assembly Instruction | Address | Hand-Calculated Bit Fields | Expected Hex | Simulator Hex |
|---|---|---|---|---|
| `add $t0, $t1, $t2` | `0x00400000` | `op=0, rs=9, rt=10, rd=8, sh=0, fn=0x20` | `0x012A4020` | `0x012A4020` |
| `addi $t0, $zero, 5` | `0x00400004` | `op=0x08, rs=0, rt=8, imm=5` | `0x20080005` | `0x20080005` |
| `lw $t0, 0($s0)` | `0x00400008` | `op=0x23, rs=16, rt=8, imm=0` | `0x8E080000` | `0x8E080000` |
| `beq $t0, $t1, target` | `0x0040000C` | `target=0x00400018, PC+4=0x00400010 -> off=+2` | `0x11090002` | `0x11090002` |
| `bne $t0, $t1, start` | `0x00400010` | `start=0x00400000, PC+4=0x00400014 -> off=-5 (0xFFFB)` | `0x1509FFFB` | `0x1509FFFB` |
| `j start` | `0x00400014` | `op=0x02, target26 = 0x00400000 >> 2 = 0x00100000` | `0x08100000` | `0x08100000` |

- **Status:** **PASS**

---

## T6. Assembler Error Diagnostics (Line Numbers & Messages)

| Line | Broken Source | Expected Error | Status |
|---:|---|---|---|
| 3 | `addi $t0, $zero, 70000` | `Line 3: Immediate 70000 out of 16-bit range` | PASS |
| 4 | `addi $t12, $zero, 5` | `Line 4: Invalid register '$t12'` | PASS |
| 5 | `loop:` (duplicate) | `Line 5: Duplicate label 'loop'` | PASS |
| 7 | `addd $t0, $t1, $t2` | `Line 7: Unknown instruction 'addd'. Did you mean 'add'?` | PASS |
| 9 | `lw $t0, $s0` | `Line 9: 'lw' expects 'rt, offset(base)'` | PASS |
| 12 | `j loop2` | `Line 12: Undefined label 'loop2'` | PASS |

---

## T7. Execution Engine Controls (Breakpoints, Step Back, Unaligned Guard)

- Breakpoint at `sw $t0, 0($s0)` pauses before memory write (`Mem[val] == 10`).
- `Continue` executes `sw` (`Mem[val] == 42`) and catches unaligned `lw $t1, 2($s0)`.
- `Step Back` pops the delta stack and restores `Mem[val] == 10`.
- **Status:** **PASS**
