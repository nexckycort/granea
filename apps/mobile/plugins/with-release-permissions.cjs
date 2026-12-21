const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod, withMainApplication } = require('expo/config-plugins');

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

// The manifest's isolated service starts a second Application without access to app storage.
// Skip React Native and Expo Updates there, including configuration change callbacks.
function isolateDetector(config) {
  return withMainApplication(config, mod => {
    for (const call of ['super.onCreate()', 'super.onConfigurationChanged(newConfig)']) {
      const guard = call + '\n    if (android.os.Process.isIsolated()) return';
      const source = mod.modResults.contents;
      if (!source.includes(call)) throw new Error('Missing Android lifecycle call: ' + call);
      if (!source.includes(guard)) mod.modResults.contents = source.replace(call, guard);
    }
    return mod;
  });
}

module.exports = config => withDangerousMod(isolateDetector(config), ['android', mod => {
  const file = path.join(mod.modRequest.platformProjectRoot, 'app/src/release/AndroidManifest.xml');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, releaseManifest);
  return mod;
}]);
module.exports.releaseManifest = releaseManifest;
