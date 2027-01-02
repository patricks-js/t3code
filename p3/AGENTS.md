# Working on P3 Code

P3 Code is a personal, unofficial fork of T3 Code. It has to take in every upstream release with as few
conflicts as possible, so where code lives matters as much as what it does. The rules in the root
[AGENTS.md](../AGENTS.md) still apply, except where this file says otherwise.

## Branches and versions

- `p3` is the default branch and the only one to work on, directly or through short branches. `main`
  mirrors T3 Code's latest stable release and only the sync workflow moves it, so `main...p3` is exactly
  this fork.
- Releases are `v<T3 Code version>-p3.<revision>`. The workflows create the tags. Never edit `version`
  in a `package.json`, never push a tag by hand, and never put `[skip ci]` in a commit on `p3`.
- Never push to `upstream`, and never open an issue or a pull request there from this repository.

## Pick the lowest layer that works

| Layer                                                                    | Where                                                                       | Touches upstream                       |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------- | -------------------------------------- |
| 0. Themes, default settings                                              | `p3/themes/`, `p3/settings/`                                                | nothing                                |
| 1. Build time: global CSS, package aliases, whole-component replacements | `p3/vite-plugin.ts`, `apps/web/src/p3/p3.css`                               | nothing more                           |
| 2. Web features and their texts                                          | `apps/web/src/p3/`                                                          | one import and one element             |
| 3. Server features                                                       | `apps/server/src/p3/`, `packages/{contracts,shared,client-runtime}/src/p3/` | nothing more: the registries are wired |
| 4. Desktop                                                               | `apps/desktop/src/p3/`                                                      | only when nothing else can do it       |

An upstream file gets one to three lines of ours: a hook that calls into a `p3/` folder. No fork logic
inline. Names and ids that set the app apart live in `packages/shared/src/p3/identity.ts`.

## Rules that are never bent

- **No migrations in T3 Code's database.** Its numbers would collide with the next release. Our tables go
  in `userdata/p3/p3.sqlite`, through `P3Database` and `apps/server/src/p3/persistence/Migrations.ts`.
  Small files the user can edit go beside it through `guardedStateFile.ts`.
- **No edits in `apps/*/src/i18n/translations/`.** Put texts in code under `apps/web/src/p3/`, run
  `vp run p3:i18n:generate` in `apps/web`, and translate `apps/web/src/p3/i18n/translations/`. Ours win over
  the official texts, so they can also reword one.
- **RPC methods start with `p3.`**, and each one has a scope and a telemetry entry.
- **CSS targets `data-*` attributes**, never an element's position. Our elements carry `data-p3`.
- **Every hook in an upstream file has a row in [KEEP.md](KEEP.md)**, added in the same commit.
- **The real data is `~/.p3-code` and, for an official T3 Code, `~/.t3`.** Never start a dev server on
  either and never link one to the other.

Mobile apps are not built or published by this fork. A fork feature does not need a mobile version.

## Before you push

```bash
node p3/verify.mjs          # a second: markers, guardrails, themes
vp run check:changed        # compares with main
```

## Merging a T3 Code release by hand

The workflow merges by itself and only asks for help on a conflict or a failed check. Then:

1. `git fetch origin && git worktree add ../p3code-sync -b sync/vX.Y.Z origin/p3`
2. `git fetch upstream refs/tags/vX.Y.Z:refs/tags/vX.Y.Z && git merge --no-ff vX.Y.Z`
3. Read [KEEP.md](KEEP.md). For each conflict start from T3 Code's side and put our marked line back.
4. `vp i && node p3/verify.mjs --full`
5. Show a summary of what conflicted and how it was solved. Push to `p3` only after its owner agrees.

The next run of the sync workflow, or **Sync and release** in the app, publishes the result.
