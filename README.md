<a href="https://wasdtornado.github.io/Jot/en.html">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/jot-en-dark.png">
    <img src="docs/brand/jot-en-light.png" width="100%" alt="Jot for macOS — A thought. Jot it down. A menu bar note with seven pages and a Saturday checklist.">
  </picture>
</a>

<p align="center">
  <a href="https://wasdtornado.github.io/Jot/en.html"><strong>Try Jot in your browser</strong></a> &nbsp; · &nbsp;
  <a href="https://wasdtornado.github.io/Jot/download-en.html"><strong>Download and install</strong></a> &nbsp; · &nbsp;
  <a href="README.zh-CN.md">简体中文</a>
</p>

## Seven notes for Mac and Windows

Press **Control + Option + Space** on Mac or **Ctrl + Alt + J** on Windows. Jot opens over the app you’re using. Write a thought, then press the shortcut again to return to your work. Notes save locally on each computer.

- **Keep your place.** Give each coloured dot a name. Switch from your shopping list to a draft and back. Each page remembers its cursor, scroll position and undo history.
- **Keep a note in sight.** Drag the window away from the menu bar to keep a checklist beside your work. Click the button next to the pin to dock it again. Hover over the menu bar icon on Mac or drag the seven dots along the screen edge on Windows.
- **Find a line you remember.** Search all seven pages or filed notes, including completed tasks. Export the current page as Markdown when you want to share or archive it elsewhere.

[Try the eleven themes](https://wasdtornado.github.io/Jot/en.html#themes) in the web editor. Demo notes disappear when you reload or switch languages. Right-click Jot in the Mac menu bar or Windows system tray and choose **Check for Updates**. Windows 0.3.1 users will need to [download](https://wasdtornado.github.io/Jot/download-en.html?platform=windows) and install a later version manually once before using in-app updates.

## Get started

The [free Mac preview](https://wasdtornado.github.io/Jot/download-en.html) runs on **macOS 14 or later** on Apple silicon and Intel Macs. Open the disk image, drag Jot into Applications and launch it from there. Look in the menu bar for Jot.

This preview hasn't been notarized by Apple. Check the [SHA-256 checksum](https://wasdtornado.github.io/Jot/downloads/SHA256SUMS.txt) and read the [installation guide](https://wasdtornado.github.io/Jot/download-en.html#installation) if macOS asks for confirmation. [Release notes](https://wasdtornado.github.io/Jot/changelog-en.html)

See the [Windows installation guide](https://wasdtornado.github.io/Jot/download-en.html?platform=windows#windows-installation) for x64 PCs and current availability. The MSI installs for the current user and requires WebView2. The preview has no Authenticode signature. Verify the source and SHA-256 checksum before installing.

### Mac shortcuts

| To do this | Use |
| --- | --- |
| Show or hide Jot | `⌃ ⌥ Space` |
| Switch pages | `⌘ 1` through `⌘ 7` |
| Start a checklist | Type `[]` then press Space |
| Toggle the current task | `⌘ Enter` or `⌘ ⇧ Enter` |
| Add a plain paragraph after a non-task block | `⌘ Enter` |
| Keep the current block and insert a line break | `⇧ Enter` |
| Nest under the previous item / move up one level | `Tab` / `⇧ Tab` |
| Plain text or headings 1–3 | `⌘ ⌥ 0` or `⌘ ⌥ 1` through `⌘ ⌥ 3` |
| Checklist, bullets, numbered list or code block | `⌘ ⌥ 4`, `⌘ ⌥ 5`, `⌘ ⌥ 6` or `⌘ ⌥ 8` |
| Choose a format | Type `/` at the start of a paragraph |
| Search notes | `⌘ F` |
| Export the current page | `⌘ ⇧ E` |

## Your notes and backups

Jot works offline without an account. There is no cloud sync. Use a full JSON backup to move notes between platforms. Back up the destination computer before restoring. It keeps up to ten recent snapshots per page, and lets you file full pages from the page header (with a 5-second undo). Use **••• → 历史与归档** to browse, restore, or delete filed pages and page snapshots, or scroll to the bottom of **Settings** to export and restore a full JSON backup covering all seven pages, page names, and filed notes. Markdown exports are for reading and sharing.

Windows sends no usage statistics. Mac release builds report usage automatically and do not offer an in-app opt-out. Local preview builds do not send usage events. Events contain a random installation ID, date, version and event type. Note text, titles, searches and file paths stay on your Mac. [Analytics details](Analytics/README.md)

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
