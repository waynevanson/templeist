{
  description = "templeist dev environment";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs =
    { nixpkgs, ... }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
      ];
      forAllSystems = nixpkgs.lib.genAttrs systems;

      # Chromium + chromium-headless-shell only; omit Firefox/WebKit/ffmpeg.
      chromiumBrowsers =
        pkgs:
        pkgs.playwright-driver.selectBrowsers {
          withFirefox = false;
          withWebkit = false;
          withFfmpeg = false;
        };
    in
    {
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
            shellHook = ''
              echo "templeist: node $(node --version) · pnpm $(pnpm --version)"
              echo "playwright browsers: $PLAYWRIGHT_BROWSERS_PATH"
            '';
          };
        }
      );
    };
}
