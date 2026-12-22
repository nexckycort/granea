const fs = require('node:fs/promises');
const path = require('node:path');
const { withAndroidManifest, withDangerousMod, AndroidConfig } = require('expo/config-plugins');

module.exports = function withCameraTile(config) {
  const pkg = config.android.package;
  const name = pkg + '.CameraTileService';
  withAndroidManifest(config, (mod) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    app.service = (app.service ?? []).filter(service => service.$['android:name'] !== name);
    app.service.push({
      $: {
        'android:name': name,
        'android:exported': 'true',
        'android:icon': '@drawable/granea_camera_tile',
        'android:label': '@string/app_name',
        'android:permission': 'android.permission.BIND_QUICK_SETTINGS_TILE',
      },
      'intent-filter': [{ action: [{ $: { 'android:name': 'android.service.quicksettings.action.QS_TILE' } }] }],
    });
    return mod;
  });
  return withDangerousMod(config, ['android', async (mod) => {
    const root = path.join(mod.modRequest.platformProjectRoot, 'app/src/main');
    const java = path.join(root, 'java', ...pkg.split('.'));
    const drawable = path.join(root, 'res/drawable');
    await fs.mkdir(java, { recursive: true });
    await fs.mkdir(drawable, { recursive: true });
    await fs.writeFile(path.join(drawable, 'granea_camera_tile.xml'), `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
    <path android:fillColor="#FFFFFFFF" android:fillType="evenOdd"
        android:pathData="M2,6H7L9,3H15L17,6H22V21H2Z M4,8V19H20V8H16L14,5H10L8,8Z M7,13a5,5 0,1 0,10 0a5,5 0,1 0,-10 0 M9,13a3,3 0,1 0,6 0a3,3 0,1 0,-6 0"/>
</vector>
`);
    await fs.writeFile(path.join(java, 'CameraTileService.kt'), `package ${pkg}

import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.quicksettings.TileService

class CameraTileService : TileService() {
    override fun onClick() {
        super.onClick()
        if (isLocked) unlockAndRun { openCamera() } else openCamera()
    }

    @Suppress("DEPRECATION")
    private fun openCamera() {
        if (isLocked) return
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse("${config.scheme}://camera"), this, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        if (Build.VERSION.SDK_INT >= 34) {
            startActivityAndCollapse(PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE))
        } else {
            startActivityAndCollapse(intent)
        }
    }
}
`);
    return mod;
  }]);
};
