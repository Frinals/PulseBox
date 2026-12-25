const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Отключает проблемное разрешение пакетов, из-за которого падает сборка[reference:4]
config.resolver.unstable_enablePackageExports = false;

module.exports = config;
