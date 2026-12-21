const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

// Expo Updates needs network access. Keep overlay and metrics components out of release.
const removedPermissions = [
  'android.permission.SYSTEM_ALERT_WINDOW',
];

// Google's datatransport runtime registers these to find its upload backend and schedule uploads. The
// face landmarks module excludes that library, so they should never be merged in. Removing them here
// keeps a dependency that brings the library back from becoming able to upload.
const transport = 'com.google.android.datatransport.runtime.';
const removedComponents = [
  ['service', transport + 'backends.TransportBackendDiscovery'],
  ['service', transport + 'scheduling.jobscheduling.JobInfoSchedulerService'],
  ['receiver', transport + 'scheduling.jobscheduling.AlarmManagerSchedulerBroadcastReceiver'],
];

const releaseManifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">
${removedPermissions.map(name => `  <uses-permission android:name="${name}" tools:node="remove"/>`).join('\n')}
  <application>
${removedComponents.map(([tag, name]) => `    <${tag} android:name="${name}" tools:node="remove"/>`).join('\n')}
  </application>
</manifest>
`;

module.exports = config => withDangerousMod(config, ['android', mod => {
  const file = path.join(mod.modRequest.platformProjectRoot, 'app/src/release/AndroidManifest.xml');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, releaseManifest);
  return mod;
}]);
module.exports.releaseManifest = releaseManifest;
