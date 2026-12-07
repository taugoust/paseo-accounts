{
  pkgs,
  src,
  paseo,
}:
pkgs.buildNpmPackage {
  pname = "paseo-accounts-tests";
  version = "1.0.4";
  inherit src;
  nodejs = pkgs.nodejs_24;
  npmDepsHash = "sha256-aZC/l/o7iLc7jGlW10dYdwBMu7xzVVoyZuI4kIdQTJ0=";
  dontNpmBuild = true;
  PASEO_NIX_ROOT = "${paseo}/lib/paseo";
  PASEO_PLUGIN_COMPILER = "${paseo}/lib/paseo/packages/server/dist/server/server/plugins/compiler.js";
  PASEO_NPM_CACHE = paseo.npmDeps;
  PLAYWRIGHT_CORE = "${pkgs.playwright-driver}/lib/node_modules/playwright-core";
  CHROMIUM_BIN = "${pkgs.chromium}/bin/chromium";
  FONTCONFIG_FILE = pkgs.makeFontsConf { fontDirectories = [ pkgs.dejavu_fonts ]; };
  buildPhase = ''
    runHook preBuild
    export HOME="$TMPDIR/home"
    mkdir -p "$HOME"
    npm test -- --maxWorkers=2
    node --experimental-strip-types --test test/*.test.mjs test/compiled-*.mjs
    runHook postBuild
  '';
  installPhase = ''
    touch "$out"
  '';
}
