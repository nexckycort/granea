const fs = require('node:fs/promises');
const path = require('node:path');
const { withAndroidManifest, withDangerousMod, AndroidConfig } = require('expo/config-plugins');

const secureCamera = 'android.media.action.STILL_IMAGE_CAMERA_SECURE';

// Android 11 and later hide other apps' activities unless the manifest declares the queried intent.
function declareSecureCameraQuery(manifest) {
  const queries = manifest.queries ??= [];
  const declared = queries.some(query => query.intent?.some(intent =>
    intent.action?.some(action => action.$['android:name'] === secureCamera)));
  if (!declared) queries.push({ intent: [{ action: [{ $: { 'android:name': secureCamera } }] }] });
}

module.exports = function withCameraTile(config) {
  const pkg = config.android.package;
  const name = pkg + '.CameraTileService';
  withAndroidManifest(config, (mod) => {
    declareSecureCameraQuery(mod.modResults.manifest);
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
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.service.quicksettings.TileService

class CameraTileService : TileService() {
    override fun onClick() {
        super.onClick()
        val camera = if (isLocked && isSecure) secureCameraIntent() else null
        when {
            camera != null -> launch(camera)
            isLocked -> unlockAndRun { openGranea() }
            else -> openGranea()
        }
    }

    // Only a preinstalled camera may appear over the keyguard. Naming the component avoids the app chooser.
    @Suppress("DEPRECATION")
    private fun secureCameraIntent(): Intent? {
        val intent = Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA_SECURE)
        val flags = PackageManager.MATCH_DEFAULT_ONLY or PackageManager.MATCH_SYSTEM_ONLY
        val camera = packageManager.queryIntentActivities(intent, flags)
            .map { it.activityInfo }
            .firstOrNull { it.exported && it.permission == null } ?: return null
        return intent.setClassName(camera.packageName, camera.name)
    }

    private fun openGranea() {
        if (isLocked) return
        launch(Intent(Intent.ACTION_VIEW, Uri.parse("${config.scheme}://camera"), this, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP))
    }

    @Suppress("DEPRECATION")
    private fun launch(intent: Intent) {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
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
