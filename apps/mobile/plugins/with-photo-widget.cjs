const fs = require('node:fs/promises');
const path = require('node:path');
const { withDangerousMod, withInfoPlist, withPodfile, withXcodeProject } = require('expo/config-plugins');

// Android needs nothing from here: `modules/granea-widget` declares its own receiver and service.
//
// The iOS widget is a second target with its own bundle identifier, App Group and provisioning profile. CI builds
// with `eas build --non-interactive`, which cannot create them, so the target exists only when this variable is
// set. Without it the iOS project is the same as if the widget did not exist. See `docs/widget.md`.
const flag = 'GRANEA_IOS_WIDGET';
const target = 'GraneaWidgetExtension';
const groupKey = 'com.apple.security.application-groups';
const infoKey = 'GraneaWidgetGroup';
const moduleFolder = path.join('modules', 'granea-widget');
const minimumTarget = '16.4';

const infoPlist = group => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key><string>$(DEVELOPMENT_LANGUAGE)</string>
  <key>CFBundleDisplayName</key><string>Granea</string>
  <key>CFBundleExecutable</key><string>$(EXECUTABLE_NAME)</string>
  <key>CFBundleIdentifier</key><string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>$(PRODUCT_NAME)</string>
  <key>CFBundlePackageType</key><string>XPC!</string>
  <key>CFBundleShortVersionString</key><string>$(MARKETING_VERSION)</string>
  <key>CFBundleVersion</key><string>$(CURRENT_PROJECT_VERSION)</string>
  <key>${infoKey}</key><string>${group}</string>
  <key>NSExtension</key>
  <dict><key>NSExtensionPointIdentifier</key><string>com.apple.widgetkit-extension</string></dict>
</dict>
</plist>
`;
const entitlements = group => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>${groupKey}</key>
  <array><string>${group}</string></array>
</dict>
</plist>
`;

const withGroup = (current, group) => ({ ...current, [groupKey]: [...new Set([...(current?.[groupKey] ?? []), group])] });

/** Tells EAS which targets to sign. It reads the config before the native project exists. */
function declareExtension(config, bundleIdentifier, group) {
  const { eas } = config.extra ?? {};
  const experimental = eas?.build?.experimental;
  const others = (experimental?.ios?.appExtensions ?? []).filter(({ targetName }) => targetName !== target);
  const appExtensions = [...others, { targetName: target, bundleIdentifier, entitlements: withGroup({}, group) }];
  config.extra = { ...config.extra, eas: { ...eas, build: { ...eas?.build, experimental: { ...experimental, ios: { ...experimental?.ios, appExtensions } } } } };
  config.ios.entitlements = withGroup(config.ios.entitlements, group);
}

/** The extension compiles `WidgetFiles.swift` too, so both sides agree on the format. */
async function swiftFiles(projectRoot) {
  const folder = path.join(projectRoot, moduleFolder, 'ios-extension');
  const own = (await fs.readdir(folder)).filter(name => name.endsWith('.swift')).sort();
  return [...own.map(name => path.join(folder, name)), path.join(projectRoot, moduleFolder, 'ios', 'WidgetFiles.swift')];
}

function addTarget(project, { files, bundleIdentifier, version, build }) {
  if (project.pbxTargetByName(target) || project.pbxTargetByName(`"${target}"`)) return;
  const { objects } = project.hash.project;
  // Without these sections the app would not wait for the extension to be built.
  objects.PBXTargetDependency ??= {};
  objects.PBXContainerItemProxy ??= {};
  const added = project.addTarget(target, 'app_extension', target, bundleIdentifier);
  const { uuid } = project.addPbxGroup([...files, 'Info.plist', `${target}.entitlements`], target, target);
  project.addToPbxGroup(uuid, project.getFirstProject().firstProject.mainGroup);
  project.addBuildPhase(files, 'PBXSourcesBuildPhase', 'Sources', added.uuid);
  project.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', added.uuid);
  project.addBuildPhase([], 'PBXResourcesBuildPhase', 'Resources', added.uuid);
  const list = project.pbxXCConfigurationList()[added.pbxNativeTarget.buildConfigurationList];
  const configurations = project.pbxXCBuildConfigurationSection();
  for (const { value } of list.buildConfigurations) {
    const { name, buildSettings } = configurations[value];
    Object.assign(buildSettings, {
      APPLICATION_EXTENSION_API_ONLY: 'YES',
      CODE_SIGN_ENTITLEMENTS: `"${target}/${target}.entitlements"`,
      CODE_SIGN_STYLE: 'Automatic',
      CURRENT_PROJECT_VERSION: `"${build}"`,
      GENERATE_INFOPLIST_FILE: 'NO',
      INFOPLIST_FILE: `"${target}/Info.plist"`,
      IPHONEOS_DEPLOYMENT_TARGET: minimumTarget,
      MARKETING_VERSION: `"${version}"`,
      SWIFT_OPTIMIZATION_LEVEL: name === 'Debug' ? '"-Onone"' : '"-O"',
      SWIFT_VERSION: '5.0',
      TARGETED_DEVICE_FAMILY: '"1,2"',
    });
  }
}

/** The iOS module is outside the folders Expo searches, so builds without the widget never compile it. */
function linkModule(podfile) {
  const call = /^([ \t]*)use_expo_modules!(?:\(searchPaths: \[[^\n]*granea-widget[^\n]*\]\))?[ \t]*$/m;
  if (!call.test(podfile)) throw new Error('with-photo-widget: use_expo_modules! was not found in the Podfile.');
  return podfile.replace(call, `$1use_expo_modules!(searchPaths: [File.expand_path('../modules/granea-widget/ios', __dir__)])`);
}

module.exports = function withPhotoWidget(config) {
  if (process.env[flag] !== '1') return config;
  const app = config.ios.bundleIdentifier;
  const bundleIdentifier = app + '.widget';
  const group = 'group.' + app;
  declareExtension(config, bundleIdentifier, group);
  withInfoPlist(config, mod => {
    mod.modResults[infoKey] = group;
    return mod;
  });
  withPodfile(config, mod => {
    mod.modResults.contents = linkModule(mod.modResults.contents);
    return mod;
  });
  withDangerousMod(config, ['ios', async mod => {
    const folder = path.join(mod.modRequest.platformProjectRoot, target);
    await fs.mkdir(folder, { recursive: true });
    for (const file of await swiftFiles(mod.modRequest.projectRoot)) await fs.copyFile(file, path.join(folder, path.basename(file)));
    await fs.writeFile(path.join(folder, 'Info.plist'), infoPlist(group));
    await fs.writeFile(path.join(folder, `${target}.entitlements`), entitlements(group));
    return mod;
  }]);
  return withXcodeProject(config, async mod => {
    const files = (await swiftFiles(mod.modRequest.projectRoot)).map(file => path.basename(file));
    addTarget(mod.modResults, { files, bundleIdentifier, version: mod.version ?? '1.0', build: mod.ios?.buildNumber ?? '1' });
    return mod;
  });
};
