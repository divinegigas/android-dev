// Preload that makes require('playwright') give the browser-free stand-in (nodom.js), so every smoke test
// runs unchanged on a machine with no browser:  node -r ./tools/test/use-nodom.js tools/test/tafl-smoke.js /tmp/x
// (no screenshots are written; everything else runs).
'use strict';
const Module = require('module');
const real = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
  if (req === 'playwright') return require.resolve('./nodom.js');
  return real.call(this, req, ...rest);
};
