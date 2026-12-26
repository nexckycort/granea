const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const resolve = config.resolver.resolveRequest;
const source = path.join(__dirname, 'src') + path.sep;
const icons = path.join(__dirname, 'lucide-icons.js');

// Keep the full Lucide API available to dependencies and TypeScript.
config.resolver.resolveRequest = (context, name, platform) => {
  if (name === 'lucide-react-native' && context.originModulePath.startsWith(source)) {
    return { type: 'sourceFile', filePath: icons };
  }
  return (resolve ?? context.resolveRequest)(context, name, platform);
};

module.exports = config;
