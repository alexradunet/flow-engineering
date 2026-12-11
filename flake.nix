# Flow, as a flake for NixOS and Nix users.
#
#   packages.default     the skill folder, below share/agent-skills/flow
#   overlays.default     adds `pkgs.flow-engineering`
#   checks.default       the tests, and the packaged script prints its help
#
# Without Nix, copy the folder .agents/skills/flow (README.md).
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

      # Flow is a skill, not a command. The package is the folder that a user copies or links into a
      # repository as .agents/skills/flow. The agent of a session runs its script with node.
      package =
        { runCommand }:
        runCommand "flow-skill" { } ''
          mkdir -p $out/share/agent-skills
          cp -r ${./.agents/skills/flow} $out/share/agent-skills/flow
        '';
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
              script=${self.packages.${pkgs.system}.default}/share/agent-skills/flow/scripts/flow.mjs
              node $script | grep -q 'one task = one branch = one pull request'
              node $script --version | grep -q '^flow [0-9]'
              touch $out
            '';
      });
    };
}
