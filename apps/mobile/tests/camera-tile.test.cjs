const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('bun:test');
const { expo } = require('../app.json');
const withCameraTile = require('../plugins/with-camera-tile.cjs');

test('camera tile uses the system camera on a secure keyguard and opens the app only after unlock', async () => {
  assert.ok(expo.plugins.includes('./plugins/with-camera-tile.cjs'));
  const mods = withCameraTile({ ...expo }).mods.android;
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'camera-tile-'));
  try {
    const app = { $: { 'android:name': '.MainApplication' }, service: [{ $: { 'android:name': '.Existing' } }] };
    const existingQuery = { package: [{ $: { 'android:name': 'com.example' } }] };
    const manifest = { application: [app], queries: [existingQuery] };
    const input = { modRequest: { platformProjectRoot: root }, modResults: { manifest } };
    await mods.manifest(input);
    await mods.manifest(input);
    assert.equal(app.service.length, 2);
    assert.equal(app.service[0].$['android:name'], '.Existing');
    assert.equal(app.service[1].$['android:permission'], 'android.permission.BIND_QUICK_SETTINGS_TILE');
    assert.deepEqual(manifest.queries, [
      existingQuery,
      { intent: [{ action: [{ $: { 'android:name': 'android.media.action.STILL_IMAGE_CAMERA_SECURE' } }] }] },
    ]);
    // Granea itself must stay behind the keyguard.
    assert.ok(!JSON.stringify(manifest).includes('howWhenLocked'));
    await mods.dangerous(input);
    const src = path.join(root, 'app/src/main');
    await fs.access(path.join(src, 'res/drawable/granea_camera_tile.xml'));
    const code = await fs.readFile(path.join(src, 'java/cc/evuo/granea/CameraTileService.kt'), 'utf8');
    assert.ok(code.includes('granea://camera'));
    assert.ok(code.includes('MainActivity::class.java'));
    assert.ok(code.includes('if (isLocked && isSecure) secureCameraIntent() else null'));
    assert.ok(code.includes('MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA_SECURE'));
    assert.ok(code.includes('PackageManager.MATCH_SYSTEM_ONLY'));
    assert.match(code, /isLocked -> unlockAndRun \{ openGranea\(\) \}/);
    assert.match(code, /fun openGranea\(\) \{\s+if \(isLocked\) return/);
    assert.doesNotMatch(code, /setShowWhenLocked|FLAG_SHOW_WHEN_LOCKED|FLAG_DISMISS_KEYGUARD|requestDismissKeyguard/);
    assert.ok(code.includes('PendingIntent.FLAG_IMMUTABLE'));
    await fs.access(path.join(__dirname, '../src/app/camera.tsx'));
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
