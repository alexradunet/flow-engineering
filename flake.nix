# The Balaur plugin for Claude Code, as a flake for NixOS and Nix users.
#
#   packages.default              the command `engineering` (balaur.mjs), with the
#                                 marketplace folder as `passthru.marketplace`
#   overlays.default              adds `pkgs.engineering`
#   checks.default                `npm test`, and the packaged command gives the context
#
# Without Nix, add the repository as a Claude Code marketplace instead (README.md).
{
  description = "balaur: an engineering workflow plugin for Claude Code";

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
          lib,
          writeShellApplication,
          nodejs,
          gitMinimal,
        }:
        let
          root = ./.;
          # Only the files that Claude Code loads. The store path changes when one of them
          # changes, and not with a test, a doc or a new node version.
          marketplace = lib.fileset.toSource {
            inherit root;
            fileset = lib.fileset.unions [
              (root + "/.claude-plugin")
              (root + "/plugins")
            ];
          };
        in
        writeShellApplication {
          name = "engineering";
          # The tool runs git to find the repository and its wiki.
          runtimeInputs = [
            nodejs
            gitMinimal
          ];
          text = ''exec node ${marketplace}/plugins/balaur/scripts/balaur.mjs "$@"'';
          passthru = { inherit marketplace; };
        };
    in
    {
      overlays.default = final: _prev: { engineering = final.callPackage package { }; };

      packages = forAll (pkgs: {
        default = pkgs.callPackage package { };
      });

      checks = forAll (pkgs: {
        # The tests, in a copy that is a git repository (7 tests need one at the tree root).
        default =
          pkgs.runCommand "engineering-tests"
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
              export npm_config_update_notifier=false
              git init -q .
              node --version
              npm test
              # The package holds only the files that Claude Code loads. A file that the
              # plugin reads and the package leaves out passes the tests above and fails here.
              ${self.packages.${pkgs.system}.default}/bin/engineering context --cwd . | grep -q 'End of Balaur context'
              touch $out
            '';
      });
    };
}
