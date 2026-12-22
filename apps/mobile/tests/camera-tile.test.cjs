const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('bun:test');
const { expo } = require('../app.json');
const withCameraTile = require('../plugins/with-camera-tile.cjs');

test('camera tile preserves existing services and opens the app route only after unlock', async () => {
  assert.ok(expo.plugins.includes('./plugins/with-camera-tile.cjs'));
  const mods = withCameraTile({ ...expo }).mods.android;
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'camera-tile-'));
  try {
    const app = { $: { 'android:name': '.MainApplication' }, service: [{ $: { 'android:name': '.Existing' } }] };
    const input = { modRequest: { platformProjectRoot: root }, modResults: { manifest: { application: [app] } } };
    await mods.manifest(input);
    await mods.manifest(input);
    assert.equal(app.service.length, 2);
    assert.equal(app.service[0].$['android:name'], '.Existing');
    assert.equal(app.service[1].$['android:permission'], 'android.permission.BIND_QUICK_SETTINGS_TILE');
    await mods.dangerous(input);
    const src = path.join(root, 'app/src/main');
    await fs.access(path.join(src, 'res/drawable/granea_camera_tile.xml'));
    const code = await fs.readFile(path.join(src, 'java/cc/evuo/granea/CameraTileService.kt'), 'utf8');
    assert.ok(code.includes('granea://camera'));
    assert.ok(code.includes('MainActivity::class.java'));
    assert.match(code, /if \(isLocked\) unlockAndRun/);
    assert.match(code, /if \(isLocked\) return\s+val intent/);
    assert.ok(code.includes('PendingIntent.FLAG_IMMUTABLE'));
    await fs.access(path.join(__dirname, '../src/app/camera.tsx'));
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
