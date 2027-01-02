# P3 Code

My personal, **unofficial** fork of [T3 Code](https://github.com/pingdotgg/t3code), the open source app
for running coding agents on your own subscriptions. This project is not affiliated with, endorsed by, or
maintained by T3 Tools, Inc.

It follows T3 Code's stable releases closely and keeps its own changes small and apart from them.

## What's different

- Installs beside T3 Code, with its own data in `~/.p3-code`.
- Takes in every stable T3 Code release by itself, after checking that nothing of this fork was lost.
- Says in the app when a new version is out or a merge needs help, and publishes one from there.
- A dark P3 theme.

## Install

Linux x64 only. Download `P3-Code-x86_64.AppImage` from the
[latest release](https://github.com/patricks-js/p3code/releases/latest), then:

```bash
chmod +x P3-Code-x86_64.AppImage
./P3-Code-x86_64.AppImage
```

Keep that file name: the app updates itself in place. You also need at least one supported agent, such as
Claude Code or Codex, installed and signed in.

## More

- [How this fork works](../p3/README.md): data, releases, themes.
- [Rules for changing it](../p3/AGENTS.md) and [every point where it touches T3 Code](../p3/KEEP.md).
- [T3 Code's own README](../README.md).

## License

Code under the [MIT license](../LICENSE), Copyright (c) 2026 T3 Tools Inc. "T3 Code" is a trademark of T3
Tools, Inc., used here only to say what this is a fork of. See [TRADEMARK.md](../TRADEMARK.md).
