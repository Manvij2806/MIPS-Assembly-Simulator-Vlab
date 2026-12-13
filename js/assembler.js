/* Two-Pass MIPS32 Assembler (Core + Documented Bonus Subset) */
(function (global) {
  'use strict';

  var TEXT_BASE = 0x00400000;
  var DATA_BASE = 0x10010000;
  var STACK_INIT = 0x7FFFEFFC;

  var REG_NAMES = [
    '$zero', '$at', '$v0', '$v1',
    '$a0', '$a1', '$a2', '$a3',
    '$t0', '$t1', '$t2', '$t3', '$t4', '$t5', '$t6', '$t7',
    '$s0', '$s1', '$s2', '$s3', '$s4', '$s5', '$s6', '$s7',
    '$t8', '$t9', '$k0', '$k1', '$gp', '$sp', '$fp', '$ra'
  ];

  var REG_MAP = {};
  (function initRegMap() {
    for (var i = 0; i < REG_NAMES.length; i++) {
      REG_MAP[REG_NAMES[i]] = i;
      REG_MAP['$' + i] = i;
    }
    REG_MAP['$s8'] = 30;
  })();

  var ALL_MNEMONICS = [
    'add', 'sub', 'and', 'or', 'slt',
    'addi', 'lw', 'sw', 'beq', 'bne', 'j',
    'nop', 'li', 'move', 'la', 'sll', 'andi', 'ori', 'slti', 'jr', 'syscall', 'lui', 'mul'
  ];

  var BONUS_SET = {
    nop: true, li: true, move: true, la: true,
    sll: true, andi: true, ori: true, slti: true,
    jr: true, syscall: true, lui: true, mul: true
  };

  function toHex32(n) {
    return '0x' + ((n >>> 0).toString(16).toUpperCase().padStart(8, '0'));
  }

  function toHex16(n) {
    return '0x' + ((n & 0xFFFF).toString(16).toUpperCase().padStart(4, '0'));
  }

  function levenshtein(a, b) {
    var m = a.length;
    var n = b.length;
    var dp = [];
    for (var i = 0; i <= m; i++) {
      dp[i] = [i];
    }
    for (var j = 0; j <= n; j++) {
      dp[0][j] = j;
    }
    for (var i2 = 1; i2 <= m; i2++) {
      for (var j2 = 1; j2 <= n; j2++) {
        var cost = a[i2 - 1] === b[j2 - 1] ? 0 : 1;
        dp[i2][j2] = Math.min(
          dp[i2 - 1][j2] + 1,
          dp[i2][j2 - 1] + 1,
          dp[i2 - 1][j2 - 1] + cost
        );
      }
    }
    return dp[m][n];
  }

  function suggestMnemonic(bad) {
    var lower = bad.toLowerCase();
    var best = null;
    var bestDist = 3;
    for (var i = 0; i < ALL_MNEMONICS.length; i++) {
      var cand = ALL_MNEMONICS[i];
      var d = levenshtein(lower, cand);
      if (d < bestDist) {
        bestDist = d;
        best = cand;
      }
    }
    return best;
  }

  function parseRegister(tok) {
    if (!tok) return -1;
    var clean = tok.trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(REG_MAP, clean)) {
      return REG_MAP[clean];
    }
    return -1;
  }

  function parseInteger(tok) {
    if (tok === null || tok === undefined) return null;
    var s = tok.trim();
    if (!s) return null;
    if (/^'.'$/.test(s)) {
      return s.charCodeAt(1);
    }
    if (/^[+-]?0x[0-9a-f]+$/i.test(s)) {
      return parseInt(s, 16);
    }
    if (/^[+-]?[0-9]+$/.test(s)) {
      return parseInt(s, 10);
    }
    return null;
  }

  function stripComment(line) {
    var inQuotes = false;
    var escaped = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\' && inQuotes) {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inQuotes = !inQuotes;
        continue;
      }
      if (ch === '#' && !inQuotes) {
        return line.slice(0, i);
      }
    }
    return line;
  }

  function splitOperands(str) {
    var out = [];
    var cur = '';
    var inQuotes = false;
    var escaped = false;
    for (var i = 0; i < str.length; i++) {
      var ch = str[i];
      if (escaped) {
        cur += ch;
        escaped = false;
        continue;
      }
      if (ch === '\\' && inQuotes) {
        cur += ch;
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inQuotes = !inQuotes;
        cur += ch;
        continue;
      }
      if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
        continue;
      }
      cur += ch;
    }
    if (cur.trim() !== '' || out.length > 0) {
      var last = cur.trim();
      if (last !== '') out.push(last);
    }
    return out;
  }

  function parseStringLiteral(raw) {
    var s = raw.trim();
    if (s.length < 2 || s[0] !== '"' || s[s.length - 1] !== '"') {
      return null;
    }
    var inner = s.slice(1, -1);
    var bytes = [];
    for (var i = 0; i < inner.length; i++) {
      var ch = inner[i];
      if (ch === '\\' && i + 1 < inner.length) {
        var next = inner[++i];
        if (next === 'n') bytes.push(10);
        else if (next === 't') bytes.push(9);
        else if (next === 'r') bytes.push(13);
        else if (next === '0') bytes.push(0);
        else bytes.push(next.charCodeAt(0));
      } else {
        bytes.push(ch.charCodeAt(0) & 0xFF);
      }
    }
    return bytes;
  }

  function encodeR(opcode, rs, rt, rd, shamt, funct) {
    return (
      ((opcode & 0x3F) << 26) |
      ((rs & 0x1F) << 21) |
      ((rt & 0x1F) << 16) |
      ((rd & 0x1F) << 11) |
      ((shamt & 0x1F) << 6) |
      (funct & 0x3F)
    ) >>> 0;
  }

  function encodeI(opcode, rs, rt, imm16) {
    return (
      ((opcode & 0x3F) << 26) |
      ((rs & 0x1F) << 21) |
      ((rt & 0x1F) << 16) |
      (imm16 & 0xFFFF)
    ) >>> 0;
  }

  function encodeJ(opcode, target26) {
    return (
      ((opcode & 0x3F) << 26) |
      (target26 & 0x03FFFFFF)
    ) >>> 0;
  }

  function assemble(sourceText) {
    var lines = (sourceText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    var errors = [];
    var labels = {};
    var dataLabels = {};
    var section = 'text';
    var textAddr = TEXT_BASE;
    var dataAddr = DATA_BASE;

    var parsedItems = []; // { lineNum, rawLine, section, kind, ... }
    var dataBytes = new Map();
    var dataEntries = []; // { addr, value, label, kind }

    function addError(lineNum, message) {
      errors.push({ line: lineNum, message: 'Line ' + lineNum + ': ' + message });
    }

    function writeDataByte(addr, byteVal) {
      dataBytes.set(addr >>> 0, byteVal & 0xFF);
    }

    function writeDataWord(addr, wordVal) {
      var u = wordVal >>> 0;
      writeDataByte(addr, u & 0xFF);
      writeDataByte(addr + 1, (u >>> 8) & 0xFF);
      writeDataByte(addr + 2, (u >>> 16) & 0xFF);
      writeDataByte(addr + 3, (u >>> 24) & 0xFF);
    }

    function alignDataToWord() {
      var rem = dataAddr % 4;
      if (rem !== 0) {
        dataAddr += (4 - rem);
      }
    }

    // PASS 1: collect labels, build .data memory, compute .text instruction addresses
    var pendingDataLabel = null;
    for (var i = 0; i < lines.length; i++) {
      var lineNum = i + 1;
      var rawLine = lines[i];
      var clean = stripComment(rawLine).trim();
      if (!clean) continue;

      // Handle leading label(s)
      while (true) {
        var labelMatch = clean.match(/^([A-Za-z_.$][A-Za-z0-9_.$]*)\s*:\s*(.*)$/);
        if (!labelMatch) break;
        var lblName = labelMatch[1];
        var rest = labelMatch[2].trim();

        if (Object.prototype.hasOwnProperty.call(labels, lblName)) {
          addError(lineNum, "Duplicate label '" + lblName + "'");
        } else {
          if (section === 'data') {
            // Word-align if next directive is .word
            var targetAddr = dataAddr;
            if (/^\.word\b/i.test(rest)) {
              alignDataToWord();
              targetAddr = dataAddr;
            }
            labels[lblName] = targetAddr >>> 0;
            dataLabels[targetAddr >>> 0] = lblName;
            pendingDataLabel = lblName;
          } else {
            labels[lblName] = textAddr >>> 0;
          }
        }
        clean = rest;
        if (!clean) break;
      }

      if (!clean) continue;

      // Directive?
      if (clean[0] === '.') {
        var dirParts = clean.match(/^(\.[A-Za-z0-9_]+)(?:\s+(.*))?$/);
        if (!dirParts) {
          addError(lineNum, "Invalid directive syntax '" + clean + "'");
          continue;
        }
        var dir = dirParts[1].toLowerCase();
        var dirArg = (dirParts[2] || '').trim();

        if (dir === '.data') {
          section = 'data';
          pendingDataLabel = null;
        } else if (dir === '.text') {
          section = 'text';
          pendingDataLabel = null;
        } else if (dir === '.globl' || dir === '.global') {
          // Ignored cleanly
        } else if (dir === '.word') {
          if (section !== 'data') {
            addError(lineNum, "Directive '.word' must be inside '.data' section");
            continue;
          }
          alignDataToWord();
          // Update any label attached on the previous line if it pointed to unaligned addr? Already handled if same line; if previous line, handle label mapping.
          if (pendingDataLabel && labels[pendingDataLabel] !== (dataAddr >>> 0)) {
            delete dataLabels[labels[pendingDataLabel]];
            labels[pendingDataLabel] = dataAddr >>> 0;
            dataLabels[dataAddr >>> 0] = pendingDataLabel;
          }
          var wordTokens = splitOperands(dirArg);
          if (wordTokens.length === 0) {
            addError(lineNum, "'.word' expects one or more integer values");
            continue;
          }
          for (var w = 0; w < wordTokens.length; w++) {
            var wVal = parseInteger(wordTokens[w]);
            if (wVal === null) {
              addError(lineNum, "Invalid .word value '" + wordTokens[w] + "'");
              wVal = 0;
            }
            var wAddr = dataAddr >>> 0;
            writeDataWord(wAddr, wVal);
            dataEntries.push({
              addr: wAddr,
              value: wVal | 0,
              label: w === 0 ? (dataLabels[wAddr] || '') : ''
            });
            dataAddr += 4;
          }
          pendingDataLabel = null;
        } else if (dir === '.space') {
          if (section !== 'data') {
            addError(lineNum, "Directive '.space' must be inside '.data' section");
            continue;
          }
          var spaceSize = parseInteger(dirArg);
          if (spaceSize === null || spaceSize < 0) {
            addError(lineNum, "'.space' expects a non-negative integer byte count");
            continue;
          }
          var startAddr = dataAddr >>> 0;
          for (var b = 0; b < spaceSize; b++) {
            writeDataByte(startAddr + b, 0);
          }
          for (var wa = startAddr; wa < startAddr + spaceSize; wa += 4) {
            dataEntries.push({
              addr: wa >>> 0,
              value: 0,
              label: wa === startAddr ? (dataLabels[startAddr] || '') : ''
            });
          }
          dataAddr += spaceSize;
          pendingDataLabel = null;
        } else if (dir === '.asciiz' || dir === '.ascii') {
          if (section !== 'data') {
            addError(lineNum, "Directive '" + dir + "' must be inside '.data' section");
            continue;
          }
          var strBytes = parseStringLiteral(dirArg);
          if (strBytes === null) {
            addError(lineNum, "'" + dir + "' expects a double-quoted string literal");
            continue;
          }
          if (dir === '.asciiz') strBytes.push(0);
          var sAddr = dataAddr >>> 0;
          for (var sb = 0; sb < strBytes.length; sb++) {
            writeDataByte(sAddr + sb, strBytes[sb]);
          }
          dataAddr += strBytes.length;
          pendingDataLabel = null;
        } else {
          addError(lineNum, "Unsupported directive '" + dir + "'");
        }
        continue;
      }

      // Instruction
      if (section !== 'text') {
        addError(lineNum, "Instruction found in '.data' section (add '.text' before instructions)");
        continue;
      }

      var instrMatch = clean.match(/^([A-Za-z][A-Za-z0-9]*)(?:\s+(.*))?$/);
      if (!instrMatch) {
        addError(lineNum, "Could not parse instruction '" + clean + "'");
        continue;
      }

      var op = instrMatch[1].toLowerCase();
      var opsStr = (instrMatch[2] || '').trim();
      var operands = opsStr ? splitOperands(opsStr) : [];

      if (ALL_MNEMONICS.indexOf(op) === -1) {
        var sug = suggestMnemonic(op);
        if (sug) {
          addError(lineNum, "Unknown instruction '" + op + "'. Did you mean '" + sug + "'?");
        } else {
          addError(lineNum, "Unknown instruction '" + op + "'");
        }
        continue;
      }

      // Determine machine word count for Pass 1 address tracking
      var wordCount = 1;
      if (op === 'la') {
        wordCount = 2; // lui + ori
      } else if (op === 'li') {
        if (operands.length >= 2) {
          var immCheck = parseInteger(operands[1]);
          if (immCheck !== null && (immCheck < -32768 || immCheck > 65535)) {
            wordCount = 2;
          }
        }
      }

      parsedItems.push({
        lineNum: lineNum,
        rawLine: rawLine.trim(),
        clean: clean,
        op: op,
        operands: operands,
        addr: textAddr >>> 0,
        wordCount: wordCount
      });

      textAddr = (textAddr + wordCount * 4) >>> 0;
    }

    // PASS 2: validate operands & encode 32-bit machine words
    var instructions = [];
    var lineToPc = {};

    function checkSigned16(val, lineNum) {
      if (val < -32768 || val > 32767) {
        addError(lineNum, 'Immediate ' + val + ' out of 16-bit range (-32768 to 32767)');
        return false;
      }
      return true;
    }

    function checkUnsigned16(val, lineNum) {
      if (val < 0 || val > 65535) {
        addError(lineNum, 'Immediate ' + val + ' out of 16-bit unsigned range (0 to 65535)');
        return false;
      }
      return true;
    }

    function requireReg(tok, lineNum) {
      var r = parseRegister(tok);
      if (r === -1) {
        addError(lineNum, "Invalid register '" + tok + "'");
      }
      return r;
    }

    function pushMachineInstr(item, pc, word, meta) {
      if (lineToPc[item.lineNum] === undefined) {
        lineToPc[item.lineNum] = pc >>> 0;
      }
      instructions.push({
        pc: pc >>> 0,
        word: word >>> 0,
        hex: toHex32(word),
        lineNum: item.lineNum,
        source: item.clean,
        op: meta.op,
        format: meta.format,
        opcode: meta.opcode,
        rs: meta.rs || 0,
        rt: meta.rt || 0,
        rd: meta.rd || 0,
        shamt: meta.shamt || 0,
        funct: meta.funct || 0,
        imm: meta.imm !== undefined ? meta.imm : 0,
        target: meta.target || 0,
        targetLabel: meta.targetLabel || null,
        isBonus: !!BONUS_SET[item.op],
        pseudoFrom: meta.pseudoFrom || null
      });
    }

    for (var p = 0; p < parsedItems.length; p++) {
      var item = parsedItems[p];
      var op = item.op;
      var ops = item.operands;
      var ln = item.lineNum;
      var pc = item.addr;

      if (op === 'add' || op === 'sub' || op === 'and' || op === 'or' || op === 'slt' || op === 'mul') {
        if (ops.length !== 3) {
          addError(ln, "'" + op + "' expects 'rd, rs, rt'");
          continue;
        }
        var rd = requireReg(ops[0], ln);
        var rs = requireReg(ops[1], ln);
        var rt = requireReg(ops[2], ln);
        if (rd === -1 || rs === -1 || rt === -1) continue;

        var opcode = op === 'mul' ? 0x1C : 0x00;
        var functMap = { add: 0x20, sub: 0x22, and: 0x24, or: 0x25, slt: 0x2A, mul: 0x02 };
        var funct = functMap[op];
        var word = encodeR(opcode, rs, rt, rd, 0, funct);
        pushMachineInstr(item, pc, word, {
          op: op, format: 'R', opcode: opcode, rs: rs, rt: rt, rd: rd, shamt: 0, funct: funct
        });
      } else if (op === 'sll') {
        if (ops.length !== 3) {
          addError(ln, "'sll' expects 'rd, rt, shamt'");
          continue;
        }
        var sllRd = requireReg(ops[0], ln);
        var sllRt = requireReg(ops[1], ln);
        var shamt = parseInteger(ops[2]);
        if (shamt === null) {
          addError(ln, "Invalid shift amount '" + ops[2] + "'");
          continue;
        }
        if (shamt < 0 || shamt > 31) {
          addError(ln, 'Shift amount ' + shamt + ' out of 5-bit range (0 to 31)');
          continue;
        }
        if (sllRd === -1 || sllRt === -1) continue;
        pushMachineInstr(item, pc, encodeR(0, 0, sllRt, sllRd, shamt, 0x00), {
          op: 'sll', format: 'R', opcode: 0, rs: 0, rt: sllRt, rd: sllRd, shamt: shamt, funct: 0x00
        });
      } else if (op === 'jr') {
        if (ops.length !== 1) {
          addError(ln, "'jr' expects 'rs'");
          continue;
        }
        var jrRs = requireReg(ops[0], ln);
        if (jrRs === -1) continue;
        pushMachineInstr(item, pc, encodeR(0, jrRs, 0, 0, 0, 0x08), {
          op: 'jr', format: 'R', opcode: 0, rs: jrRs, rt: 0, rd: 0, shamt: 0, funct: 0x08
        });
      } else if (op === 'nop') {
        if (ops.length !== 0) {
          addError(ln, "'nop' takes no operands");
          continue;
        }
        pushMachineInstr(item, pc, 0x00000000, {
          op: 'nop', format: 'R', opcode: 0, rs: 0, rt: 0, rd: 0, shamt: 0, funct: 0
        });
      } else if (op === 'syscall') {
        if (ops.length !== 0) {
          addError(ln, "'syscall' takes no operands");
          continue;
        }
        pushMachineInstr(item, pc, 0x0000000C, {
          op: 'syscall', format: 'R', opcode: 0, rs: 0, rt: 0, rd: 0, shamt: 0, funct: 0x0C
        });
      } else if (op === 'addi' || op === 'slti' || op === 'andi' || op === 'ori') {
        if (ops.length !== 3) {
          addError(ln, "'" + op + "' expects 'rt, rs, immediate'");
          continue;
        }
        var iRt = requireReg(ops[0], ln);
        var iRs = requireReg(ops[1], ln);
        var immVal = parseInteger(ops[2]);
        if (immVal === null) {
          addError(ln, "Invalid immediate '" + ops[2] + "'");
          continue;
        }
        var okRange = (op === 'andi' || op === 'ori')
          ? checkUnsigned16(immVal, ln)
          : checkSigned16(immVal, ln);
        if (!okRange || iRt === -1 || iRs === -1) continue;
        var iOpcMap = { addi: 0x08, slti: 0x0A, andi: 0x0C, ori: 0x0D };
        var iOpc = iOpcMap[op];
        pushMachineInstr(item, pc, encodeI(iOpc, iRs, iRt, immVal), {
          op: op, format: 'I', opcode: iOpc, rs: iRs, rt: iRt, imm: immVal
        });
      } else if (op === 'lui') {
        if (ops.length !== 2) {
          addError(ln, "'lui' expects 'rt, immediate'");
          continue;
        }
        var lRt = requireReg(ops[0], ln);
        var lImm = parseInteger(ops[1]);
        if (lImm === null) {
          addError(ln, "Invalid immediate '" + ops[1] + "'");
          continue;
        }
        if (!checkUnsigned16(lImm, ln) || lRt === -1) continue;
        pushMachineInstr(item, pc, encodeI(0x0F, 0, lRt, lImm), {
          op: 'lui', format: 'I', opcode: 0x0F, rs: 0, rt: lRt, imm: lImm
        });
      } else if (op === 'lw' || op === 'sw') {
        if (ops.length !== 2) {
          addError(ln, "'" + op + "' expects 'rt, offset(base)'");
          continue;
        }
        var mRt = requireReg(ops[0], ln);
        var memMatch = ops[1].match(/^([^()]*)\(([^()]+)\)$/);
        if (!memMatch) {
          addError(ln, "'" + op + "' expects 'rt, offset(base)'");
          continue;
        }
        var offStr = memMatch[1].trim();
        var offVal = offStr === '' ? 0 : parseInteger(offStr);
        if (offVal === null) {
          addError(ln, "Invalid memory offset '" + offStr + "'");
          continue;
        }
        var baseReg = requireReg(memMatch[2], ln);
        if (!checkSigned16(offVal, ln) || mRt === -1 || baseReg === -1) continue;
        var mOpc = op === 'lw' ? 0x23 : 0x2B;
        pushMachineInstr(item, pc, encodeI(mOpc, baseReg, mRt, offVal), {
          op: op, format: 'I', opcode: mOpc, rs: baseReg, rt: mRt, imm: offVal
        });
      } else if (op === 'beq' || op === 'bne') {
        if (ops.length !== 3) {
          addError(ln, "'" + op + "' expects 'rs, rt, label'");
          continue;
        }
        var bRs = requireReg(ops[0], ln);
        var bRt = requireReg(ops[1], ln);
        var lbl = ops[2].trim();
        var bTarget = null;
        if (Object.prototype.hasOwnProperty.call(labels, lbl)) {
          bTarget = labels[lbl];
        } else {
          addError(ln, "Undefined label '" + lbl + "'");
        }
        if (bRs === -1 || bRt === -1 || bTarget === null) continue;
        var offsetWords = ((bTarget - (pc + 4)) >> 2);
        if (!checkSigned16(offsetWords, ln)) continue;
        var bOpc = op === 'beq' ? 0x04 : 0x05;
        pushMachineInstr(item, pc, encodeI(bOpc, bRs, bRt, offsetWords), {
          op: op, format: 'I', opcode: bOpc, rs: bRs, rt: bRt, imm: offsetWords, targetLabel: lbl
        });
      } else if (op === 'j') {
        if (ops.length !== 1) {
          addError(ln, "'j' expects 'label'");
          continue;
        }
        var jLbl = ops[0].trim();
        if (!Object.prototype.hasOwnProperty.call(labels, jLbl)) {
          addError(ln, "Undefined label '" + jLbl + "'");
          continue;
        }
        var jAddr = labels[jLbl];
        var target26 = (jAddr >>> 2) & 0x03FFFFFF;
        pushMachineInstr(item, pc, encodeJ(0x02, target26), {
          op: 'j', format: 'J', opcode: 0x02, target: target26, targetLabel: jLbl
        });
      } else if (op === 'move') {
        if (ops.length !== 2) {
          addError(ln, "'move' expects 'rd, rs'");
          continue;
        }
        var mvRd = requireReg(ops[0], ln);
        var mvRs = requireReg(ops[1], ln);
        if (mvRd === -1 || mvRs === -1) continue;
        pushMachineInstr(item, pc, encodeR(0x00, mvRs, 0, mvRd, 0, 0x20), {
          op: 'add', format: 'R', opcode: 0x00, rs: mvRs, rt: 0, rd: mvRd, shamt: 0, funct: 0x20, pseudoFrom: 'move'
        });
      } else if (op === 'li') {
        if (ops.length !== 2) {
          addError(ln, "'li' expects 'rt, immediate'");
          continue;
        }
        var liRt = requireReg(ops[0], ln);
        var liVal = parseInteger(ops[1]);
        if (liVal === null) {
          addError(ln, "Invalid immediate '" + ops[1] + "'");
          continue;
        }
        if (liVal < -2147483648 || liVal > 4294967295) {
          addError(ln, 'Immediate ' + liVal + ' out of 32-bit range');
          continue;
        }
        if (liRt === -1) continue;
        if (liVal >= -32768 && liVal <= 32767) {
          pushMachineInstr(item, pc, encodeI(0x08, 0, liRt, liVal), {
            op: 'addi', format: 'I', opcode: 0x08, rs: 0, rt: liRt, imm: liVal, pseudoFrom: 'li'
          });
        } else if (liVal >= 0 && liVal <= 65535) {
          pushMachineInstr(item, pc, encodeI(0x0D, 0, liRt, liVal), {
            op: 'ori', format: 'I', opcode: 0x0D, rs: 0, rt: liRt, imm: liVal, pseudoFrom: 'li'
          });
        } else {
          var u32 = liVal >>> 0;
          var hi = (u32 >>> 16) & 0xFFFF;
          var lo = u32 & 0xFFFF;
          pushMachineInstr(item, pc, encodeI(0x0F, 0, liRt, hi), {
            op: 'lui', format: 'I', opcode: 0x0F, rs: 0, rt: liRt, imm: hi, pseudoFrom: 'li'
          });
          pushMachineInstr(item, (pc + 4) >>> 0, encodeI(0x0D, liRt, liRt, lo), {
            op: 'ori', format: 'I', opcode: 0x0D, rs: liRt, rt: liRt, imm: lo, pseudoFrom: 'li'
          });
        }
      } else if (op === 'la') {
        if (ops.length !== 2) {
          addError(ln, "'la' expects 'rt, label'");
          continue;
        }
        var laRt = requireReg(ops[0], ln);
        var laLbl = ops[1].trim();
        if (!Object.prototype.hasOwnProperty.call(labels, laLbl)) {
          addError(ln, "Undefined label '" + laLbl + "'");
          continue;
        }
        if (laRt === -1) continue;
        var addr = labels[laLbl] >>> 0;
        var upper = (addr >>> 16) & 0xFFFF;
        var lower = addr & 0xFFFF;
        pushMachineInstr(item, pc, encodeI(0x0F, 0, laRt, upper), {
          op: 'lui', format: 'I', opcode: 0x0F, rs: 0, rt: laRt, imm: upper, pseudoFrom: 'la', targetLabel: laLbl
        });
        pushMachineInstr(item, (pc + 4) >>> 0, encodeI(0x0D, laRt, laRt, lower), {
          op: 'ori', format: 'I', opcode: 0x0D, rs: laRt, rt: laRt, imm: lower, pseudoFrom: 'la', targetLabel: laLbl
        });
      }
    }

    return {
      ok: errors.length === 0,
      errors: errors,
      instructions: instructions,
      labels: labels,
      dataLabels: dataLabels,
      dataBytes: dataBytes,
      dataEntries: dataEntries,
      lineToPc: lineToPc,
      textBase: TEXT_BASE,
      dataBase: DATA_BASE,
      stackInit: STACK_INIT,
      lineCount: lines.length
    };
  }

  global.MipsAssembler = {
    TEXT_BASE: TEXT_BASE,
    DATA_BASE: DATA_BASE,
    STACK_INIT: STACK_INIT,
    REG_NAMES: REG_NAMES,
    toHex32: toHex32,
    toHex16: toHex16,
    assemble: assemble
  };
})(window);
