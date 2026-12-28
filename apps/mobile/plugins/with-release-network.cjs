const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

// Error reports and feedback go to Nexo, so release builds keep the INTERNET permission. MediaPipe's native
// library also carries a usage reporter that posts to Google through HttpURLConnection and cannot be removed.
// This configuration trusts no certificate for any host outside Nexo and EAS Update, so every other secure connection made
// through Android's own network stack fails before a request is sent. `scripts/release/check-android-artifact.ts`
// checks it on the built app.
const host = 'nexo.evuo.cc';
const networkConfig = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false">
    <trust-anchors/>
  </base-config>
  <domain-config cleartextTrafficPermitted="false">
    <domain includeSubdomains="false">${host}</domain>
    <domain includeSubdomains="false">u.expo.dev</domain>
    <domain includeSubdomains="false">assets.eascdn.net</domain>
    <trust-anchors>
      <certificates src="system"/>
    </trust-anchors>
  </domain-config>
</network-security-config>
`;

module.exports = config => withDangerousMod(config, ['android', mod => {
  const folder = path.join(mod.modRequest.platformProjectRoot, 'app/src/release/res/xml');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'granea_network.xml'), networkConfig);
  return mod;
}]);
module.exports.host = host;
module.exports.networkConfig = networkConfig;
