# Flow, as a flake for NixOS and Nix users.
#
#   packages.default     the command `flow` (flow/flow.mjs)
#   overlays.default     adds `pkgs.flow-engineering`
#   checks.default       the tests, and the packaged command prints its help
#
# Without Nix, run the script with node (README.md).
{
  description = "flow: one task, one branch, one pull request";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs =
    { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
      ];
      forAll = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});

      package =
        {
          writeShellApplication,
          nodejs,
          gitMinimal,
        }:
        writeShellApplication {
          name = "flow";
          # The script has no dependency. It runs git, and it starts the harness commands
          # (for example `claude` or `pi`) that are on the PATH of the user.
          runtimeInputs = [
            nodejs
            gitMinimal
          ];
          text = ''exec node ${./flow/flow.mjs} "$@"'';
        };
    in
    {
      overlays.default = final: _prev: { flow-engineering = final.callPackage package { }; };

      packages = forAll (pkgs: {
        default = pkgs.callPackage package { };
      });

      checks = forAll (pkgs: {
        default =
          pkgs.runCommand "flow-tests"
            {
              nativeBuildInputs = [
                pkgs.nodejs
                pkgs.gitMinimal
              ];
            }
            ''
              cp -r ${./.} work
              chmod -R u+w work
              cd work
              export HOME=$TMPDIR
              node --version
              node --test tests/flow.test.mjs
              ${self.packages.${pkgs.system}.default}/bin/flow | grep -q 'one task = one branch = one pull request'
              ${self.packages.${pkgs.system}.default}/bin/flow --version | grep -q '^flow [0-9]'
              touch $out
            '';
      });
    };
}
