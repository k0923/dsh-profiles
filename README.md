# Profile switcher

Adds creatable DSH profiles to DSH: every profile has its own workspaces, sessions, and plugins, shares model settings and credentials, and you can create and switch between them from **Settings → Profiles**.

## How it works

A DSH profile by itself isolates the plugin composition only; the workspace registry, sessions, and credentials live in a shared `DSH_HOME`. This plugin defines a profile as a complete, separate `DSH_HOME` (by default under `~/.dsh-profiles/profiles/<name>/`) containing a standard DSH `web` profile plus this switcher.

- **Workspaces and sessions**: each profile has its own `storages/` and `sessions/`, so workspace lists, workspace registration, and session history are not shared.
- **Plugins**: each profile has its own `profiles/web/package.json`, `node_modules`, and `cordis.patch.yml`. Installing or enabling plugins from the Plugins page affects only that profile.
- **Shared models**: all profiles (including the default environment) share model provider configuration, the default model, and the credentials document. The shared values live in `<root>/shared/models.json`, with the generated home patch in `<root>/shared/models.patch.yml`. A managed profile's `<profile home>/cordis.patch.yml` is a symlink to that patch; its `credentials.path` points at the default environment's `.credentials.yaml`. Changes from **Settings → Models** in any profile propagate to the others.
- **Default environment**: the DSH where you installed this plugin is left untouched and shown as "Default". It is not a managed profile and its data is not moved; while it is running it also appears as a target you can switch back to.

## Usage

After installation open **Settings → Profiles**.

- **Create**: enter a name (1–32 lowercase letters, digits, `-` or `_`, starting with a letter or digit) and an optional display name, then choose **Create**. A new profile starts with the standard DSH base and Web app bundles plus only this switcher, and uses the shared model settings and credentials immediately. It does not inherit extra plugins installed in the default environment, including artifact-shelf. Add other plugins from **Plugins** when needed.
- **Switch**: choose **Switch**. When needed the host starts `dsh --profile web --port 0 --no-open` with `DSH_HOME` pointing at the profile directory, reads the URL carrying the startup token, and navigates the current page there. A browser tab navigates in place; in the desktop app the button reads **Open in browser** and the URL opens in your default browser while the desktop window stays on the current profile. The **Default** row in the list switches back to the default environment while it is running.
- **Stop**: a running profile other than the current one can be stopped; work in progress there is interrupted.
- **Counts**: "workspaces" comes from the profile's workspace registry; "bundles" comes from `dsh.profile.bundles` in its `web` profile.

## Data and configuration

The default root is `~/.dsh-profiles`:

| Path | Contents |
| --- | --- |
| `profiles/<name>/` | the profile's complete `DSH_HOME` |
| `registry.json` | profile list (name, label, timestamps) |
| `state.json` | running hosts (PID, port, token URL) and the default environment's owner login link, mode 0600 |
| `shared/models.json` | JSON shadow of shared model settings, used for change detection and sync |
| `shared/models.patch.yml` | the home patch shared by all managed profiles (model rows, default model, credentials path) |
| `logs/<name>.log` | host startup log |
| plugin config `registryRoot` | optional string overriding the root |
| `DSH_PROFILE_SWITCHER_ROOT` | environment override, lower priority than plugin config |

A new profile's `profiles/web/cordis.patch.yml` records the root; its home patch `<profile home>/cordis.patch.yml` is a symlink to the shared model patch. Managed hosts receive `DSH_HOME=<profile home>`, `DSH_PROFILE_SWITCHER_ROOT`, and `DSH_PROFILE_SWITCHER_PROFILE=<name>`.

## Boundaries and limitations

- Only profiles created by this plugin and the default environment are listed and switchable. Existing DSH profiles are not migrated and their data locations are not changed.
- Profiles run as the same OS user; workspace files remain readable on disk by that user and its agents. **This is not a security sandbox.**
- Model provider configuration, the default model, and the credentials document are shared; workspaces, sessions, plugins, and other profile settings remain isolated. The shared credentials document is the default environment's `~/.dsh/.credentials.yaml`, so DSH's own sign-in and device records in it are visible to every profile too.
- If a managed profile already has a regular home patch `cordis.patch.yml`, the plugin leaves it alone and that profile does not get model sharing. The default environment's home patch is not shared as a whole; only its model-related rows are synchronized.
- After a plugin update, existing managed profiles receive the shared home-patch link; a running host relies on HMR reload. If a model change does not take effect, stop the host and switch to it again.
- Switching does not stop the current host, so background work can continue; stopping is explicit. Hosts left behind after a browser or desktop exit can be stopped from the list or by PID in `state.json`.
- There is no UI for deleting a profile yet. To clean up by hand, first stop that profile's host from the list (skip when it is not running), then remove its entry from `registry.json` and from `hosts` in `state.json`, and finally delete `~/.dsh-profiles/profiles/<name>`.
- Switching relies on the local DSH CLI: the plugin launches a new host through the current host's install location (`profileContext.installAnchor`) and `process.execPath`.
- The default environment appears in a managed profile's list only while it is running and after **Settings → Profiles** was opened there (which records its owner login link); if it has stopped, reopen its original DSH window first. A browser switch replaces the current tab, so use the **Default** row to return, or browser Back while the default environment is still running.
