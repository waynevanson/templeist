{ self }:
{
  config,
  lib,
  pkgs,
  ...
}:
let
  cfg = config.services.templeist;
  system = pkgs.stdenv.hostPlatform.system;
in
{
  options.services.templeist = {
    enable = lib.mkEnableOption "templeist";

    package = lib.mkOption {
      type = lib.types.package;
      default = self.packages.${system}.templeist.override {
        inherit (cfg.features) joinMode graphView;
      };
      defaultText = lib.literalExpression "templeist.packages.\${system}.templeist.override { inherit (config.services.templeist.features) joinMode graphView; }";
      description = "The templeist package to run.";
    };

    features = {
      joinMode = lib.mkOption {
        type = lib.types.bool;
        default = false;
        description = "Enable the join mode controls for editing task dependencies.";
      };

      graphView = lib.mkOption {
        type = lib.types.bool;
        default = false;
        description = "Enable the graph view toggle and graph view.";
      };
    };

    host = lib.mkOption {
      type = lib.types.str;
      default = "127.0.0.1";
      description = "Address the Node server binds to.";
    };

    port = lib.mkOption {
      type = lib.types.port;
      default = 3000;
      description = "TCP port the Node server listens on.";
    };

    stateDirectory = lib.mkOption {
      type = lib.types.str;
      default = "templeist";
      description = "systemd StateDirectory name made available to the server.";
    };

    environment = lib.mkOption {
      type = lib.types.attrsOf lib.types.str;
      default = { };
      description = "Extra environment variables passed to the server.";
    };

    environmentFile = lib.mkOption {
      type = lib.types.nullOr lib.types.path;
      default = null;
      description = "File of environment variables (for example secrets) read by systemd.";
    };

    openFirewall = lib.mkOption {
      type = lib.types.bool;
      default = false;
      description = "Open the configured port in the firewall.";
    };
  };

  config = lib.mkIf cfg.enable {
    networking.firewall.allowedTCPPorts = lib.mkIf cfg.openFirewall [ cfg.port ];

    systemd.services.templeist = {
      description = "templeist task manager";
      wantedBy = [ "multi-user.target" ];
      after = [ "network.target" ];

      environment = {
        NODE_ENV = "production";
        HOST = cfg.host;
        PORT = toString cfg.port;
      }
      // cfg.environment;

      serviceConfig = {
        ExecStart = lib.getExe cfg.package;
        Restart = "on-failure";
        DynamicUser = true;
        StateDirectory = cfg.stateDirectory;
        EnvironmentFile = lib.optional (cfg.environmentFile != null) cfg.environmentFile;
        NoNewPrivileges = true;
        ProtectSystem = "strict";
        ProtectHome = true;
        PrivateTmp = true;
      };
    };
  };
}
