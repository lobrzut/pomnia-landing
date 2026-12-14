# Releasing the site downloads

The site does not point buttons at GitHub's "latest download" URL with a
version inside the filename. That address 404s as soon as Latest no longer
has that exact file.

Buttons use short paths (`/dl/windows-setup`, `/dl/mini-windows`, …). Cloudflare
Pages reads `_redirects` and sends those paths to a tag URL such as:

`https://github.com/lobrzut/pomnia/releases/download/v0.1.91/PomniaMini-0.1.91.zip`

That tag URL keeps working after a newer release exists. To make the buttons
serve the new release, edit **only** `_redirects`: change the tag and the
filenames to assets that are actually on that release, then run:

```bash
node scripts/check-links.mjs
```

It HEADs every `github.com/lobrzut/pomnia/releases/.../download/` URL in the
repo, including `_redirects`, and fails on 404.

There is no `/dl/mini-linux` rule. v0.1.91 has no Pomnia Mini AppImage. The
pages say that build is coming in the next release (PL: wkrótce). Add the
redirect only after the file is on a published release.

Assets on v0.1.91 (Latest as of 2026-12-14):

- `Pomnia-0.1.91-setup.exe`
- `Pomnia-0.1.91-arm64.dmg`
- `Pomnia-0.1.91-x64.dmg`
- `Pomnia-0.1.91.AppImage`
- `Pomnia-0.1.91.deb`
- `PomniaMini-0.1.91.zip`
- `pomnia-brain-core-0.1.91-linux-x64.tar.gz`

Plus their `.sha256` files, blockmaps, and the `latest.yml` / `latest-linux.yml`
update manifests. Not present: `PomniaMini-win-x64.zip`, `PomniaMini-linux-x64.AppImage`.
