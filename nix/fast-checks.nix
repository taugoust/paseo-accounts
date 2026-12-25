{ pkgs, src }:
let
  check =
    name: command:
    pkgs.buildNpmPackage {
      pname = "paseo-accounts-${name}";
      version = "1.0.4";
      inherit src;
      nodejs = pkgs.nodejs_24;
      npmDepsHash = "sha256-aZC/l/o7iLc7jGlW10dYdwBMu7xzVVoyZuI4kIdQTJ0=";
      dontNpmBuild = true;
      buildPhase = ''
        runHook preBuild
        export HOME="$TMPDIR/home"
        mkdir -p "$HOME"
        ${command}
        runHook postBuild
      '';
      installPhase = ''
        touch "$out"
      '';
    };
in
{
  unit = check "unit-tests" "npm test -- --config vitest.fast.config.ts --maxWorkers=2";
  typecheck = check "typecheck" "npm run typecheck";
}
