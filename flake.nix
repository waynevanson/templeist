{
  description = "templeist web app, NixOS module, and dev environment";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs =
    { self, nixpkgs, ... }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
      ];
      forAllSystems = nixpkgs.lib.genAttrs systems;
      version = (builtins.fromJSON (builtins.readFile ./package.json)).version;

      # Chromium + chromium-headless-shell only; omit Firefox/WebKit/ffmpeg.
      chromiumBrowsers =
        pkgs:
        pkgs.playwright-driver.selectBrowsers {
          withFirefox = false;
          withWebkit = false;
          withFfmpeg = false;
        };

      nixosModule = import ./nix/module.nix { inherit self; };
    in
    {
      packages = forAllSystems (
        system:
        let
          pkgs = import nixpkgs { inherit system; };
        in
        {
          templeist = pkgs.callPackage ./nix/package.nix {
            src = self;
            inherit version;
          };
          default = self.packages.${system}.templeist;
        }
      );

      nixosModules = {
        default = nixosModule;
        templeist = nixosModule;
      };

      devShells = forAllSystems (
        system:
        let
          pkgs = import nixpkgs { inherit system; };
          browsers = chromiumBrowsers pkgs;
        in
        {
          default = pkgs.mkShell {
            packages = [
              pkgs.nodejs_24
              pkgs.pnpm_12
              pkgs.git
              pkgs.direnv
              pkgs.nix-direnv
              browsers
            ];
            env = {
              PLAYWRIGHT_BROWSERS_PATH = "${browsers}";
              PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = "1";
              PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = "1";
              NIX_PLAYWRIGHT_VERSION = pkgs.playwright-driver.version;
            };
          };
        }
      );
    };
}
