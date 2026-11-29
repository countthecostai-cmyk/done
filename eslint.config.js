// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  { ignores: ["web-dist/*", "dist*/*", ".expo/*"] },
  {
    // Screens load their data in an effect (an async fetch, then setState);
    // that's the intended pattern here, not a cascading render.
    rules: { "react-hooks/set-state-in-effect": "off" },
  },
]);
