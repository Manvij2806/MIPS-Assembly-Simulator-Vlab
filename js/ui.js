/* Simulator DOM Controller: Editor, Listing, Registers, Memory, Controls, Breakpoints */
(function (global) {
  'use strict';

  var Asm = global.MipsAssembler;
  var CPU = global.MipsCPU;
  var SAMPLES = global.MipsSamples;

  function formatRegValue(val32, mode) {
    if (mode === 'dec') {
      return String(val32 | 0);
    }
    if (mode === 'bin') {
      var b = (val32 >>> 0).toString(2).padStart(32, '0');
      return b.replace(/(.{4})/g, '$1 ').trim();
    }
    return Asm.toHex32(val32);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function MipsSimulatorUI(rootEl) {
    this.root = rootEl;
    this.cpu = null;
    this.program = null;
    this.regFormat = 'hex';
    this.memStartAddr = Asm.DATA_BASE;
    this.memWordCount = 16;
    this.breakpoints = new Set(); // Set<lineNum>
    this.runTimer = null;
    this.isRunning = false;
    this.flashLine = null;

    this.renderShell();
    this.bindEvents();
    this.loadSample('array_sum');
  }

  MipsSimulatorUI.prototype.renderShell = function () {
    var sampleOpts = '';
    for (var i = 0; i < SAMPLES.length; i++) {
      sampleOpts += '<option value="' + escapeHtml(SAMPLES[i].id) + '">' + escapeHtml(SAMPLES[i].name) + '</option>';
    }

    this.root.innerHTML =
      '<div class="sim-toolbar" role="region" aria-label="Simulator controls">' +
        '<div class="sim-toolbar-group">' +
          '<label for="sim-sample-select" style="font-weight:600;font-size:0.88rem;">Sample:</label>' +
          '<select id="sim-sample-select" class="sim-select" aria-label="Select sample program">' + sampleOpts + '</select>' +
          '<button type="button" class="vlab-btn secondary" id="sim-load-sample">Load</button>' +
        '</div>' +
        '<div class="sim-toolbar-sep" aria-hidden="true"></div>' +
        '<div class="sim-toolbar-group">' +
          '<button type="button" class="vlab-btn" id="sim-assemble">Assemble</button>' +
          '<button type="button" class="vlab-btn secondary" id="sim-step">Step</button>' +
          '<button type="button" class="vlab-btn secondary" id="sim-step-back">Step Back</button>' +
          '<button type="button" class="vlab-btn" id="sim-run">Run</button>' +
          '<button type="button" class="vlab-btn secondary" id="sim-pause" disabled>Pause</button>' +
          '<button type="button" class="vlab-btn secondary" id="sim-reset">Reset</button>' +
          '<button type="button" class="vlab-btn secondary" id="sim-clear-bp">Clear BPs</button>' +
        '</div>' +
        '<div class="sim-toolbar-sep" aria-hidden="true"></div>' +
        '<label class="sim-speed-label" for="sim-speed">Speed:' +
          '<input id="sim-speed" type="range" min="1" max="100" value="65" aria-label="Execution speed">' +
          '<span id="sim-speed-val">65%</span>' +
        '</label>' +
      '</div>' +

      '<div class="sim-status-bar" role="status" aria-live="polite">' +
        '<div class="sim-status-metrics">' +
          '<span class="sim-metric"><strong>PC:</strong> <span id="sim-pc" class="sim-mono">0x00400000</span></span>' +
          '<span class="sim-metric"><strong>Instructions:</strong> <span id="sim-icount" class="sim-mono">0</span></span>' +
          '<span class="sim-metric"><strong>Cycles:</strong> <span id="sim-cycles" class="sim-mono">0</span></span>' +
        '</div>' +
        '<div>' +
          '<span id="sim-state-badge" class="sim-state-badge sim-state-ready">Ready</span>' +
        '</div>' +
      '</div>' +

      '<div class="sim-explain-box" aria-live="polite">' +
        '<div class="sim-explain-title">Last Instruction Explanation &amp; Decoded Fields</div>' +
        '<div id="sim-explain-text" class="sim-explain-text">Assemble a program and click Step or Run to inspect each instruction.</div>' +
        '<div id="sim-explain-fields" class="sim-explain-fields"></div>' +
      '</div>' +

      '<div class="sim-grid">' +
        '<div class="sim-col">' +
          '<section class="sim-panel" aria-label="Assembly code editor">' +
            '<div class="sim-panel-header">' +
              '<span>Assembly Source Editor</span>' +
              '<span class="sim-panel-sub">Click line numbers to toggle breakpoints (red dot)</span>' +
            '</div>' +
            '<div class="sim-editor-wrap">' +
              '<div id="sim-gutter" class="sim-gutter" aria-label="Line numbers and breakpoints"></div>' +
              '<div class="sim-editor-area-wrap">' +
                '<div id="sim-editor-highlights" class="sim-editor-highlights" aria-hidden="true"></div>' +
                '<textarea id="sim-editor" class="sim-textarea" spellcheck="false" aria-label="MIPS assembly code editor"></textarea>' +
              '</div>' +
            '</div>' +
          '</section>' +

          '<section id="sim-errors-panel" class="sim-panel sim-errors-panel" hidden aria-label="Assembler errors">' +
            '<div class="sim-panel-header">' +
              '<span id="sim-errors-title">Assembler Errors</span>' +
              '<span class="sim-panel-sub">Click an error to jump to its line</span>' +
            '</div>' +
            '<ul id="sim-error-list" class="sim-error-list"></ul>' +
          '</section>' +

          '<section class="sim-panel" aria-label="Assembled machine code listing">' +
            '<div class="sim-panel-header">' +
              '<span>Assembled Listing (.text)</span>' +
              '<span class="sim-panel-sub">Green = current PC | Red dot = breakpoint</span>' +
            '</div>' +
            '<div class="sim-scroll-table">' +
              '<table class="sim-table">' +
                '<thead><tr><th class="bp-cell" title="Breakpoint">BP</th><th>Address</th><th>Machine Code</th><th>Source</th></tr></thead>' +
                '<tbody id="sim-listing-body"></tbody>' +
              '</table>' +
            '</div>' +
          '</section>' +
        '</div>' +

        '<div class="sim-col">' +
          '<section class="sim-panel" aria-label="32 MIPS registers">' +
            '<div class="sim-panel-header">' +
              '<span>Registers (32 GP)</span>' +
              '<div class="sim-format-toggle" role="group" aria-label="Register display base">' +
                '<button type="button" class="sim-format-btn active" data-fmt="hex">HEX</button>' +
                '<button type="button" class="sim-format-btn" data-fmt="dec">DEC</button>' +
                '<button type="button" class="sim-format-btn" data-fmt="bin">BIN</button>' +
              '</div>' +
            '</div>' +
            '<div id="sim-reg-grid" class="sim-reg-grid"></div>' +
          '</section>' +

          '<section class="sim-panel" aria-label="Data and stack memory">' +
            '<div class="sim-panel-header">' +
              '<span>Data Memory</span>' +
              '<div class="sim-mem-controls">' +
                '<label for="sim-mem-addr" class="sim-panel-sub">Start:</label>' +
                '<input id="sim-mem-addr" class="sim-mem-input" type="text" value="0x10010000" aria-label="Memory start address">' +
                '<button type="button" class="sim-mini-btn" id="sim-mem-go">Go</button>' +
                '<button type="button" class="sim-mini-btn" id="sim-mem-data">.data</button>' +
                '<button type="button" class="sim-mini-btn" id="sim-mem-stack">Stack ($sp)</button>' +
              '</div>' +
            '</div>' +
            '<div class="sim-scroll-table">' +
              '<table class="sim-table">' +
                '<thead><tr><th>Address</th><th>Hex</th><th>Decimal</th><th>Label</th></tr></thead>' +
                '<tbody id="sim-mem-body"></tbody>' +
              '</table>' +
            '</div>' +
          '</section>' +

          '<section class="sim-panel" aria-label="Syscall console output">' +
            '<div class="sim-panel-header">' +
              '<span>Console Output (syscall)</span>' +
              '<span class="sim-panel-sub">$v0=1 (int), $v0=4 (str), $v0=10 (exit)</span>' +
            '</div>' +
            '<div id="sim-console" class="sim-console"><span class="sim-console-empty">(no output yet)</span></div>' +
          '</section>' +
        '</div>' +
      '</div>';

    this.els = {
      sampleSelect: document.getElementById('sim-sample-select'),
      loadSampleBtn: document.getElementById('sim-load-sample'),
      assembleBtn: document.getElementById('sim-assemble'),
      stepBtn: document.getElementById('sim-step'),
      stepBackBtn: document.getElementById('sim-step-back'),
      runBtn: document.getElementById('sim-run'),
      pauseBtn: document.getElementById('sim-pause'),
      resetBtn: document.getElementById('sim-reset'),
      clearBpBtn: document.getElementById('sim-clear-bp'),
      speedInput: document.getElementById('sim-speed'),
      speedVal: document.getElementById('sim-speed-val'),
      pc: document.getElementById('sim-pc'),
      icount: document.getElementById('sim-icount'),
      cycles: document.getElementById('sim-cycles'),
      stateBadge: document.getElementById('sim-state-badge'),
      explainText: document.getElementById('sim-explain-text'),
      explainFields: document.getElementById('sim-explain-fields'),
      gutter: document.getElementById('sim-gutter'),
      highlights: document.getElementById('sim-editor-highlights'),
      editor: document.getElementById('sim-editor'),
      errorsPanel: document.getElementById('sim-errors-panel'),
      errorsTitle: document.getElementById('sim-errors-title'),
      errorList: document.getElementById('sim-error-list'),
      listingBody: document.getElementById('sim-listing-body'),
      regGrid: document.getElementById('sim-reg-grid'),
      memAddrInput: document.getElementById('sim-mem-addr'),
      memGoBtn: document.getElementById('sim-mem-go'),
      memDataBtn: document.getElementById('sim-mem-data'),
      memStackBtn: document.getElementById('sim-mem-stack'),
      memBody: document.getElementById('sim-mem-body'),
      console: document.getElementById('sim-console')
    };
  };

  MipsSimulatorUI.prototype.bindEvents = function () {
    var self = this;

    this.els.loadSampleBtn.addEventListener('click', function () {
      self.loadSample(self.els.sampleSelect.value);
    });
    this.els.sampleSelect.addEventListener('change', function () {
      self.loadSample(self.els.sampleSelect.value);
    });

    this.els.assembleBtn.addEventListener('click', function () {
      self.assembleCurrent();
    });
    this.els.stepBtn.addEventListener('click', function () {
      self.doStep();
    });
    this.els.stepBackBtn.addEventListener('click', function () {
      self.doStepBack();
    });
    this.els.runBtn.addEventListener('click', function () {
      self.doRun();
    });
    this.els.pauseBtn.addEventListener('click', function () {
      self.stopRunning('Paused');
    });
    this.els.resetBtn.addEventListener('click', function () {
      self.doReset();
    });
    this.els.clearBpBtn.addEventListener('click', function () {
      self.breakpoints.clear();
      self.renderEditorDecorations();
      self.renderListing();
    });

    this.els.speedInput.addEventListener('input', function () {
      self.els.speedVal.textContent = self.els.speedInput.value + '%';
    });

    this.els.editor.addEventListener('input', function () {
      self.flashLine = null;
      self.renderEditorDecorations();
    });
    this.els.editor.addEventListener('scroll', function () {
      self.els.gutter.scrollTop = self.els.editor.scrollTop;
      self.els.highlights.scrollTop = self.els.editor.scrollTop;
    });

    var fmtButtons = this.root.querySelectorAll('.sim-format-btn');
    for (var i = 0; i < fmtButtons.length; i++) {
      fmtButtons[i].addEventListener('click', function () {
        for (var j = 0; j < fmtButtons.length; j++) {
          fmtButtons[j].classList.remove('active');
        }
        this.classList.add('active');
        self.regFormat = this.getAttribute('data-fmt');
        self.renderRegisters();
      });
    }

    this.els.memGoBtn.addEventListener('click', function () {
      var parsed = parseInt(self.els.memAddrInput.value.trim(), 16);
      if (!isNaN(parsed)) {
        self.memStartAddr = (parsed & ~3) >>> 0;
        self.els.memAddrInput.value = Asm.toHex32(self.memStartAddr);
        self.renderMemory();
      }
    });
    this.els.memDataBtn.addEventListener('click', function () {
      self.memStartAddr = Asm.DATA_BASE;
      self.els.memAddrInput.value = Asm.toHex32(self.memStartAddr);
      self.renderMemory();
    });
    this.els.memStackBtn.addEventListener('click', function () {
      var sp = self.cpu ? (self.cpu.regs[29] >>> 0) : Asm.STACK_INIT;
      var aligned = (sp - 28) & ~3;
      self.memStartAddr = aligned >>> 0;
      self.els.memAddrInput.value = Asm.toHex32(self.memStartAddr);
      self.renderMemory();
    });
  };

  MipsSimulatorUI.prototype.loadSample = function (id) {
    this.stopRunning();
    var found = SAMPLES[0];
    for (var i = 0; i < SAMPLES.length; i++) {
      if (SAMPLES[i].id === id) {
        found = SAMPLES[i];
        break;
      }
    }
    this.els.sampleSelect.value = found.id;
    this.els.editor.value = found.code;
    this.breakpoints.clear();
    this.flashLine = null;
    this.assembleCurrent();
  };

  MipsSimulatorUI.prototype.assembleCurrent = function () {
    this.stopRunning();
    var src = this.els.editor.value;
    var res = Asm.assemble(src);
    this.program = res;

    if (!res.ok) {
      this.cpu = new CPU(null);
      this.setStateBadge('Error', 'error');
      this.els.explainText.textContent = 'Assembly failed with ' + res.errors.length + ' error(s). Fix errors and click Assemble.';
      this.els.explainFields.textContent = '';
      this.renderErrors(res.errors);
      this.updateControls();
      this.renderAll();
      return false;
    }

    this.cpu = new CPU(res);
    this.memStartAddr = Asm.DATA_BASE;
    this.els.memAddrInput.value = Asm.toHex32(this.memStartAddr);
    this.renderErrors([]);
    this.setStateBadge('Ready', 'ready');
    this.els.explainText.textContent = 'Assembled ' + res.instructions.length + ' machine instruction(s). Click Step or Run.';
    this.els.explainFields.textContent = '';
    this.updateControls();
    this.renderAll();
    return true;
  };

  MipsSimulatorUI.prototype.setStateBadge = function (label, kind) {
    this.els.stateBadge.textContent = label;
    this.els.stateBadge.className = 'sim-state-badge sim-state-' + kind;
  };

  MipsSimulatorUI.prototype.getPcLine = function () {
    if (!this.cpu || !this.program || !this.program.ok || this.cpu.halted) return null;
    var instr = this.cpu.getCurrentInstruction();
    return instr ? instr.lineNum : null;
  };

  MipsSimulatorUI.prototype.getBreakpointPcSet = function () {
    var set = new Set();
    if (!this.program || !this.program.ok) return set;
    var self = this;
    this.breakpoints.forEach(function (ln) {
      var pc = self.program.lineToPc[ln];
      if (pc !== undefined) set.add(pc >>> 0);
    });
    return set;
  };

  MipsSimulatorUI.prototype.toggleBreakpoint = function (lineNum) {
    if (this.breakpoints.has(lineNum)) {
      this.breakpoints.delete(lineNum);
    } else {
      this.breakpoints.add(lineNum);
    }
    this.renderEditorDecorations();
    this.renderListing();
  };

  MipsSimulatorUI.prototype.jumpToLine = function (lineNum) {
    var lines = this.els.editor.value.split('\n');
    var idx = Math.max(0, Math.min(lineNum - 1, lines.length - 1));
    var offset = 0;
    for (var i = 0; i < idx; i++) {
      offset += lines[i].length + 1;
    }
    this.els.editor.focus();
    this.els.editor.setSelectionRange(offset, offset + lines[idx].length);
    this.els.editor.scrollTop = Math.max(0, (idx - 3) * 22);
    this.els.gutter.scrollTop = this.els.editor.scrollTop;
    this.els.highlights.scrollTop = this.els.editor.scrollTop;
    this.flashLine = lineNum;
    this.renderEditorDecorations();
  };

  MipsSimulatorUI.prototype.doStep = function () {
    if (!this.program || !this.program.ok || !this.cpu) return;
    if (this.cpu.halted) return;
    var delta = this.cpu.step();
    this.applyStepFeedback(delta);
    this.renderAll();
    this.updateControls();
  };

  MipsSimulatorUI.prototype.doStepBack = function () {
    if (!this.program || !this.program.ok || !this.cpu) return;
    var delta = this.cpu.stepBack();
    if (!delta) return;
    this.setStateBadge('Paused', 'paused');
    if (this.cpu.lastDelta) {
      this.els.explainText.textContent = 'Stepped back. Current state after: ' + this.cpu.lastDelta.explanation;
      this.els.explainFields.textContent = this.cpu.lastDelta.fields || '';
    } else {
      this.els.explainText.textContent = 'Stepped back to initial state (PC = ' + Asm.toHex32(this.cpu.pc) + ').';
      this.els.explainFields.textContent = '';
    }
    this.renderAll();
    this.updateControls();
  };

  MipsSimulatorUI.prototype.doRun = function () {
    if (!this.program || !this.program.ok || !this.cpu || this.cpu.halted || this.isRunning) return;
    var self = this;
    this.isRunning = true;
    this.setStateBadge('Running', 'running');
    this.updateControls();

    var bpPcs = this.getBreakpointPcSet();
    var skipFirstBp = bpPcs.has(this.cpu.pc >>> 0);
    var totalStepsThisRun = 0;
    var MAX_STEPS = global.MipsMAX_RUN_STEPS || 100000;

    function tick() {
      if (!self.isRunning) return;
      var speed = parseInt(self.els.speedInput.value, 10) || 65;
      var batch = speed >= 90 ? 500 : (speed >= 70 ? 40 : (speed >= 45 ? 5 : 1));
      var delay = speed >= 90 ? 10 : Math.max(15, Math.round((100 - speed) * 6));

      var currentBpSet = self.getBreakpointPcSet();
      var stepsDone = 0;
      while (stepsDone < batch && !self.cpu.halted && totalStepsThisRun < MAX_STEPS) {
        if (currentBpSet.has(self.cpu.pc >>> 0)) {
          if (skipFirstBp) {
            skipFirstBp = false;
          } else {
            self.stopRunning('Breakpoint');
            var curInstr = self.cpu.getCurrentInstruction();
            self.els.explainText.textContent = 'Paused at breakpoint on line ' +
              (curInstr ? curInstr.lineNum : '?') + ' (PC = ' + Asm.toHex32(self.cpu.pc) + '). Click Continue (Run) or Step.';
            self.renderAll();
            return;
          }
        }
        var d = self.cpu.step();
        stepsDone += 1;
        totalStepsThisRun += 1;
        if (d.error) {
          self.stopRunning('Error');
          self.applyStepFeedback(d);
          self.renderAll();
          return;
        }
      }

      if (self.cpu.halted) {
        self.stopRunning('Halted');
        self.applyStepFeedback(self.cpu.lastDelta);
        self.renderAll();
        return;
      }

      if (totalStepsThisRun >= MAX_STEPS) {
        self.stopRunning('Paused');
        self.els.explainText.textContent =
          'Execution stopped after ' + MAX_STEPS + ' instructions (infinite-loop guard). Check your loop exit condition or click Run to continue.';
        self.renderAll();
        return;
      }

      self.applyStepFeedback(self.cpu.lastDelta, true);
      self.renderAll();
      self.runTimer = setTimeout(tick, delay);
    }

    tick();
  };

  MipsSimulatorUI.prototype.stopRunning = function (nextStateLabel) {
    this.isRunning = false;
    if (this.runTimer) {
      clearTimeout(this.runTimer);
      this.runTimer = null;
    }
    if (nextStateLabel) {
      var kind = nextStateLabel === 'Halted' ? 'halted'
        : nextStateLabel === 'Error' ? 'error'
        : nextStateLabel === 'Breakpoint' ? 'paused'
        : 'paused';
      this.setStateBadge(nextStateLabel, kind);
    }
    this.updateControls();
  };

  MipsSimulatorUI.prototype.doReset = function () {
    this.stopRunning();
    if (!this.program || !this.program.ok) {
      this.assembleCurrent();
      return;
    }
    this.cpu.reset();
    this.setStateBadge('Ready', 'ready');
    this.els.explainText.textContent = 'Reset complete. Registers, PC, and memory restored to initial state.';
    this.els.explainFields.textContent = '';
    this.renderAll();
    this.updateControls();
  };

  MipsSimulatorUI.prototype.applyStepFeedback = function (delta, keepRunningBadge) {
    if (!delta) return;
    if (delta.error) {
      this.setStateBadge('Error', 'error');
      this.els.explainText.textContent = delta.explanation;
      this.els.explainFields.textContent = delta.fields || '';
      return;
    }
    if (this.cpu.halted) {
      this.setStateBadge('Halted', 'halted');
      this.els.explainText.textContent =
        delta.explanation + ' — Program finished (' + this.cpu.instructionCount + ' instructions, ' + this.cpu.cycles + ' cycles).';
      this.els.explainFields.textContent = delta.fields || '';
      return;
    }
    if (!keepRunningBadge) {
      this.setStateBadge('Paused', 'paused');
    }
    this.els.explainText.textContent = delta.explanation;
    this.els.explainFields.textContent = delta.fields || '';
  };

  MipsSimulatorUI.prototype.updateControls = function () {
    var hasValidProgram = !!(this.program && this.program.ok && this.cpu);
    var halted = hasValidProgram ? this.cpu.halted : true;
    var canStepBack = hasValidProgram && this.cpu.undoStack.length > 0 && !this.isRunning;

    this.els.stepBtn.disabled = !hasValidProgram || halted || this.isRunning;
    this.els.stepBackBtn.disabled = !canStepBack;
    this.els.runBtn.disabled = !hasValidProgram || halted || this.isRunning;
    this.els.pauseBtn.disabled = !this.isRunning;
    this.els.resetBtn.disabled = !this.program;

    if (hasValidProgram && !halted && !this.isRunning && this.getBreakpointPcSet().has(this.cpu.pc >>> 0)) {
      this.els.runBtn.textContent = 'Continue';
    } else {
      this.els.runBtn.textContent = 'Run';
    }
  };

  MipsSimulatorUI.prototype.renderErrors = function (errors) {
    if (!errors || errors.length === 0) {
      this.els.errorsPanel.hidden = true;
      this.els.errorList.innerHTML = '';
      return;
    }
    this.els.errorsPanel.hidden = false;
    this.els.errorsTitle.textContent = 'Assembler Errors (' + errors.length + ')';
    var html = '';
    for (var i = 0; i < errors.length; i++) {
      html += '<li><button type="button" class="sim-error-item" data-line="' + errors[i].line + '">' +
        escapeHtml(errors[i].message) + '</button></li>';
    }
    this.els.errorList.innerHTML = html;

    var self = this;
    var btns = this.els.errorList.querySelectorAll('.sim-error-item');
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener('click', function () {
        var ln = parseInt(this.getAttribute('data-line'), 10);
        self.jumpToLine(ln);
      });
    }
  };

  MipsSimulatorUI.prototype.renderEditorDecorations = function () {
    var lines = this.els.editor.value.split('\n');
    var errLines = {};
    if (this.program && !this.program.ok) {
      for (var e = 0; e < this.program.errors.length; e++) {
        errLines[this.program.errors[e].line] = true;
      }
    }
    var pcLine = this.getPcLine();

    var gutterHtml = '';
    var hlHtml = '';
    for (var i = 0; i < lines.length; i++) {
      var ln = i + 1;
      var isErr = !!errLines[ln];
      var isPc = pcLine === ln;
      var hasBp = this.breakpoints.has(ln);
      var isFlash = this.flashLine === ln;

      var gCls = 'sim-gutter-line' +
        (isErr ? ' is-err' : (isPc ? ' is-pc' : '')) +
        (hasBp ? ' has-bp' : '');
      var hCls = 'sim-hl-line' +
        (isErr ? ' is-err' : (isPc ? ' is-pc' : (isFlash ? ' is-flash' : '')));

      gutterHtml += '<div class="' + gCls + '" data-line="' + ln + '" title="Click to toggle breakpoint on line ' + ln + '">' +
        '<span class="sim-bp-dot"></span><span>' + ln + '</span></div>';
      hlHtml += '<div class="' + hCls + '"></div>';
    }

    this.els.gutter.innerHTML = gutterHtml;
    this.els.highlights.innerHTML = hlHtml;

    var self = this;
    var gLines = this.els.gutter.querySelectorAll('.sim-gutter-line');
    for (var j = 0; j < gLines.length; j++) {
      gLines[j].addEventListener('click', function () {
        var ln = parseInt(this.getAttribute('data-line'), 10);
        self.toggleBreakpoint(ln);
      });
    }
  };

  MipsSimulatorUI.prototype.renderListing = function () {
    if (!this.program || !this.program.ok) {
      this.els.listingBody.innerHTML = '<tr><td colspan="4" style="color:#64748b;">Fix assembler errors to view machine code listing.</td></tr>';
      return;
    }
    var instrs = this.program.instructions;
    if (instrs.length === 0) {
      this.els.listingBody.innerHTML = '<tr><td colspan="4" style="color:#64748b;">No instructions in .text section.</td></tr>';
      return;
    }

    var currentPc = this.cpu && !this.cpu.halted ? (this.cpu.pc >>> 0) : -1;
    var html = '';
    for (var i = 0; i < instrs.length; i++) {
      var ins = instrs[i];
      var isPc = (ins.pc >>> 0) === currentPc;
      var hasBp = this.breakpoints.has(ins.lineNum);
      var rowCls = 'listing-row' + (isPc ? ' is-pc' : '');
      html += '<tr class="' + rowCls + '" data-line="' + ins.lineNum + '">' +
        '<td class="bp-cell"><span class="bp-indicator' + (hasBp ? ' active' : '') + '"></span></td>' +
        '<td>' + Asm.toHex32(ins.pc) + '</td>' +
        '<td>' + escapeHtml(ins.hex) + '</td>' +
        '<td>' + escapeHtml(ins.source) + (ins.pseudoFrom ? ' <span class="badge-bonus">' + escapeHtml(ins.pseudoFrom) + '</span>' : '') + '</td>' +
        '</tr>';
    }
    this.els.listingBody.innerHTML = html;

    var self = this;
    var rows = this.els.listingBody.querySelectorAll('tr.listing-row');
    for (var j = 0; j < rows.length; j++) {
      rows[j].addEventListener('click', function () {
        var ln = parseInt(this.getAttribute('data-line'), 10);
        self.toggleBreakpoint(ln);
      });
    }
  };

  MipsSimulatorUI.prototype.renderRegisters = function () {
    var regs = this.cpu ? this.cpu.regs : new Int32Array(32);
    var changedMap = {};
    if (this.cpu && this.cpu.lastDelta && this.cpu.lastDelta.changedRegs) {
      var ch = this.cpu.lastDelta.changedRegs;
      for (var c = 0; c < ch.length; c++) {
        changedMap[ch[c].idx] = ch[c];
      }
    }

    var html = '';
    for (var i = 0; i < 32; i++) {
      var val = regs[i] | 0;
      var chInfo = changedMap[i];
      var cls = 'sim-reg-cell' + (chInfo ? ' is-changed' : '');
      var titleAttr = chInfo
        ? ' title="Changed: ' + escapeHtml(formatRegValue(chInfo.old, this.regFormat)) + ' -> ' + escapeHtml(formatRegValue(chInfo.new, this.regFormat)) + '"'
        : ' title="' + Asm.REG_NAMES[i] + ' ($' + i + ') = ' + val + ' (' + Asm.toHex32(val) + ')"';

      html += '<div class="' + cls + '"' + titleAttr + '>' +
        '<div class="sim-reg-head"><span>' + Asm.REG_NAMES[i] + '</span><span class="sim-reg-num">$' + i + '</span></div>' +
        '<div class="sim-reg-val">' + escapeHtml(formatRegValue(val, this.regFormat)) + '</div>' +
        '</div>';
    }
    this.els.regGrid.innerHTML = html;
  };

  MipsSimulatorUI.prototype.renderMemory = function () {
    var changedMemMap = {};
    if (this.cpu && this.cpu.lastDelta && this.cpu.lastDelta.changedMem) {
      var cm = this.cpu.lastDelta.changedMem;
      for (var c = 0; c < cm.length; c++) {
        changedMemMap[cm[c].addr >>> 0] = cm[c];
      }
    }

    var dataLabels = (this.program && this.program.dataLabels) ? this.program.dataLabels : {};
    var html = '';
    for (var i = 0; i < this.memWordCount; i++) {
      var addr = (this.memStartAddr + i * 4) >>> 0;
      var wordVal = this.cpu ? this.cpu.readWordUnchecked(addr) : 0;
      var lbl = dataLabels[addr] || '';
      var ch = changedMemMap[addr];
      var cls = ch ? ' class="is-changed"' : '';
      var title = ch ? ' title="Changed: ' + ch.old + ' -> ' + ch.new + '"' : '';

      html += '<tr' + cls + title + '>' +
        '<td>' + Asm.toHex32(addr) + '</td>' +
        '<td>' + Asm.toHex32(wordVal) + '</td>' +
        '<td>' + (wordVal | 0) + '</td>' +
        '<td>' + escapeHtml(lbl) + '</td>' +
        '</tr>';
    }
    this.els.memBody.innerHTML = html;
  };

  MipsSimulatorUI.prototype.renderStatusAndConsole = function () {
    var pcVal = this.cpu ? this.cpu.pc : Asm.TEXT_BASE;
    var icount = this.cpu ? this.cpu.instructionCount : 0;
    var cycles = this.cpu ? this.cpu.cycles : 0;

    this.els.pc.textContent = Asm.toHex32(pcVal);
    this.els.icount.textContent = String(icount);
    this.els.cycles.textContent = String(cycles);

    if (this.cpu && this.cpu.consoleLines.length > 0) {
      this.els.console.textContent = this.cpu.consoleLines.join('\n');
    } else {
      this.els.console.innerHTML = '<span class="sim-console-empty">(no output yet)</span>';
    }
  };

  MipsSimulatorUI.prototype.renderAll = function () {
    this.renderEditorDecorations();
    this.renderListing();
    this.renderRegisters();
    this.renderMemory();
    this.renderStatusAndConsole();
  };

  global.MipsSimulatorUI = MipsSimulatorUI;
})(window);
