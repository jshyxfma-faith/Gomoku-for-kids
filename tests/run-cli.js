'use strict';

(function () {
  var scripts = [
    'js/engine/constants.js',
    'js/engine/board.js',
    'js/engine/patterns.js',
    'js/engine/vcf.js',
    'js/engine/ai.js',
    'js/coach/analyzer.js',
    'js/coach/explainer.js',
    'js/coach/review.js',
    'js/coach/puzzles.js',
    'js/engine/client.js',
    'js/ui/avatars.js',
    'js/ui/audio.js',
    'js/ui/storage.js',
    'tests/engine-tests.js'
  ];

  for (var i = 0; i < scripts.length; i++) {
    load(scripts[i]);
  }

  if (!globalThis.WuziqiTestHarness) {
    throw new Error('WuziqiTestHarness is not initialized');
  }

  globalThis.WuziqiTestHarness.runAllAsync(function (summary) {
    print('');
    print('=== 小棋童五子棋道馆 CLI 测试报告 ===');
    for (var j = 0; j < summary.results.length; j++) {
      var item = summary.results[j];
      var tag = item.passed ? '[PASS]' : '[FAIL]';
      print(tag + ' ' + item.name + ' (' + item.durationMs + 'ms)');
      if (!item.passed) {
        print('       原因: ' + item.error);
      }
    }

    print('--------------------------------------');
    print('总计: ' + summary.total + ' | 通过: ' + summary.passed + ' | 失败: ' + summary.failed);

    if (summary.failed > 0) {
      throw new Error(summary.failed + ' test(s) failed');
    }
  });
})();
