/* Reusable Quiz Engine for Pretest and Posttest */
(function (global) {
  'use strict';

  var STORAGE_PRE = 'vlab_mips_pretest_score';
  var STORAGE_POST = 'vlab_mips_posttest_score';

  var QUIZZES = {
    pretest: {
      storageKey: STORAGE_PRE,
      questions: [
        {
          prompt: '1. Which MIPS register is hard-wired to always hold the value 0, even if an instruction attempts to write to it?',
          options: ['$v0 ($2)', '$zero ($0)', '$sp ($29)', '$at ($1)'],
          correctIndex: 1,
          explanation: '$zero ($0) is permanently hard-wired to 0 in MIPS32 hardware; writes to it have no effect.'
        },
        {
          prompt: '2. How wide is every standard MIPS32 instruction, and by how much does the Program Counter (PC) normally advance after a sequential instruction?',
          options: [
            '16 bits wide; PC advances by 2',
            '32 bits wide; PC advances by 1',
            '32 bits wide; PC advances by 4',
            '64 bits wide; PC advances by 8'
          ],
          correctIndex: 2,
          explanation: 'Every MIPS32 instruction is 32 bits (4 bytes) long, and memory is byte-addressed, so the next sequential instruction is at PC + 4.'
        },
        {
          prompt: '3. In the fetch-decode-execute cycle, what occurs during the Fetch stage?',
          options: [
            'The ALU computes the sum of two registers',
            'The CPU reads the 32-bit instruction word from memory at address PC',
            'A register value is stored into the .data segment',
            'A branch condition is evaluated'
          ],
          correctIndex: 1,
          explanation: 'During Fetch, the processor uses the current Program Counter (PC) to read the next 32-bit instruction from .text memory.'
        },
        {
          prompt: '4. Which MIPS instruction format uses a 6-bit funct field to distinguish operations such as add and sub?',
          options: [
            'R-type',
            'I-type',
            'J-type',
            'All three formats include a funct field'
          ],
          correctIndex: 0,
          explanation: 'R-type instructions share opcode 0x00 and use the 6-bit funct field (e.g., 0x20 for add, 0x22 for sub) to select the ALU operation.'
        },
        {
          prompt: '5. Which section holds mutable program arrays and variables declared with .word or .space?',
          options: [
            '.text (starting at 0x00400000)',
            '.data (starting at 0x10010000)',
            'The 32-register file',
            'The Program Counter (PC)'
          ],
          correctIndex: 1,
          explanation: '.text holds read-only machine instructions at 0x00400000, whereas .data holds variables and arrays at 0x10010000.'
        }
      ]
    },
    posttest: {
      storageKey: STORAGE_POST,
      questions: [
        {
          prompt: '1. Given $t1 = 9 and $t2 = 4, what is $t0 after executing: sub $t0, $t1, $t2; addi $t0, $t0, 6; slt $t0, $t0, $t1?',
          options: ['0', '1', '11', '5'],
          correctIndex: 0,
          explanation: 'sub sets $t0 = 9 - 4 = 5; addi sets $t0 = 5 + 6 = 11; slt checks (11 < 9), which is false, so $t0 becomes 0.'
        },
        {
          prompt: '2. Assuming $s0 + 8 is a valid word-aligned address holding 42, which register changes after executing lw $t3, 8($s0)?',
          options: [
            'Only $s0',
            'Only $t3',
            'Both $t3 and $s0',
            'Neither; only data memory changes'
          ],
          correctIndex: 1,
          explanation: 'lw reads the word at memory address ($s0 + 8) into destination register $t3. The base register $s0 is not modified.'
        },
        {
          prompt: '3. What is the 32-bit hexadecimal machine code for addi $t0, $zero, 5 (opcode = 0x08, $zero = 0, $t0 = 8)?',
          options: ['0x00080005', '0x20080005', '0x21000005', '0x01004020'],
          correctIndex: 1,
          explanation: 'I-type encoding: (0x08 << 26) | (0 << 21) | (8 << 16) | 5 = 0x20080005.'
        },
        {
          prompt: '4. At PC = 0x00400008, the CPU executes beq $t0, $t1, target with $t0 = 10, $t1 = 10, and target at 0x00400018. What is the next PC and encoded 16-bit word offset?',
          options: [
            'Branch taken, PC = 0x00400018, offset = 3',
            'Branch taken, PC = 0x00400018, offset = 12',
            'Branch not taken, PC = 0x0040000C, offset = 4',
            'Branch taken, PC = 0x00400014, offset = 2'
          ],
          correctIndex: 0,
          explanation: 'Since $t0 == $t1, the branch is taken to 0x00400018. Offset is relative to PC + 4 (0x0040000C) in words: (0x00400018 - 0x0040000C) / 4 = 12 / 4 = 3.'
        },
        {
          prompt: '5. Why does executing lw $t0, 2($s0) when $s0 = 0x10010000 produce a runtime error in MIPS?',
          options: [
            '$t0 cannot be used as a destination for lw',
            'The effective address 0x10010002 is not word-aligned (not a multiple of 4)',
            'The immediate 2 exceeds the 16-bit range',
            '.data memory is read-only'
          ],
          correctIndex: 1,
          explanation: 'Word loads (lw) and word stores (sw) require effective addresses divisible by 4; 0x10010002 is unaligned.'
        }
      ]
    }
  };

  function getStoredScore(key) {
    try {
      var raw = localStorage.getItem(key);
      if (raw === null) return null;
      var num = parseInt(raw, 10);
      return isNaN(num) ? null : num;
    } catch (e) {
      return null;
    }
  }

  function setStoredScore(key, score) {
    try {
      localStorage.setItem(key, String(score));
    } catch (e) {
      // ignore storage errors in restricted environments
    }
  }

  function renderQuiz(containerId, quizKind) {
    var root = document.getElementById(containerId);
    var cfg = QUIZZES[quizKind];
    if (!root || !cfg) return;

    // Score banners (Pretest / Improvement) are removed
    function buildImprovementHtml() {
      return '';
    }

    var html = '<div id="quiz-improvement-slot">' + buildImprovementHtml(getStoredScore(cfg.storageKey)) + '</div>';
    html += '<form id="quiz-form-' + quizKind + '" novalidate>';

    for (var i = 0; i < cfg.questions.length; i++) {
      var q = cfg.questions[i];
      html += '<fieldset class="quiz-question" data-qidx="' + i + '">';
      html += '<legend class="quiz-question-title">' + q.prompt + '</legend>';
      html += '<div class="quiz-options">';
      for (var j = 0; j < q.options.length; j++) {
        var optId = quizKind + '_q' + i + '_opt' + j;
        html += '<label class="quiz-option" for="' + optId + '">' +
          '<input type="radio" id="' + optId + '" name="q_' + i + '" value="' + j + '">' +
          '<span>' + q.options[j] + '</span>' +
          '</label>';
      }
      html += '</div>';
      html += '</fieldset>';
    }

    html += '<div class="quiz-actions">' +
      '<button type="submit" class="vlab-btn" id="quiz-submit-' + quizKind + '">Submit Answers</button>' +
      '<button type="button" class="vlab-btn secondary" id="quiz-retry-' + quizKind + '">Retry</button>' +
      '</div>' +
      '<div class="quiz-score" id="quiz-result-' + quizKind + '"></div>';
    html += '</form>';

    root.innerHTML = html;

    var form = document.getElementById('quiz-form-' + quizKind);
    var retryBtn = document.getElementById('quiz-retry-' + quizKind);
    var resultEl = document.getElementById('quiz-result-' + quizKind);
    var improvementSlot = document.getElementById('quiz-improvement-slot');

    function clearMarks() {
      var marked = form.querySelectorAll('.quiz-option-correct, .quiz-option-wrong');
      for (var k = 0; k < marked.length; k++) {
        marked[k].classList.remove('quiz-option-correct', 'quiz-option-wrong');
      }
    }

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var score = 0;
      var total = cfg.questions.length;

      clearMarks();

      for (var i = 0; i < total; i++) {
        var q = cfg.questions[i];
        var checked = form.querySelector('input[name="q_' + i + '"]:checked');
        if (!checked) continue;

        var label = checked.closest('.quiz-option');
        if (parseInt(checked.value, 10) === q.correctIndex) {
          score += 1;
          label.classList.add('quiz-option-correct');
        } else {
          label.classList.add('quiz-option-wrong');
        }
      }

      setStoredScore(cfg.storageKey, score);
      resultEl.textContent = score + ' out of ' + total;
      improvementSlot.innerHTML = buildImprovementHtml(score);
    });

    retryBtn.addEventListener('click', function () {
      form.reset();
      clearMarks();
      resultEl.textContent = '';
    });
  }

  global.VLabQuiz = {
    QUIZZES: QUIZZES,
    renderQuiz: renderQuiz
  };
})(window);