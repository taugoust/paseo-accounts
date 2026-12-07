{
  projectRootFile = "flake.nix";
  programs.prettier.enable = true;
  programs.nixfmt.enable = true;
  programs.shellcheck.enable = true;
  settings.global.excludes = [
    ".dev/**"
    "node_modules/**"
    "result*"
  ];
}
