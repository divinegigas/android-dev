'use strict';
// electron-builder afterPack hook (Linux): wrap the app binary in a tiny launcher that adds --no-sandbox.
// Chromium's sandbox can't start from an AppImage on many modern Linux setups (Ubuntu 24.04+ blocks it), and
// the app only shows its own bundled game files, so it starts without it.
const fs = require('fs');
const path = require('path');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'linux') return;
  const name = context.packager.executableName;
  const bin = path.join(context.appOutDir, name);
  fs.renameSync(bin, bin + '.bin');
  fs.writeFileSync(bin, `#!/bin/sh\nexec "$(dirname "$(readlink -f "$0")")/${name}.bin" --no-sandbox "$@"\n`, { mode: 0o755 });
};
