/* MIPS32 Fetch-Decode-Execute CPU Engine with Delta Stack (Step Back) */
(function (global) {
  'use strict';

  var REG_NAMES = global.MipsAssembler.REG_NAMES;
  var toHex32 = global.MipsAssembler.toHex32;
  var toHex16 = global.MipsAssembler.toHex16;
  var TEXT_BASE = global.MipsAssembler.TEXT_BASE;
  var DATA_BASE = global.MipsAssembler.DATA_BASE;
  var STACK_INIT = global.MipsAssembler.STACK_INIT;
  var MAX_RUN_STEPS = 100000;

  function signExtend16(imm16) {
    var v = imm16 & 0xFFFF;
    return (v & 0x8000) ? (v | 0xFFFF0000) : v;
  }

  function regLabel(idx) {
    return REG_NAMES[idx] + '($' + idx + ')';
  }

  function MipsCPU(program) {
    this.program = program || null;
    this.regs = new Int32Array(32);
    this.pc = TEXT_BASE;
    this.memory = new Map(); // byte-addressable sparse Map<uint32, uint8>
    this.instrMap = new Map();
    this.undoStack = [];
    this.consoleLines = [];
    this.instructionCount = 0;
    this.cycles = 0;
    this.halted = false;
    this.haltReason = '';
    this.error = null;
    this.lastDelta = null;

    if (program) {
      this.load(program);
    } else {
      this.reset();
    }
  }

  MipsCPU.prototype.load = function (program) {
    this.program = program;
    this.reset();
  };

  MipsCPU.prototype.reset = function () {
    this.regs.fill(0);
    this.regs[29] = STACK_INIT | 0; // $sp
    this.pc = TEXT_BASE;
    this.memory = new Map();
    this.instrMap = new Map();
    this.undoStack = [];
    this.consoleLines = [];
    this.instructionCount = 0;
    this.cycles = 0;
    this.halted = false;
    this.haltReason = '';
    this.error = null;
    this.lastDelta = null;

    if (this.program) {
      if (this.program.dataBytes) {
        this.program.dataBytes.forEach(function (val, addr) {
          this.memory.set(addr >>> 0, val & 0xFF);
        }, this);
      }
      if (this.program.instructions) {
        for (var i = 0; i < this.program.instructions.length; i++) {
          var instr = this.program.instructions[i];
          this.instrMap.set(instr.pc >>> 0, instr);
        }
        if (this.program.instructions.length === 0) {
          this.halted = true;
          this.haltReason = 'No instructions in .text';
        }
      }
    }
  };

  MipsCPU.prototype.readByte = function (addr) {
    var v = this.memory.get(addr >>> 0);
    return v === undefined ? 0 : (v & 0xFF);
  };

  MipsCPU.prototype.readWord = function (addr) {
    var u = addr >>> 0;
    if ((u & 3) !== 0) {
      throw new Error('Unaligned word read at address ' + toHex32(u) + ' (must be a multiple of 4)');
    }
    if (u < DATA_BASE) {
      throw new Error('Memory address ' + toHex32(u) + ' is out of data/stack segment bounds');
    }
    var b0 = this.readByte(u);
    var b1 = this.readByte(u + 1);
    var b2 = this.readByte(u + 2);
    var b3 = this.readByte(u + 3);
    return (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) | 0;
  };

  MipsCPU.prototype.writeWordRaw = function (addr, val) {
    var u = addr >>> 0;
    var v = val >>> 0;
    this.memory.set(u, v & 0xFF);
    this.memory.set((u + 1) >>> 0, (v >>> 8) & 0xFF);
    this.memory.set((u + 2) >>> 0, (v >>> 16) & 0xFF);
    this.memory.set((u + 3) >>> 0, (v >>> 24) & 0xFF);
  };

  MipsCPU.prototype.readWordUnchecked = function (addr) {
    var u = addr >>> 0;
    var b0 = this.readByte(u);
    var b1 = this.readByte((u + 1) >>> 0);
    var b2 = this.readByte((u + 2) >>> 0);
    var b3 = this.readByte((u + 3) >>> 0);
    return (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) | 0;
  };

  MipsCPU.prototype.readCString = function (addr) {
    var u = addr >>> 0;
    var chars = [];
    for (var i = 0; i < 4096; i++) {
      var b = this.readByte((u + i) >>> 0);
      if (b === 0) break;
      chars.push(String.fromCharCode(b));
    }
    return chars.join('');
  };

  MipsCPU.prototype.getCurrentInstruction = function () {
    return this.instrMap.get(this.pc >>> 0) || null;
  };

  MipsCPU.prototype.step = function () {
    if (this.halted) {
      return {
        pc_before: this.pc >>> 0,
        pc_after: this.pc >>> 0,
        instr: null,
        changedRegs: [],
        changedMem: [],
        pcChanged: false,
        halted: true,
        error: this.error,
        explanation: this.haltReason || 'Program finished.'
      };
    }

    var pcBefore = this.pc >>> 0;
    var instr = this.instrMap.get(pcBefore);
    if (!instr) {
      this.halted = true;
      this.haltReason = 'Program finished';
      return {
        pc_before: pcBefore,
        pc_after: pcBefore,
        instr: null,
        changedRegs: [],
        changedMem: [],
        pcChanged: false,
        halted: true,
        error: null,
        explanation: 'PC reached end of program (' + toHex32(pcBefore) + '). Program finished.'
      };
    }

    var word = instr.word >>> 0;
    var opcode = (word >>> 26) & 0x3F;
    var rs = (word >>> 21) & 0x1F;
    var rt = (word >>> 16) & 0x1F;
    var rd = (word >>> 11) & 0x1F;
    var shamt = (word >>> 6) & 0x1F;
    var funct = word & 0x3F;
    var imm16 = word & 0xFFFF;
    var simm = signExtend16(imm16);
    var target26 = word & 0x03FFFFFF;

    var pcPlus4 = (pcBefore + 4) >>> 0;
    var pcAfter = pcPlus4;
    var changedRegs = [];
    var changedMem = [];
    var consoleAdded = 0;
    var haltedAfter = false;
    var haltReasonAfter = '';
    var explanation = '';
    var fieldSummary = '';

    var self = this;
    function setReg(idx, newVal) {
      if (idx === 0) return; // $zero is hard-wired to 0
      var oldVal = self.regs[idx] | 0;
      var nv = newVal | 0;
      self.regs[idx] = nv;
      if (oldVal !== nv) {
        changedRegs.push({ idx: idx, old: oldVal, new: nv });
      }
    }

    try {
      if (opcode === 0x00) {
        fieldSummary = 'Format: R | opcode=0x00 | rs=' + regLabel(rs) +
          ' | rt=' + regLabel(rt) + ' | rd=' + regLabel(rd) +
          ' | shamt=' + shamt + ' | funct=' + toHex16(funct);

        if (word === 0x00000000) {
          explanation = 'nop -> No operation (PC advances by 4)';
        } else if (funct === 0x20) {
          var vRs = this.regs[rs] | 0;
          var vRt = this.regs[rt] | 0;
          var sum = (vRs + vRt) | 0;
          setReg(rd, sum);
          explanation = 'add ' + REG_NAMES[rd] + ', ' + REG_NAMES[rs] + ', ' + REG_NAMES[rt] +
            ' -> ' + REG_NAMES[rd] + ' = ' + vRs + ' + ' + vRt + ' = ' + sum +
            (rd === 0 ? ' (ignored: $zero is hard-wired to 0)' : '');
        } else if (funct === 0x22) {
          var sRs = this.regs[rs] | 0;
          var sRt = this.regs[rt] | 0;
          var diff = (sRs - sRt) | 0;
          setReg(rd, diff);
          explanation = 'sub ' + REG_NAMES[rd] + ', ' + REG_NAMES[rs] + ', ' + REG_NAMES[rt] +
            ' -> ' + REG_NAMES[rd] + ' = ' + sRs + ' - ' + sRt + ' = ' + diff;
        } else if (funct === 0x24) {
          var aRs = this.regs[rs] | 0;
          var aRt = this.regs[rt] | 0;
          var andRes = (aRs & aRt) | 0;
          setReg(rd, andRes);
          explanation = 'and ' + REG_NAMES[rd] + ', ' + REG_NAMES[rs] + ', ' + REG_NAMES[rt] +
            ' -> ' + REG_NAMES[rd] + ' = ' + toHex32(aRs) + ' & ' + toHex32(aRt) + ' = ' + toHex32(andRes);
        } else if (funct === 0x25) {
          var oRs = this.regs[rs] | 0;
          var oRt = this.regs[rt] | 0;
          var orRes = (oRs | oRt) | 0;
          setReg(rd, orRes);
          explanation = 'or ' + REG_NAMES[rd] + ', ' + REG_NAMES[rs] + ', ' + REG_NAMES[rt] +
            ' -> ' + REG_NAMES[rd] + ' = ' + toHex32(oRs) + ' | ' + toHex32(oRt) + ' = ' + toHex32(orRes);
        } else if (funct === 0x2A) {
          var slRs = this.regs[rs] | 0;
          var slRt = this.regs[rt] | 0;
          var slRes = slRs < slRt ? 1 : 0;
          setReg(rd, slRes);
          explanation = 'slt ' + REG_NAMES[rd] + ', ' + REG_NAMES[rs] + ', ' + REG_NAMES[rt] +
            ' -> ' + REG_NAMES[rd] + ' = (' + slRs + ' < ' + slRt + ') ? 1 : 0 = ' + slRes;
        } else if (funct === 0x00) {
          var shRt = this.regs[rt] >>> 0;
          var shRes = (shRt << shamt) | 0;
          setReg(rd, shRes);
          explanation = 'sll ' + REG_NAMES[rd] + ', ' + REG_NAMES[rt] + ', ' + shamt +
            ' -> ' + REG_NAMES[rd] + ' = ' + (this.regs[rt] | 0) + ' << ' + shamt + ' = ' + shRes;
        } else if (funct === 0x08) {
          pcAfter = this.regs[rs] >>> 0;
          explanation = 'jr ' + REG_NAMES[rs] + ' -> Jump to address ' + toHex32(pcAfter);
        } else if (funct === 0x0C) {
          var svc = this.regs[2] | 0; // $v0
          if (svc === 10) {
            haltedAfter = true;
            haltReasonAfter = 'Program exited via syscall ($v0 = 10)';
            explanation = 'syscall ($v0 = 10) -> Exit program';
          } else if (svc === 1) {
            var outInt = String(this.regs[4] | 0);
            this.consoleLines.push(outInt);
            consoleAdded = 1;
            explanation = 'syscall ($v0 = 1) -> Print integer $a0 = ' + outInt;
          } else if (svc === 4) {
            var strAddr = this.regs[4] >>> 0;
            if (strAddr < DATA_BASE) {
              throw new Error('Syscall print string: address ' + toHex32(strAddr) + ' out of bounds');
            }
            var strOut = this.readCString(strAddr);
            this.consoleLines.push(strOut);
            consoleAdded = 1;
            explanation = 'syscall ($v0 = 4) -> Print string at ' + toHex32(strAddr) + ' ("' + strOut + '")';
          } else if (svc === 11) {
            var ch = String.fromCharCode(this.regs[4] & 0xFF);
            this.consoleLines.push(ch);
            consoleAdded = 1;
            explanation = "syscall ($v0 = 11) -> Print character '" + ch + "'";
          } else {
            throw new Error('Unsupported syscall service code $v0 = ' + svc);
          }
        } else {
          throw new Error('Unsupported R-type funct ' + toHex16(funct));
        }
      } else if (opcode === 0x1C && funct === 0x02) {
        fieldSummary = 'Format: R (SPECIAL2) | opcode=0x1C | rs=' + regLabel(rs) +
          ' | rt=' + regLabel(rt) + ' | rd=' + regLabel(rd) + ' | funct=0x02';
        var mRs = this.regs[rs] | 0;
        var mRt = this.regs[rt] | 0;
        var prod = Math.imul(mRs, mRt) | 0;
        setReg(rd, prod);
        explanation = 'mul ' + REG_NAMES[rd] + ', ' + REG_NAMES[rs] + ', ' + REG_NAMES[rt] +
          ' -> ' + REG_NAMES[rd] + ' = ' + mRs + ' * ' + mRt + ' = ' + prod;
      } else if (opcode === 0x02) {
        fieldSummary = 'Format: J | opcode=0x02 | target=' + toHex32(target26);
        pcAfter = ((pcPlus4 & 0xF0000000) | (target26 << 2)) >>> 0;
        explanation = 'j ' + (instr.targetLabel || toHex32(pcAfter)) +
          ' -> PC = ' + toHex32(pcAfter);
      } else {
        // I-type
        fieldSummary = 'Format: I | opcode=' + toHex16(opcode) + ' | rs=' + regLabel(rs) +
          ' | rt=' + regLabel(rt) + ' | imm=' + simm + ' (' + toHex16(imm16) + ')';

        if (opcode === 0x08) { // addi
          var adRs = this.regs[rs] | 0;
          var adRes = (adRs + simm) | 0;
          setReg(rt, adRes);
          explanation = 'addi ' + REG_NAMES[rt] + ', ' + REG_NAMES[rs] + ', ' + simm +
            ' -> ' + REG_NAMES[rt] + ' = ' + adRs + ' + ' + simm + ' = ' + adRes;
        } else if (opcode === 0x0A) { // slti
          var siRs = this.regs[rs] | 0;
          var siRes = siRs < simm ? 1 : 0;
          setReg(rt, siRes);
          explanation = 'slti ' + REG_NAMES[rt] + ', ' + REG_NAMES[rs] + ', ' + simm +
            ' -> ' + REG_NAMES[rt] + ' = (' + siRs + ' < ' + simm + ') ? 1 : 0 = ' + siRes;
        } else if (opcode === 0x0C) { // andi
          var anRs = this.regs[rs] | 0;
          var anRes = (anRs & imm16) | 0;
          setReg(rt, anRes);
          explanation = 'andi ' + REG_NAMES[rt] + ', ' + REG_NAMES[rs] + ', ' + toHex16(imm16) +
            ' -> ' + REG_NAMES[rt] + ' = ' + toHex32(anRs) + ' & ' + toHex16(imm16) + ' = ' + toHex32(anRes);
        } else if (opcode === 0x0D) { // ori
          var orRs = this.regs[rs] | 0;
          var orRes2 = (orRs | imm16) | 0;
          setReg(rt, orRes2);
          explanation = 'ori ' + REG_NAMES[rt] + ', ' + REG_NAMES[rs] + ', ' + toHex16(imm16) +
            ' -> ' + REG_NAMES[rt] + ' = ' + toHex32(orRs) + ' | ' + toHex16(imm16) + ' = ' + toHex32(orRes2);
        } else if (opcode === 0x0F) { // lui
          var luiRes = (imm16 << 16) | 0;
          setReg(rt, luiRes);
          explanation = 'lui ' + REG_NAMES[rt] + ', ' + toHex16(imm16) +
            ' -> ' + REG_NAMES[rt] + ' = ' + toHex32(luiRes);
        } else if (opcode === 0x23) { // lw
          var lwBase = this.regs[rs] >>> 0;
          var lwAddr = (this.regs[rs] + simm) >>> 0;
          var loaded = this.readWord(lwAddr);
          setReg(rt, loaded);
          explanation = 'lw ' + REG_NAMES[rt] + ', ' + simm + '(' + REG_NAMES[rs] + ')' +
            ' -> ' + REG_NAMES[rt] + ' = Mem[' + toHex32(lwBase) + ' + ' + simm + ' = ' + toHex32(lwAddr) + '] = ' + loaded;
        } else if (opcode === 0x2B) { // sw
          var swBase = this.regs[rs] >>> 0;
          var swAddr = (this.regs[rs] + simm) >>> 0;
          if ((swAddr & 3) !== 0) {
            throw new Error('Unaligned word write at address ' + toHex32(swAddr) + ' (must be a multiple of 4)');
          }
          if (swAddr < DATA_BASE) {
            throw new Error('Memory address ' + toHex32(swAddr) + ' is out of data/stack segment bounds');
          }
          var oldWord = this.readWordUnchecked(swAddr);
          var newWord = this.regs[rt] | 0;
          this.writeWordRaw(swAddr, newWord);
          if (oldWord !== newWord) {
            changedMem.push({ addr: swAddr, old: oldWord, new: newWord });
          }
          explanation = 'sw ' + REG_NAMES[rt] + ', ' + simm + '(' + REG_NAMES[rs] + ')' +
            ' -> Mem[' + toHex32(swBase) + ' + ' + simm + ' = ' + toHex32(swAddr) + '] = ' + newWord;
        } else if (opcode === 0x04) { // beq
          var eqA = this.regs[rs] | 0;
          var eqB = this.regs[rt] | 0;
          var eqTaken = (eqA === eqB);
          if (eqTaken) {
            pcAfter = (pcPlus4 + (simm << 2)) >>> 0;
          }
          explanation = 'beq ' + REG_NAMES[rs] + ', ' + REG_NAMES[rt] + ', ' + (instr.targetLabel || simm) +
            ' -> ' + eqA + ' == ' + eqB + (eqTaken ? ' (taken -> PC = ' + toHex32(pcAfter) + ')' : ' (not taken -> PC = ' + toHex32(pcAfter) + ')');
        } else if (opcode === 0x05) { // bne
          var neA = this.regs[rs] | 0;
          var neB = this.regs[rt] | 0;
          var neTaken = (neA !== neB);
          if (neTaken) {
            pcAfter = (pcPlus4 + (simm << 2)) >>> 0;
          }
          explanation = 'bne ' + REG_NAMES[rs] + ', ' + REG_NAMES[rt] + ', ' + (instr.targetLabel || simm) +
            ' -> ' + neA + ' != ' + neB + (neTaken ? ' (taken -> PC = ' + toHex32(pcAfter) + ')' : ' (not taken -> PC = ' + toHex32(pcAfter) + ')');
        } else {
          throw new Error('Unsupported opcode ' + toHex16(opcode));
        }
      }
    } catch (err) {
      this.halted = true;
      this.error = err.message;
      this.haltReason = 'Runtime error: ' + err.message;
      var errDelta = {
        pc_before: pcBefore,
        pc_after: pcBefore,
        instr: instr,
        changedRegs: [],
        changedMem: [],
        pcChanged: false,
        halted: true,
        error: err.message,
        explanation: 'Runtime Error: ' + err.message,
        fields: fieldSummary
      };
      this.lastDelta = errDelta;
      return errDelta;
    }

    this.pc = pcAfter;
    this.instructionCount += 1;
    this.cycles += 1;

    // Check if PC fell off end of .text
    if (!haltedAfter && !this.instrMap.has(this.pc >>> 0)) {
      haltedAfter = true;
      haltReasonAfter = 'Program finished';
    }

    this.halted = haltedAfter;
    this.haltReason = haltReasonAfter;

    var delta = {
      pc_before: pcBefore,
      pc_after: pcAfter,
      instr: instr,
      changedRegs: changedRegs,
      changedMem: changedMem,
      pcChanged: pcBefore !== pcAfter,
      halted: haltedAfter,
      error: null,
      consoleAdded: consoleAdded,
      explanation: explanation,
      fields: fieldSummary
    };

    this.undoStack.push(delta);
    this.lastDelta = delta;
    return delta;
  };

  MipsCPU.prototype.stepBack = function () {
    if (this.undoStack.length === 0) return null;
    var delta = this.undoStack.pop();

    // Restore registers
    for (var i = 0; i < delta.changedRegs.length; i++) {
      var cr = delta.changedRegs[i];
      this.regs[cr.idx] = cr.old | 0;
    }
    this.regs[0] = 0;

    // Restore memory
    for (var j = 0; j < delta.changedMem.length; j++) {
      var cm = delta.changedMem[j];
      this.writeWordRaw(cm.addr, cm.old);
    }

    // Restore console
    if (delta.consoleAdded && delta.consoleAdded > 0) {
      this.consoleLines.length = Math.max(0, this.consoleLines.length - delta.consoleAdded);
    }

    this.pc = delta.pc_before >>> 0;
    this.instructionCount = Math.max(0, this.instructionCount - 1);
    this.cycles = Math.max(0, this.cycles - 1);
    this.halted = false;
    this.haltReason = '';
    this.error = null;
    this.lastDelta = this.undoStack.length > 0 ? this.undoStack[this.undoStack.length - 1] : null;
    return delta;
  };

  MipsCPU.prototype.run = function (options) {
    var opts = options || {};
    var maxSteps = opts.maxSteps || MAX_RUN_STEPS;
    var breakpoints = opts.breakpoints || null;
    var skipFirstBreakpoint = !!opts.skipFirstBreakpoint;
    var steps = 0;
    var hitBreakpoint = false;
    var capReached = false;

    while (!this.halted && steps < maxSteps) {
      if (breakpoints && breakpoints.has(this.pc >>> 0)) {
        if (skipFirstBreakpoint && steps === 0) {
          // Continue past current breakpoint
        } else {
          hitBreakpoint = true;
          break;
        }
      }
      var delta = this.step();
      steps += 1;
      if (delta.error) break;
    }

    if (!this.halted && !hitBreakpoint && steps >= maxSteps) {
      capReached = true;
    }

    return {
      steps: steps,
      halted: this.halted,
      hitBreakpoint: hitBreakpoint,
      capReached: capReached,
      error: this.error,
      lastDelta: this.lastDelta
    };
  };

  global.MipsCPU = MipsCPU;
  global.MipsMAX_RUN_STEPS = MAX_RUN_STEPS;
})(window);
