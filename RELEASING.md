# Releasing the site downloads

The site does not point buttons at GitHub's "latest download" URL with a
version inside the filename. That address 404s as soon as Latest no longer
has that exact file.

Buttons use short paths (`/dl/windows-setup`, `/dl/mini-windows`, …). Cloudflare
Pages reads `_redirects` and sends those paths to a tag URL such as:

`https://github.com/lobrzut/pomnia/releases/download/v0.2.3/PomniaMini-0.2.3.zip`

That tag URL keeps working after a newer release exists. To make the buttons
serve the new release, edit **only** `_redirects`: change the tag and the
filenames to assets that are actually on that release, then run:

```bash
node scripts/check-links.mjs
```

It HEADs every `github.com/lobrzut/pomnia/releases/.../download/` URL in the
repo, including `_redirects`, and fails on 404.

`/dl/mini-linux` serves `PomniaMini-linux-x64.AppImage`. That filename has no
version, so the tag in the URL is what pins the file.

Assets on v0.2.3 (Latest as of 2026-12-24):

- `Pomnia-0.2.3-setup.exe`
- `Pomnia-0.2.3-arm64.dmg`
- `Pomnia-0.2.3-x64.dmg`
- `Pomnia-0.2.3.AppImage`
- `Pomnia-0.2.3.deb`
- `PomniaMini-0.2.3.zip`
- `PomniaMini-win-x64.zip`
- `PomniaMini-linux-x64.AppImage`
- `pomnia-brain-core-0.2.3-linux-x64.tar.gz`

Plus their `.sha256` files, blockmaps, and the `latest.yml` / `latest-mac.yml` /
`latest-linux.yml` update manifests. `/dl/mini-windows` uses the versioned
`PomniaMini-0.2.3.zip`; `PomniaMini-win-x64.zip` is the same Windows Mini zip
under a stable name.
