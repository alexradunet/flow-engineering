# Mage, as a flake for NixOS and Nix users.
#
#   packages.default     the skill folder, below share/agent-skills/mage
#   overlays.default     adds `pkgs.mage-engineering`
#   checks.default       the tests, and the packaged script prints its help
#
# Without Nix, copy the folder .agents/skills/mage (README.md).
{
  description = "mage: one task, one branch, one pull request";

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

      # Mage is a skill, not a command. The package is the folder that a user copies or links into a
      # repository as .agents/skills/mage. The agent of a session runs its script with node.
      package =
        { runCommand }:
        runCommand "mage-skill" { } ''
          mkdir -p $out/share/agent-skills
          cp -r ${./.agents/skills/mage} $out/share/agent-skills/mage
        '';
    in
    {
      overlays.default = final: _prev: { mage-engineering = final.callPackage package { }; };

      packages = forAll (pkgs: {
        default = pkgs.callPackage package { };
      });

      checks = forAll (pkgs: {
        default =
          pkgs.runCommand "mage-tests"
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
              node --test tests/mage.test.mjs
              script=${self.packages.${pkgs.system}.default}/share/agent-skills/mage/scripts/mage.mjs
              node $script | grep -q 'one task = one branch = one pull request'
              node $script --version | grep -q '^mage [0-9]'
              touch $out
            '';
      });
    };
}
