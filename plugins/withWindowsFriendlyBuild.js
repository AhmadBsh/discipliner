// Keeps the Android build working on Windows and quicker everywhere:
// - only builds for real phone processors (ARM 64-bit and 32-bit), skipping emulator ones;
// - uses CMake 3.31.6, whose ninja supports paths over 260 characters on Windows.
const { withGradleProperties, withAppBuildGradle } = require('expo/config-plugins');

const CMAKE = '3.31.6';

module.exports = function withWindowsFriendlyBuild(config) {
  config = withGradleProperties(config, (c) => {
    const props = c.modResults.filter((p) => !(p.type === 'property' && p.key === 'reactNativeArchitectures'));
    props.push({ type: 'property', key: 'reactNativeArchitectures', value: 'armeabi-v7a,arm64-v8a' });
    c.modResults = props;
    return c;
  });
  config = withAppBuildGradle(config, (c) => {
    let g = c.modResults.contents;
    if (!g.includes(`version "${CMAKE}"`)) {
      if (/externalNativeBuild\s*\{\s*cmake\s*\{/.test(g)) {
        g = g.replace(/(externalNativeBuild\s*\{\s*cmake\s*\{)/, `$1\n            version "${CMAKE}"`);
      } else {
        g = g.replace(/(\nandroid\s*\{)/, `$1\n    externalNativeBuild {\n        cmake {\n            version "${CMAKE}"\n        }\n    }`);
      }
    }
    c.modResults.contents = g;
    return c;
  });
  return config;
};
