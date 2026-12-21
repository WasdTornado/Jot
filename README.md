<a href="https://wasdtornado.github.io/Jot/en.html">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/jot-en-dark.png">
    <img src="docs/brand/jot-en-light.png" width="100%" alt="Jot for macOS — A thought. Jot it down. A menu bar note with seven pages and a Saturday checklist.">
  </picture>
</a>

<p align="center">
  <a href="https://wasdtornado.github.io/Jot/en.html"><strong>Try Jot in your browser</strong></a> &nbsp; · &nbsp;
  <a href="https://wasdtornado.github.io/Jot/download-en.html"><strong>Download for Mac</strong></a> &nbsp; · &nbsp;
  <a href="README.zh-CN.md">简体中文</a>
</p>

## Seven notes in your Mac menu bar

Press **Control + Option + Space** to open Jot over the app you're using. Write down a thought, press the shortcut again and pick up where you left off. Jot saves your notes on your Mac.

- **Keep your place.** Give each coloured dot a name. Switch from your shopping list to a draft and back. Each page remembers its cursor, scroll position and undo history.
- **Keep a note in sight.** Drag the window away from the menu bar to keep a checklist beside your work. Click the four-way arrow next to the pin to dock it again.
- **Find a line you remember.** Search all seven pages or filed notes, including completed tasks. Export the current page as Markdown when you want to share or archive it elsewhere.

[Try the eleven themes](https://wasdtornado.github.io/Jot/en.html#themes) in the web editor. Demo notes disappear when you reload or switch languages. In 0.3.0, look for the handwritten J and green spark in your menu bar. Already using Jot? Right-click its icon and choose **Check for Updates** (检查更新).

## Get started

The [free 0.3.0 preview](https://wasdtornado.github.io/Jot/download-en.html) runs on **macOS 14 or later** on Apple silicon and Intel Macs. Open the disk image, drag Jot into Applications and launch it from there. Look in the menu bar for Jot.

This preview hasn't been notarized by Apple. Check the [SHA-256 checksum](https://wasdtornado.github.io/Jot/downloads/SHA256SUMS.txt) and read the [installation guide](https://wasdtornado.github.io/Jot/download-en.html#installation) if macOS asks for confirmation. [Release notes](https://github.com/WasdTornado/Jot/releases/tag/v0.3.0-preview)

| To do this | Use |
| --- | --- |
| Show or hide Jot | `⌃ ⌥ Space` |
| Switch pages | `⌘ 1` through `⌘ 7` |
| Start a checklist | Type `[]` then press Space |
| Mark a task done | `⌘ ⇧ Enter` |
| Choose a format | Type `/` at the start of a paragraph |
| Search notes | `⌘ F` |
| Export the current page | `⌘ ⇧ E` |

## Your notes and backups

Jot works offline without an account. There is no cloud sync. It keeps up to ten recent snapshots per page, and lets you file full pages from the page header (with a 5-second undo). Use **••• → 历史与归档** to browse, restore, or delete filed pages and page snapshots, or scroll to the bottom of **Settings** to export and restore a full JSON backup covering all seven pages, page names, and filed notes. Markdown exports are for reading and sharing.

Release builds report usage automatically and do not offer an in-app opt-out. Local preview builds do not send usage events. Events contain a random installation ID, date, version and event type. Note text, titles, searches and file paths stay on your Mac. [Analytics details](Analytics/README.md)

<details>
<summary>Build the app and website</summary>

Use macOS 14 or later, a full Xcode installation and Node.js 24.15 or later. Run these commands from the repository root.

```sh
npm ci --prefix Web
npm ci --prefix Assets/AppIcon
node scripts/test.mjs
node scripts/build.mjs
node scripts/build-site.mjs
```

The locally signed app is in `dist/Build.noindex/Jot.app`. Serve `dist/site` over HTTP to preview the website. The editor uses [Tiptap](https://tiptap.dev/), and app updates use [Sparkle](https://sparkle-project.org/). Builds include third-party notices.

[Website source](Website/README.md) · [App icon](Assets/AppIcon/README.md) · [中文使用与恢复指南](docs/guide.zh-CN.md)

</details>
