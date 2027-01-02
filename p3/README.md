# How P3 Code works

What this fork adds to T3 Code, and how to run, release and repair it. Rules for changing the code are in
[AGENTS.md](AGENTS.md), and every point where it touches T3 Code is in [KEEP.md](KEEP.md).

## Beside an official T3 Code

Both can be installed and open at once. P3 Code has its own name, icon, launcher entry, update feed and
data folder, `~/.p3-code`.

To bring your T3 Code history along, close both apps and copy the database once, before you first open
P3 Code. Never link the two: each app migrates its own copy.

```bash
mkdir -p ~/.p3-code/userdata
sqlite3 ~/.t3/userdata/statev2.sqlite ".backup '$HOME/.p3-code/userdata/statev2.sqlite'"
```

What the two still share:

- **`t3code://` links.** T3 Connect's sign-in depends on that scheme, so links open in whichever app
  registered it last.
- **The background service.** Both use the service name `t3code`, and only one of them can own it.
- **SSH machines.** P3 Code installs T3 Code's own server there, of the version it is based on, in the
  usual `~/.t3`. This fork publishes no server of its own, so its server features only work on the
  computer that runs the app, and updating a remote server from the app is not supported.

## Releases

| Workflow                                                            | Starts                         | Does                                                                                                          |
| ------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| [P3 sync and release](../.github/workflows/p3-sync-and-release.yml) | every 6 hours, or from the app | merges T3 Code's latest stable release into `p3`, checks it, then pushes `main`, `p3` and the new tag at once |
| [P3 release](../.github/workflows/p3-release.yml)                   | on a `v*-p3.*` tag             | builds the AppImage, opens it once, and publishes it                                                          |

Started by hand or from the app, the first one has three modes:

- `sync_and_release` merges what is new and publishes it, along with this fork's own pending commits.
- `sync_only` merges and publishes nothing.
- `release_fork` publishes `p3` as it is and leaves a new T3 Code release for later.

On its schedule it only publishes when T3 Code has a new release. Nothing reaches `p3` and no tag is made
when the merge conflicts or a check fails. The run then leaves a branch `p3-sync/vX.Y.Z`, which the app
turns into a notice with **Solve in a chat**. That branch goes away with the next release.

Pushing needs the repository secret `P3_SYNC_DEPLOY_KEY`, the private half of a deploy key with write
access.

## In the app

The sidebar says when T3 Code has a new release, when GitHub is building a version and when a merge
needs help. **Settings > About** publishes this fork's own commits. Both use the GitHub CLI of the
computer running the app, so sign in there once with `gh auth login`.

## Themes and settings

`p3/theme.sh` copies [themes](themes) into the app, and `--pull` brings back the ones edited in it.
`--settings` also fills in [the default settings](settings/settings.json) you have not set yourself.

## Folders

```
p3/                         docs, verifier, themes, icons, Vite plugin, CI scripts
apps/web/src/p3/            interface and translations
apps/server/src/p3/         server features, and userdata/p3/p3.sqlite
packages/*/src/p3/          contracts, shared helpers, client state
```
