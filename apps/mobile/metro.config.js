// Configuración de Metro (el empaquetador de la app).
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// three.js trae dos versiones: la de Node (three.cjs, usa process.emitWarning, que no
// existe en el celular) y la de módulos. react-three-fiber/native pide la de Node con
// require(); aquí todos usan la de módulos, y así además hay una sola copia de three.
const threeModule = path.join(path.dirname(require.resolve('three')), 'three.module.js');
const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'three') return { type: 'sourceFile', filePath: threeModule };
  return (resolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
