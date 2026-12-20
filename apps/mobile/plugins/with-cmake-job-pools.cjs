const { withProjectBuildGradle } = require('expo/config-plugins');

const jobPools = [
  '',
  'subprojects { project ->',
  "  ['com.android.application', 'com.android.library'].each { pluginId ->",
  '    project.plugins.withId(pluginId) {',
  "      def jobs = System.getProperty('granea.cmakeJobs')",
  '      if (jobs) project.android.defaultConfig.externalNativeBuild.cmake.arguments(',
  '        "-DCMAKE_JOB_POOLS=compile=$jobs;link=1",',
  "        '-DCMAKE_JOB_POOL_COMPILE=compile',",
  "        '-DCMAKE_JOB_POOL_LINK=link'",
  '      )',
  '    }',
  '  }',
  '}',
  '',
].join('\n');

module.exports = config => withProjectBuildGradle(config, mod => {
  if (!mod.modResults.contents.includes('granea.cmakeJobs')) {
    mod.modResults.contents += jobPools;
  }
  return mod;
});
