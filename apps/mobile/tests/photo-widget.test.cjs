const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('bun:test');
const { expo } = require('../app.json');
const withPhotoWidget = require('../plugins/with-photo-widget.cjs');

const root = path.join(__dirname, '..');
const read = file => fs.readFile(path.join(root, file), 'utf8');
const group = 'group.cc.evuo.granea';

function configure(flag) {
  const saved = process.env.GRANEA_IOS_WIDGET;
  if (flag === undefined) delete process.env.GRANEA_IOS_WIDGET; else process.env.GRANEA_IOS_WIDGET = flag;
  try { return withPhotoWidget(structuredClone(expo)); }
  finally { if (saved === undefined) delete process.env.GRANEA_IOS_WIDGET; else process.env.GRANEA_IOS_WIDGET = saved; }
}

test('iOS builds do not change until the widget is asked for', async () => {
  assert.ok(expo.plugins.includes('./plugins/with-photo-widget.cjs'));
  for (const flag of [undefined, '', '0', 'true']) assert.deepEqual(configure(flag), expo);
  // Expo only searches the first level of `modules`, so the iOS module is not linked on its own.
  assert.deepEqual(JSON.parse(await read('modules/granea-widget/expo-module.config.json')).platforms, ['android']);
});

test('EAS learns about the extension, its bundle identifier and the App Group', () => {
  const config = configure('1');
  assert.deepEqual(config.extra.eas.build.experimental.ios.appExtensions, [{
    targetName: 'GraneaWidgetExtension', bundleIdentifier: 'cc.evuo.granea.widget',
    entitlements: { 'com.apple.security.application-groups': [group] },
  }]);
  assert.equal(config.extra.eas.projectId, expo.extra.eas.projectId);
  assert.deepEqual(config.ios.entitlements['com.apple.security.application-groups'], [group]);
  assert.equal(config.mods.android, undefined);
});

test('the Podfile links the iOS module once and a changed template fails the build', async () => {
  const { podfile } = configure('1').mods.ios;
  const link = async contents => (await podfile({ modRequest: {}, modResults: { contents } })).modResults.contents;
  const once = await link("target 'Granea' do\n  use_expo_modules!\n\n  config = use_native_modules!\nend\n");
  assert.ok(once.includes("  use_expo_modules!(searchPaths: [File.expand_path('../modules/granea-widget/ios', __dir__)])\n\n"));
  assert.equal(await link(once), once);
  await assert.rejects(link("target 'Granea' do\nend\n"));
  // Expo looks for podspecs one level down unless the config names it.
  const { apple } = JSON.parse(await read('modules/granea-widget/ios/expo-module.config.json'));
  await fs.access(path.join(root, 'modules/granea-widget/ios', apple.podspecPath));
  assert.equal(JSON.parse(await read('modules/granea-widget/ios/package.json')).name, '@granea/widget-ios');
});

test('the extension gets its sources, its App Group and the shared file format', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'photo-widget-'));
  try {
    await configure('1').mods.ios.dangerous({ modRequest: { projectRoot: root, platformProjectRoot: folder }, modResults: {} });
    const target = path.join(folder, 'GraneaWidgetExtension');
    assert.deepEqual((await fs.readdir(target)).sort(), ['GraneaWidgetExtension.entitlements', 'Info.plist', 'PhotoProvider.swift', 'PhotoWidget.swift', 'WidgetFiles.swift', 'WidgetTexts.swift']);
    const plist = await fs.readFile(path.join(target, 'Info.plist'), 'utf8');
    assert.ok(plist.includes('com.apple.widgetkit-extension'));
    assert.ok(plist.includes(`<key>GraneaWidgetGroup</key><string>${group}</string>`));
    assert.ok((await fs.readFile(path.join(target, 'GraneaWidgetExtension.entitlements'), 'utf8')).includes(group));
  } finally {
    await fs.rm(folder, { recursive: true, force: true });
  }
});

test('Android keeps the widget private to the launcher and never wakes the phone', async () => {
  const android = 'modules/granea-widget/android/src/main/';
  const manifest = await read(android + 'AndroidManifest.xml');
  assert.equal(manifest.match(/android:exported="false"/g).length, 2);
  assert.ok(manifest.includes('android.permission.BIND_REMOTEVIEWS'));
  assert.doesNotMatch(manifest, /uses-permission/);
  const info = await read(android + 'res/xml/granea_widget_info.xml');
  assert.ok(info.includes('android:updatePeriodMillis="0"'));
  assert.ok(info.includes('android:widgetCategory="home_screen"'));
  const code = await Promise.all(['PhotoWidget', 'PhotoWidgetService', 'WidgetStore'].map(name => read(android + `java/cc/evuo/granea/widget/${name}.kt`)));
  assert.doesNotMatch(code.join('\n'), /AlarmManager|WorkManager|JobScheduler/);
  assert.match(code[0], /override fun onDisabled\(context: Context\) = WidgetStore\.clear\(context\)/);
});

test('the Android widget calls only the setters a launcher accepts', async () => {
  const kotlin = 'modules/granea-widget/android/src/main/java/cc/evuo/granea/widget';
  const layout = await read('modules/granea-widget/android/src/main/res/layout/granea_widget.xml');
  // Setters called by name compile and then fail in the launcher, which replaces the widget with an error.
  for (const file of ['PhotoWidget.kt', 'PhotoWidgetService.kt'])
    assert.doesNotMatch(await read(`${kotlin}/${file}`), /\.set(?:Int|Boolean|Long|Float|String|CharSequence|Bundle)\(/);
  assert.match(layout, /android:flipInterval="10000"/);
  // A link on the root of an item never receives the tap inside an AdapterViewFlipper.
  assert.match(await read(`${kotlin}/PhotoWidgetService.kt`), /setOnClickFillInIntent\(R\.id\.granea_widget_photo,/);
  assert.match(await read('modules/granea-widget/android/src/main/res/layout/granea_widget_photo.xml'), /^<FrameLayout[^>]*>\s*<ImageView\s+android:id="@\+id\/granea_widget_photo"/m);
});
