{
  description = "Paseo account management plugin";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixpkgs-unstable";
    treefmt-nix = {
      url = "github:numtide/treefmt-nix";
      inputs.nixpkgs.follows = "nixpkgs";
    };
    paseo = {
      url = "github:taugoust/paseo/pi-integration";
      inputs.nixpkgs.follows = "nixpkgs";
    };
  };

  outputs =
    {
      self,
      nixpkgs,
      treefmt-nix,
      paseo,
    }:
    let
      forAllSystems = nixpkgs.lib.genAttrs [
        "x86_64-linux"
        "aarch64-linux"
        "aarch64-darwin"
      ];
      treefmtFor = system: treefmt-nix.lib.evalModule nixpkgs.legacyPackages.${system} ./nix/treefmt.nix;
    in
    {
      formatter = forAllSystems (system: (treefmtFor system).config.build.wrapper);
      checks = forAllSystems (
        system:
        {
          format = (treefmtFor system).config.build.check self;
        }
        // nixpkgs.lib.optionalAttrs (nixpkgs.lib.hasSuffix "-linux" system) (
          import ./nix/fast-checks.nix {
            pkgs = nixpkgs.legacyPackages.${system};
            src = self;
          }
        )
      );
      releaseChecks = forAllSystems (
        system:
        nixpkgs.lib.optionalAttrs (nixpkgs.lib.hasSuffix "-linux" system) {
          tests = import ./nix/tests.nix {
            pkgs = nixpkgs.legacyPackages.${system};
            src = self;
            paseo = paseo.packages.${system}.default;
          };
        }
      );
    };
}
