/* Automated Verification Test Suite for MIPS Assembly Simulator */
(function (global) {
  'use strict';

  var Asm = global.MipsAssembler;
  var CPU = global.MipsCPU;
  var SAMPLES = global.MipsSamples;

  function findSample(id) {
    for (var i = 0; i < SAMPLES.length; i++) {
      if (SAMPLES[i].id === id) return SAMPLES[i].code;
    }
    return '';
  }

  function runProgram(code, opts) {
    var prog = Asm.assemble(code);
    if (!prog.ok) {
      return { prog: prog, cpu: null, runRes: null };
    }
    var cpu = new CPU(prog);
    var runRes = cpu.run(opts || {});
    return { prog: prog, cpu: cpu, runRes: runRes };
  }

  function makeCheck(id, title, fn) {
    try {
      var detail = fn();
      return { id: id, title: title, passed: true, detail: detail };
    } catch (err) {
      return { id: id, title: title, passed: false, detail: err.message };
    }
  }

  function assertEq(actual, expected, msg) {
    if (actual !== expected) {
      throw new Error((msg || 'Assertion failed') + ': expected ' + expected + ', got ' + actual);
    }
  }

  function assertTrue(cond, msg) {
    if (!cond) {
      throw new Error(msg || 'Expected condition to be true');
    }
  }

  function runAllTests() {
    var results = [];

    // T1: Array sum -> 25
    results.push(makeCheck('T1', 'Array Sum {3, 7, 2, 9, 4} -> 25', function () {
      var out = runProgram(findSample('array_sum'));
      assertTrue(out.prog.ok, 'Assembly should succeed');
      assertTrue(out.runRes.halted && !out.runRes.error, 'Program should halt cleanly');
      assertEq(out.cpu.regs[8] | 0, 25, '$t0');
      var resAddr = out.prog.labels.result;
      assertEq(out.cpu.readWord(resAddr), 25, 'Mem[result]');
      assertEq(out.cpu.consoleLines[0], '25', 'Console output');
      assertEq(out.cpu.instructionCount, 52, 'Instruction count');
      return '$t0 = 25, Mem[0x10010018] = 25, Console = "25", Instructions = ' + out.cpu.instructionCount;
    }));

    // T2: Factorial 5 -> 120 + 0!/1! edge cases
    results.push(makeCheck('T2', 'Factorial of 5 -> 120 (plus 0! and 1! edge cases)', function () {
      var factSrc = findSample('factorial');
      var out5 = runProgram(factSrc);
      assertTrue(out5.prog.ok && out5.runRes.halted && !out5.runRes.error, '5! should run cleanly');
      assertEq(out5.cpu.regs[8] | 0, 120, '5! in $t0');
      assertEq(out5.cpu.readWord(out5.prog.labels.fact), 120, '5! in Mem[fact]');

      var src0 = factSrc.replace('n_val: .word 5', 'n_val: .word 0');
      var out0 = runProgram(src0);
      assertEq(out0.cpu.regs[8] | 0, 1, '0! in $t0');
      assertEq(out0.cpu.readWord(out0.prog.labels.fact), 1, '0! in Mem[fact]');

      var src1 = factSrc.replace('n_val: .word 5', 'n_val: .word 1');
      var out1 = runProgram(src1);
      assertEq(out1.cpu.regs[8] | 0, 1, '1! in $t0');
      assertEq(out1.cpu.readWord(out1.prog.labels.fact), 1, '1! in Mem[fact]');

      return '5! = 120 (instructions: ' + out5.cpu.instructionCount + '), 0! = 1, 1! = 1';
    }));

    // T3: Maximum -> 89
    results.push(makeCheck('T3', 'Array Maximum {12, 45, 7, 89, 23, 56} -> 89', function () {
      var out = runProgram(findSample('array_max'));
      assertTrue(out.prog.ok && out.runRes.halted && !out.runRes.error, 'Max should run cleanly');
      assertEq(out.cpu.regs[8] | 0, 89, '$t0');
      assertEq(out.cpu.readWord(out.prog.labels.max_val), 89, 'Mem[max_val]');
      return '$t0 = 89, Mem[0x1001001C] = 89, Instructions = ' + out.cpu.instructionCount;
    }));

    // T4: Arithmetic, negatives, 0x7FFFFFFF + 1 wraparound, $zero immutability
    results.push(makeCheck('T4', 'ALU ops, negatives, 0x7FFFFFFF+1 wraparound, $zero immutability', function () {
      var code = [
        '.text',
        'addi $t1, $zero, -5',
        'addi $t2, $zero, 3',
        'add  $t3, $t1, $t2',      // -2
        'sub  $t4, $t1, $t2',      // -8
        'and  $t5, $t1, $t2',      // (-5) & 3 = 3
        'or   $t6, $t1, $t2',      // (-5) | 3 = -5
        'slt  $t7, $t1, $t2',      // (-5 < 3) = 1
        'slt  $s0, $t2, $t1',      // (3 < -5) = 0
        'li   $s1, 0x7FFFFFFF',    // 2147483647 (2 words)
        'addi $s2, $s1, 1',        // wraps to -2147483648 (0x80000000)
        'addi $zero, $t2, 99',     // $zero stays 0
        'add  $zero, $t1, $t2'     // $zero stays 0
      ].join('\n');
      var out = runProgram(code);
      assertTrue(out.prog.ok && out.runRes.halted && !out.runRes.error, 'ALU test should pass');
      var r = out.cpu.regs;
      assertEq(r[9] | 0, -5, '$t1');
      assertEq(r[10] | 0, 3, '$t2');
      assertEq(r[11] | 0, -2, '$t3 = -5 + 3');
      assertEq(r[12] | 0, -8, '$t4 = -5 - 3');
      assertEq(r[13] | 0, 3, '$t5 = -5 & 3');
      assertEq(r[14] | 0, -5, '$t6 = -5 | 3');
      assertEq(r[15] | 0, 1, '$t7 = (-5 < 3)');
      assertEq(r[16] | 0, 0, '$s0 = (3 < -5)');
      assertEq(r[18] | 0, -2147483648, '$s2 = 0x7FFFFFFF + 1 wrap');
      assertEq(r[0] | 0, 0, '$zero immutable');
      return '$t3=-2, $t4=-8, $t7=1, $s2=0x80000000 (-2147483648), $zero=0';
    }));

    // T5: 32-bit machine code encoding checks
    results.push(makeCheck('T5', '32-bit Machine Encoding (add, addi, lw, beq, bne, j)', function () {
      var code = [
        '.text',
        'start:',
        '    add  $t0, $t1, $t2',    // 0x00400000 -> 0x012A4020
        '    addi $t0, $zero, 5',    // 0x00400004 -> 0x20080005
        '    lw   $t0, 0($s0)',      // 0x00400008 -> 0x8E080000
        '    beq  $t0, $t1, target', // 0x0040000C -> PC+4=0x00400010, target=0x00400018 -> off=2 -> 0x11090002
        '    bne  $t0, $t1, start',  // 0x00400010 -> PC+4=0x00400014, start=0x00400000 -> off=-5 (0xFFFB) -> 0x1509FFFB
        '    j    start',            // 0x00400014 -> target26 = 0x00100000 -> 0x08100000
        'target:',
        '    nop'                    // 0x00400018 -> 0x00000000
      ].join('\n');
      var prog = Asm.assemble(code);
      assertTrue(prog.ok, 'Encoding sample should assemble');
      var ins = prog.instructions;
      assertEq(ins[0].hex, '0x012A4020', 'add $t0,$t1,$t2');
      assertEq(ins[1].hex, '0x20080005', 'addi $t0,$zero,5');
      assertEq(ins[2].hex, '0x8E080000', 'lw $t0,0($s0)');
      assertEq(ins[3].hex, '0x11090002', 'beq forward offset +2');
      assertEq(ins[4].hex, '0x1509FFFB', 'bne backward offset -5');
      assertEq(ins[5].hex, '0x08100000', 'j start');
      return 'add=0x012A4020, addi=0x20080005, lw=0x8E080000, beq=0x11090002, bne=0x1509FFFB, j=0x08100000';
    }));

    // T6: Assembler error detection with line numbers
    results.push(makeCheck('T6', 'Assembler Error Diagnostics & Line Numbers', function () {
      var badCode = [
        '.text',
        'loop:',
        '    addi $t0, $zero, 70000', // Line 3: Immediate out of range
        '    addi $t12, $zero, 5',    // Line 4: Invalid register
        'loop:',                      // Line 5: Duplicate label
        '    nop',
        '    addd $t0, $t1, $t2',     // Line 7: Unknown instruction + suggestion
        '    nop',
        '    lw   $t0, $s0',          // Line 9: lw expects rt, offset(base)
        '    nop',
        '    nop',
        '    j    loop2'              // Line 12: Undefined label
      ].join('\n');
      var prog = Asm.assemble(badCode);
      assertTrue(!prog.ok, 'Broken code must fail assembly');
      var msgs = prog.errors.map(function (e) { return e.message; }).join(' | ');
      assertTrue(prog.errors.some(function (e) { return e.line === 3 && /70000/.test(e.message); }), 'Line 3 range error');
      assertTrue(prog.errors.some(function (e) { return e.line === 4 && /\$t12/.test(e.message); }), 'Line 4 invalid reg');
      assertTrue(prog.errors.some(function (e) { return e.line === 5 && /Duplicate label 'loop'/.test(e.message); }), 'Line 5 duplicate label');
      assertTrue(prog.errors.some(function (e) { return e.line === 7 && /Did you mean 'add'\?/.test(e.message); }), 'Line 7 suggestion');
      assertTrue(prog.errors.some(function (e) { return e.line === 9 && /expects 'rt, offset\(base\)'/.test(e.message); }), 'Line 9 lw syntax');
      assertTrue(prog.errors.some(function (e) { return e.line === 12 && /Undefined label 'loop2'/.test(e.message); }), 'Line 12 undefined label');
      return 'All 6 error types reported at exact lines (3, 4, 5, 7, 9, 12): ' + msgs;
    }));

    // T7: Step Back, Breakpoints, and Unaligned Memory Guard
    results.push(makeCheck('T7', 'Step Back (Undo), Breakpoints, and Unaligned lw Error', function () {
      var code = [
        '.data',
        'val: .word 10',
        '.text',
        'la   $s0, val',
        'addi $t0, $zero, 42',
        'sw   $t0, 0($s0)',
        'lw   $t1, 2($s0)' // unaligned at runtime!
      ].join('\n');
      var prog = Asm.assemble(code);
      assertTrue(prog.ok, 'Program should assemble');
      var cpu = new CPU(prog);

      // Breakpoint at line 6 (sw $t0, 0($s0))
      var bpSet = new Set([prog.lineToPc[6]]);
      var r1 = cpu.run({ breakpoints: bpSet });
      assertTrue(r1.hitBreakpoint, 'Should stop at breakpoint on line 6');
      assertEq(cpu.regs[8] | 0, 42, '$t0 before sw');
      assertEq(cpu.readWord(prog.labels.val), 10, 'Mem[val] before sw');

      // Continue past breakpoint, hit unaligned lw on line 7
      var r2 = cpu.run({ breakpoints: bpSet, skipFirstBreakpoint: true });
      assertTrue(!!r2.error && /Unaligned/.test(r2.error), 'Should catch unaligned lw');
      assertEq(cpu.readWord(prog.labels.val), 42, 'Mem[val] updated by sw');

      // Step back from sw (wait: error step didn't push to undoStack, so stepBack undoes sw!)
      var undone = cpu.stepBack();
      assertTrue(!!undone, 'Step back should undo sw');
      assertEq(cpu.readWord(prog.labels.val), 10, 'Mem[val] restored to 10 after stepBack');

      return 'Breakpoint halted before sw, Continue executed sw and caught unaligned lw, Step Back restored Mem[val]=10';
    }));

    return results;
  }

  global.MipsVerificationTests = { runAllTests: runAllTests };
})(window);
