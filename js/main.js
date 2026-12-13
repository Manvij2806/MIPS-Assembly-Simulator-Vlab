/* Simulator Bootstrap */
(function () {
  'use strict';

  function boot() {
    var root = document.getElementById('mips-simulator-root');
    if (root && window.MipsSimulatorUI) {
      window.mipsSimApp = new window.MipsSimulatorUI(root);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
