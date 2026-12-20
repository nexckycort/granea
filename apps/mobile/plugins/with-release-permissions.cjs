const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

// Debug builds need these for Metro and the dev overlay. Granea makes no network requests, so release
// builds drop them to keep the app provably offline.
const removed = ['android.permission.INTERNET', 'android.permission.SYSTEM_ALERT_WINDOW'];

const manifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">
${removed.map(name => `  <uses-permission android:name="${name}" tools:node="remove"/>`).join('\n')}
</manifest>
`;

module.exports = config => withDangerousMod(config, ['android', mod => {
  const file = path.join(mod.modRequest.platformProjectRoot, 'app/src/release/AndroidManifest.xml');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, manifest);
  return mod;
}]);
