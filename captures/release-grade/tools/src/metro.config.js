const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const c = getDefaultConfig(__dirname);
const nm = path.resolve(__dirname, '../../../node_modules');
c.watchFolders = [nm];
c.resolver.nodeModulesPaths = [nm];
module.exports = c;
