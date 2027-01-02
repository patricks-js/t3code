# What must survive a merge

Every place where P3 Code reaches into T3 Code's own files. `node p3/verify.mjs` fails when a file no
longer contains its marker, when a listed test is gone, or when this table loses rows.

When a merge conflicts on one of these files, take T3 Code's version and put the marked line back in.
Our line is a hook; the behavior lives in a `p3/` folder, which T3 Code never touches. A new hook needs
a new row in the same commit, and `MINIMUM_ROWS` in `verify.mjs` raised with it.

| Customization                               | Layer          | File                                                  | Marker                                        | Test                                                   |
| ------------------------------------------- | -------------- | ----------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------ |
| Build-time plugin: CSS, overrides, title    | vite           | `apps/web/vite.config.ts`                             | `p3VitePlugin(),`                             |                                                        |
| Plugin stylesheet                           | vite           | `p3/vite-plugin.ts`                                   | `import "./p3/p3.css"`                        |                                                        |
| P3 wordmark instead of T3's                 | vite           | `p3/vite-plugin.ts`                                   | `components/T3Wordmark.tsx`                   |                                                        |
| Own translations over the official ones     | web-i18n       | `apps/web/src/i18n/initializeI18n.ts`                 | `loadP3Translations(locale)`                  |                                                        |
| Own texts stay out of the official catalog  | web-i18n       | `apps/web/gt.config.json`                             | `"!src/p3/**"`                                |                                                        |
| Own catalog generated with the official one | web-i18n       | `apps/web/package.json`                               | `gt.p3.config.json`                           |                                                        |
| App name in the browser                     | identity       | `apps/web/src/branding.ts`                            | `?? P3_APP_NAME`                              |                                                        |
| Release notice in the sidebar               | web            | `apps/web/src/components/sidebar/SidebarChrome.tsx`   | `<P3ReleaseBanner />`                         | `apps/web/src/p3/release/release.logic.test.ts`        |
| Publish button in Settings                  | web            | `apps/web/src/components/settings/SettingsPanels.tsx` | `<P3ReleaseSettingsRow />`                    |                                                        |
| RPC method names                            | contracts      | `packages/contracts/src/rpc.ts`                       | `...P3_WS_METHODS`                            | `apps/server/src/p3/rpcPolicy.test.ts`                 |
| RPC definitions                             | contracts      | `packages/contracts/src/rpc.ts`                       | `...P3_RPCS`                                  | `apps/server/src/p3/rpcPolicy.test.ts`                 |
| Scopes clients check                        | contracts      | `packages/contracts/src/clientRpcPermissions.ts`      | `...P3_CLIENT_GUARDED_RPC_SCOPES`             | `apps/server/src/p3/rpcPolicy.test.ts`                 |
| Package exports: contracts                  | contracts      | `packages/contracts/package.json`                     | `"./p3/*"`                                    |                                                        |
| Package exports: shared                     | shared         | `packages/shared/package.json`                        | `"./p3/*"`                                    |                                                        |
| Package exports: client runtime             | client-runtime | `packages/client-runtime/package.json`                | `"./p3/*"`                                    |                                                        |
| Scopes the server requires                  | server         | `apps/server/src/auth/RpcAuthorization.ts`            | `...P3_RPC_REQUIRED_SCOPES`                   | `apps/server/src/p3/rpcPolicy.test.ts`                 |
| RPC telemetry                               | server         | `apps/server/src/observability/RpcInstrumentation.ts` | `...P3_RPC_TELEMETRY`                         |                                                        |
| RPC handlers                                | server         | `apps/server/src/ws.ts`                               | `...(yield* createP3RpcHandlers)`             | `apps/server/src/p3/rpcPolicy.test.ts`                 |
| Server services                             | server         | `apps/server/src/server.ts`                           | `P3ServerLive,`                               | `apps/server/src/p3/release/P3ReleaseService.test.ts`  |
| Home `~/.p3-code`: server                   | identity       | `apps/server/src/os-jank.ts`                          | `P3_HOME_DIRECTORY_NAME)`                     |                                                        |
| Home `~/.p3-code`: browser setup            | identity       | `apps/server/src/cli/browser.ts`                      | `path.join(home, P3_HOME_DIRECTORY_NAME)`     |                                                        |
| Home `~/.p3-code`: desktop                  | identity       | `apps/desktop/src/app/DesktopStatePaths.ts`           | `input.homeDirectory, P3_HOME_DIRECTORY_NAME` | `apps/desktop/src/app/DesktopEnvironment.test.ts`      |
| Home `~/.p3-code`: managed policy           | identity       | `packages/shared/src/managedPolicyFile.ts`            | `P3_HOME_DIRECTORY_NAME,`                     | `packages/shared/src/managedPolicyFile.test.ts`        |
| Home `~/.p3-code`: dev keys                 | identity       | `apps/web/vite/desktopFrontend.ts`                    | `P3_HOME_DIRECTORY_NAME, "frontend-keys"`     |                                                        |
| Dev server never uses a live home           | identity       | `scripts/dev-runner.ts`                               | `[P3_HOME_DIRECTORY_NAME, ".t3"]`             | `scripts/dev-runner.test.ts`                           |
| Live database guard: seeding                | identity       | `apps/server/scripts/migrate-dev-db.ts`               | `NodeOS.homedir(), P3_HOME_DIRECTORY_NAME`    |                                                        |
| Live database guard: SQL script             | identity       | `apps/server/scripts/t3-sqlite-state.ts`              | `NodeOS.homedir(), P3_HOME_DIRECTORY_NAME`    |                                                        |
| App name and id on the desktop              | identity       | `apps/desktop/src/app/DesktopEnvironment.ts`          | `const APP_BASE_NAME = P3_APP_NAME`           | `apps/desktop/src/app/DesktopAppIdentity.test.ts`      |
| Own Electron profile and instance lock      | identity       | `apps/desktop/src/app/DesktopUserData.ts`             | `current: P3_ELECTRON_PROFILE_NAME,`          | `apps/desktop/src/app/DesktopUserData.test.ts`         |
| Own Linux desktop entry                     | identity       | `apps/desktop/src/app/DesktopEarlyElectronStartup.ts` | `P3_APP_ID}`                                  | `apps/desktop/src/app/DesktopPreReadyPlatform.test.ts` |
| SSH machines get T3 Code's own server       | desktop        | `apps/desktop/src/ssh/DesktopSshEnvironment.ts`       | `upstreamVersionOf(environment.appVersion)`   | `packages/shared/src/p3/version.test.ts`               |
| Artifact name the updater replaces in place | packaging      | `scripts/build-desktop-artifact.ts`                   | `"P3-Code-${arch}.${ext}"`                    |                                                        |
| Executable and update cache name            | packaging      | `scripts/build-desktop-artifact.ts`                   | `name: P3_PACKAGE_NAME,`                      |                                                        |
| Window matches its Linux launcher           | packaging      | `scripts/build-desktop-artifact.ts`                   | `StartupWMClass: P3_APP_ID`                   |                                                        |
| Linux app icon                              | packaging      | `scripts/lib/brand-assets.ts`                         | `p3/assets/icon-1024.png`                     |                                                        |
| Web icons                                   | packaging      | `scripts/lib/brand-assets.ts`                         | `p3/assets/favicon.ico`                       |                                                        |
| Pointer for agents                          | docs           | `AGENTS.md`                                           | `p3/AGENTS.md`                                |                                                        |
| Sync with T3 Code                           | ci             | `.github/workflows/p3-sync-and-release.yml`           | `p3/ci/sync.mjs prepare`                      | `p3/ci/sync.test.mjs`                                  |
| Linux release                               | ci             | `.github/workflows/p3-release.yml`                    | `dist:desktop:artifact`                       |                                                        |
