# Trimo workflow reference

This directory contains all 16 workflows copied from Trimo. GitHub Actions loads the Granea workflows in [../workflows](../workflows).

| Granea workflow | Role |
| --- | --- |
| Quality | Run the workspace type check and tests |
| Native configuration | Generate each native project and export its JavaScript bundle |
| PR Size | Apply PR size labels |
| Mobile release build | Build signed Android and iOS binaries with Expo Application Services |
| Submit mobile build | Send an identified Android build to Google Play internal testing or an iOS build to TestFlight |

Trimo's web, landing site, MCP, graphics, benchmarks, device E2E and OTA workflows require projects, tests, scripts or Expo Updates configuration specific to Trimo.
