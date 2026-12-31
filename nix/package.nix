{
  lib,
  stdenv,
  fetchPnpmDeps,
  makeWrapper,
  nodejs_24,
  pnpm_12,
  pnpmConfigHook,
  src,
  version,
  joinMode ? false,
  graphView ? false,
  pname ? "templeist",
  pnpmWorkspaces ? [ "@templeist/web" ],
}:
stdenv.mkDerivation (finalAttrs: {
  inherit
    pname
    version
    src
    pnpmWorkspaces
    ;

  nativeBuildInputs = [
    nodejs_24
    pnpm_12
    pnpmConfigHook
    makeWrapper
  ];

  pnpmDeps = fetchPnpmDeps {
    inherit (finalAttrs)
      pname
      version
      src
      pnpmWorkspaces
      ;
    pnpm = pnpm_12;
    fetcherVersion = 5;
    # Build once with this placeholder and copy the reported hash here.
    hash = lib.fakeHash;
  };

  preBuild = ''
    export VITE_FEATURE_JOIN_MODE=${if joinMode then "true" else "false"}
    export VITE_FEATURE_GRAPH_VIEW=${if graphView then "true" else "false"}
  '';

  buildPhase = ''
    runHook preBuild
    pnpm --filter=@templeist/web run build
    runHook postBuild
  '';

  installPhase = ''
    runHook preInstall
    if [ ! -f apps/web/dist/server/node.js ]; then
      echo "warning: apps/web/dist/server/node.js was not produced; the packaged service will not start until the app builds in Solid start mode with serverFunctions enabled." >&2
    fi
    mkdir -p $out/share/templeist
    cp -r apps/web/dist $out/share/templeist/dist
    runHook postInstall
  '';

  postInstall = ''
    mkdir -p $out/bin
    makeWrapper ${nodejs_24}/bin/node $out/bin/templeist \
      --add-flags "$out/share/templeist/dist/server/node.js"
  '';

  meta = {
    description = "Local-first task manager with dependency-graph sequencing";
    mainProgram = "templeist";
    platforms = lib.platforms.linux;
  };
})
