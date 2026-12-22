# Instances

Adds managed DSH profiles that can be opened in the browser or as separate DeepSeek Harness windows on macOS. Each profile keeps its own workspaces, sessions, and plugins. Only model settings can be shared.

## Install

The repository root is the local DSH bundle. Clone it, then open **Plugins → Add plugin** in DSH and choose this directory. The package is private and is not published to npm.

```sh
git clone https://github.com/k0923/dsh-profiles.git
```

Alternatively, skip cloning: open **Plugins → Add plugin** in DSH and enter this Git address:

```text
github:k0923/dsh-profiles
```

## Open and stop

While a managed profile is not running, its row always offers two direct choices: **Open in browser** and **Open in Mac app**. Only a running profile has **Open** and **Stop**.

- **Open in browser:** starts or reuses the profile's DSH Web Host and opens it in a new browser page. In a desktop window the new page is handed to the default browser.
- **Open in Mac app:** launches the installed DeepSeek Harness application with that profile's `DSH_HOME` and a separate Electron `userData` directory. The installed `.app` is not copied, renamed, or re-signed.
- **Open:** opens the running profile again using its current mode. Browser mode creates a new page; Mac app mode focuses the existing window.
- **Stop:** stops the browser Host or asks the specific Mac app instance to quit normally through macOS, so its window closes without a renderer-crash dialog. If the app is waiting for its own quit confirmation, confirm there and try again. **The profile of the current window cannot be stopped**: its Stop button is disabled and the Host rejects the request as well.

A profile can run in only one mode at a time. Stop the current instance before changing its opening mode. Stop targets only the recorded instance after checking its process and arguments; stopping another profile does not interrupt work in the current window.

The default environment has the same controls as a managed profile. When stopped, its row offers **Open in browser** and **Open Mac app**; when running, it offers **Open** and **Stop** and reports whether the browser Host or the Mac app is running. Reopening it uses the original default data directory and remembers the last opening mode, without adding it to the managed-profile registry. A stale or closed process is never reported as running.

Mac app instances require macOS and an installed DeepSeek Harness application, found from the running app, `/Applications`, `~/Applications`, or the optional `desktopAppPath` setting.

Compatibility behavior:

- On macOS without the application, **Open in Mac app** remains visible but is disabled with a missing-app explanation; **Open in browser** stays available.
- On non-macOS, the Mac app entry is not shown.
- If a Mac app is already running but its installation can no longer be found, **Stop** still works and **Open** is disabled with the reason.

Inside a managed profile, the sidebar brand text shows that profile's display name while the application mark stays in place. The default environment keeps the official brand.

## Model sharing

Open **Settings → Instances**. Sharing controls are shown inside a managed profile; the default environment can still manage profiles and the shared model setting.

- **Model settings:** shares provider configuration and the default model. Turning sharing off keeps each profile's current effective values and stops later model-setting propagation. The shared credentials document is separate from this switch and remains shared.
- **Plugins:** each profile installs, enables, and configures its own plugins. Plugin installation and plugin configuration are not shared.
- **Workspaces and sessions:** always remain private to each profile.

Model sharing uses the existing shared patch for linked profiles. Turning it off replaces the plugin-owned home-patch symlink with a local copy so current values continue to work. For a profile reopened after sharing was re-enabled, the switcher applies shared model values through DSH's settings service and watches for later changes. A user-authored regular home patch is never replaced.

## Data and configuration

The default root is `~/.dsh-profiles`:

| Path | Contents |
| --- | --- |
| `profiles/<name>/` | the profile's complete `DSH_HOME` |
| `instances/<name>/desktop-user-data/` | Electron userData and single-instance lock for that profile's Mac app |
| `registry.json` | profile list, labels, and timestamps |
| `state.json` | running browser hosts and the default-host login link, mode 0600 |
| `desktop.json` | Mac app instances (including the default app), pending launches, and opening preferences, mode 0600 |
| `sharing.json` | whether model settings are shared |
| `shared/models.json` | JSON shadow of shared model settings |
| `shared/models.patch.yml` | generated home patch used by profiles linked to shared model settings |
| `logs/<name>.log` | browser Host startup log |
| `logs/desktop-<name>.log` | stderr from the Mac app launch |
| `logs/default-environment.log` | browser Host startup log when the closed default environment is opened again |
| `logs/desktop-default.log` | stderr from reopening the default Mac app |
| plugin config `registryRoot` | optional string overriding the root |
| `DSH_PROFILE_SWITCHER_ROOT` | environment override, lower priority than plugin config |

A new profile gets both `profiles/web` and `profiles/desktop`, with the standard bundles for each mode plus this switcher. Existing `profiles/desktop` compositions are left untouched. The managed home contains `DSH_HOME`, `DSH_PROFILE_SWITCHER_ROOT`, and `DSH_PROFILE_SWITCHER_PROFILE`; the Mac app additionally receives a per-profile `--user-data-dir`.

## Boundaries and limitations

- Only profiles created by this plugin are managed. Existing DSH profiles and the default Desktop profile are not migrated or rewritten.
- Profiles and clones run as the same OS user; workspace files can still be read by that user and its agents. **This is not a security sandbox.**
- Mac app windows share the same application identity, Dock icon, version, and updater. A copy of the `.app` per profile is not created.
- Shared model settings and the credentials document are different things. The credentials document is still the default environment's `~/.dsh/.credentials.yaml` and also contains DSH sign-in records.
- Source-installed local bundles use absolute `link:` paths, so moving this repository requires reinstalling/re-linking the bundle. Plugins are not copied between profiles.
- There is no profile deletion UI yet. Stop each running Host/app instance, then remove its registry entry, state entry, sharing references, and `profiles/<name>` directory by hand.
- Switching depends on the local DSH CLI/Desktop application. The Mac launcher uses macOS `open` so the application starts outside the current Node-mode process.

## Verification

Bun 1.4.5 manages dependencies and scripts, and the unit tests use Bun's test runner. Run these commands from the repository root:

```sh
bun install
bun run test
bun run check
bun run check:syntax
```

The optional end-to-end scripts start real DSH hosts in temporary profiles, so they still run under Node. On macOS, the launcher can also be exercised with an isolated temporary profile and userData directory; never point a smoke test at the user's own `~/.dsh` or `~/.dsh-profiles`.

```sh
DSH_DESKTOP_E2E=1 bun run test:e2e:desktop
```

This opens two visible DeepSeek Harness windows in temporary profiles, waits for their Hosts, and stops them again.
