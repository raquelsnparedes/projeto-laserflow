function loadFreshApp() {
  const appPath = require.resolve("../../src/app");
  const storePath = require.resolve("../../src/data/store");

  delete require.cache[appPath];
  delete require.cache[storePath];

  return require("../../src/app");
}

module.exports = {
  loadFreshApp
};
