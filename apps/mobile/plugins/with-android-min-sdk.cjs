const { withGradleProperties } = require('expo/config-plugins');

module.exports = config => withGradleProperties(config, mod => {
  const key = 'android.minSdkVersion';
  mod.modResults = mod.modResults.filter(entry => entry.type !== 'property' || entry.key !== key);
  mod.modResults.push({ type: 'property', key, value: '28' });
  return mod;
});
