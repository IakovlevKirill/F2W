<img src="docs/icon.png" width="82" align="right" alt="F2W">

# F2W · Free to Watch

**[Download](https://github.com/IakovlevKirill/F2W/releases/latest) · [Инструкция на русском](README.ru.md) · [Report a problem](https://github.com/IakovlevKirill/F2W/issues)**

I built this before a flight. I wanted to pick a season and a dub at home, open my laptop on the plane and keep watching where I left off. F2W is a small desktop video finder, download checker and offline player. I use it on my Mac and put it here for friends. Enjoy!

## Download 0.8.3

| System | File | How to run |
| --- | --- | --- |
| Windows 10/11 x64 | [Setup EXE](https://github.com/IakovlevKirill/F2W/releases/download/v0.8.3/F2W-0.8.3-Windows-x64-Setup.exe) | Pick an installer language and follow the wizard |
| Windows 10/11 x64 | [Portable ZIP](https://github.com/IakovlevKirill/F2W/releases/download/v0.8.3/F2W-0.8.3-Windows-x64.zip) | Extract the whole folder to a writable location and open `F2W.exe` |
| macOS 14+ · Apple Silicon and Intel | [Universal DMG](https://github.com/IakovlevKirill/F2W/releases/download/v0.8.3/F2W-0.8.3-macOS-Universal.dmg) | Open the image and double-click `Install.command` |

[SHA-256 checksums](https://github.com/IakovlevKirill/F2W/releases/download/v0.8.3/SHA256SUMS.txt) · [Release notes](RELEASE.md) · [Third-party tools](THIRD_PARTY.md) · [MIT](LICENSE)

Allow an internet connection for initial tool setup and new downloads. **Saved videos play offline.** The app includes Node.js. Video tools and antivirus definitions are installed separately. No browser, account or local web server is required.

![Home on Windows](docs/windows-home-ru.png)

## Storage

| Windows | macOS |
| --- | --- |
| [![Windows library and episode sizes](docs/windows-en.png)](docs/windows-en.png) | [![Mac library and quota](docs/macOS-en.png)](docs/macOS-en.png) |

The two screenshots show the same fictional library. Click either to enlarge it.

## Get ready for a flight

1. **Set up file checks.** On Windows, open **Settings → Set up validation** and confirm the download of FFmpeg, ClamAV and virus definitions. On Mac, accept the optional tools step during installation or use **Settings → Install tools**. See the platform notes below.
2. **Choose a language.** Settings supports English, Russian, French, German and Simplified Chinese. Try a title in the original language if a translation brings up the wrong show. Some catalogue and error text stays in the source language.
3. **Search for a title** and open its seasons. Pick a voice and resolution. Download an episode or all missing episodes in that version. F2W tries matching sources automatically. A catalogue listing alone does not guarantee a downloadable copy.
4. **Watch Downloads** until processing finishes. Closing F2W discards the pending queue. Open the saved file in **Library** and test a few seconds with Wi-Fi off before packing.
5. For a file already on your computer, use **Import video**. F2W accepts MOV, MP4, M4V and MKV up to 1 GiB. It keeps the original in place and stores a checked copy.

Click a title in Storage to expand its seasons and episodes. Press **Ctrl+F** to search and **Ctrl+O** to import on Windows, or **⌘F** and **⌘O** on Mac.

## Playback

Click the F2W logo in the sidebar to return Home. Click anywhere on a saved series or episode row. Click the Home banner to start or resume playback. Use Back to return to the episode list with the current episode highlighted. Click **Episodes** above the timeline or press **E** to see all downloaded episodes of the current show by season. You can jump to any of them in full screen. Press **Esc** to close the list first.

**Continue watching** on Home opens the last unfinished video. Each file keeps its own position. Autoplay follows consecutive episodes of the same season, voice and quality. It stops at gaps.

Open the player settings to toggle autoplay, change speed from 0.5× to 2×, or choose another saved version or embedded audio track when available. Windows uses system codecs. To switch embedded audio on Windows, finish active downloads first. F2W uses FFmpeg and space within the library limit to prepare a temporary copy with the selected track. It keeps the original and does not re-encode the video.

**Skip intro and credits** buttons use timers. They appear in the first and last 90 seconds of long videos by default. For a 40-second prologue and an 85-second opening, set start to `40` and length to `85`. Skip will jump to 2:05. Enter the credits length in seconds from the end. Set either length to `0` to disable its button. Times are saved per season or standalone video. There is no automatic scene detection.

| Keys | Action |
| --- | --- |
| Space | Play or pause |
| ← / → | Seek 10 seconds |
| ↑ / ↓ · M | Volume · toggle mute |
| F · Esc | Full screen · exit full screen or leave player |
| E | Show or hide the episode list |
| P / N | Previous or next episode in the same season, audio version and resolution |
| S | Skip while the button is visible |

## System proxy

Desktop builds consult your system proxy for each site when searching, loading posters, downloading and updating. HTTP CONNECT and SOCKS5 without credentials are supported. System exclusions still apply. After a connection failure, timeout or select server errors, F2W tries the other available route once. A successful direct route is preferred for that site for 90 seconds.

**Direct retries may expose your IP to the site.** They are enabled by default. Turn off **Settings → Network → Retry without proxy on failure** to prevent fallback around a configured proxy. F2W does not toggle a VPN tunnel or change the network settings of Homebrew or freshclam.

## Updates from GitHub

**Upgrading from 0.6.0?** Install this release once by hand. Quit F2W. Run Setup over the existing installation, or copy the extracted portable folder’s contents over the old files while keeping `F2W Data`. On Mac run the new DMG’s `Install.command`.

From 0.7.0 onward F2W checks GitHub for the latest stable release in the background at launch. **Update** downloads the matching package, checks its size and SHA-256 against GitHub metadata, installs it and restarts F2W. **Later** defers until the next launch. **Don’t show again** disables startup checks. **Settings → Updates** lets you turn them back on or check manually.

Finish playback and finish or cancel queued jobs before updating. The install folder must be writable. Portable builds keep their profile and media folder. Offline playback still works without access to GitHub. The check relies on the F2W repository on GitHub and does not provide an independent publisher signature.

## Installation and permissions

**Mac.** Open the DMG, run `Install.command` and type **y** at the first prompt. The installer copies F2W to `~/Applications`. The second prompt offers to install FFmpeg and ClamAV via [Homebrew](https://brew.sh/) and download definitions. If Homebrew is missing, install it first and retry from Settings. The app targets macOS 14 or newer. Homebrew support varies with OS and processor, particularly on older Intel Macs. Its packages may require Command Line Tools. Quit F2W before updating.

**Windows.** Use Windows 10 version 1809 or later, x64, with .NET Framework 4.8 and H.264/AAC playback support. Setup installs to the current user profile. The portable ZIP needs write access beside the executable. Settings downloads the Windows tools from their publishers, verifies SHA-256 and extracts them using Windows PowerShell and .NET. Run the same setup action to update definitions.

Windows binaries are unsigned. The Mac app is ad hoc signed without Apple notarization. Your system may warn before launching. Check the linked SHA-256 list and the origin of the package before opening it. [Apple’s guide to opening downloaded apps](https://support.apple.com/en-us/102445).

F2W runs as the current user. Select individual files in the system picker or grant access to the folder where you want the library. It does not need Full Disk Access. Searching sends queries to third-party catalogues and sometimes Wikidata for translations. The app fetches posters and media from providers. Imported videos are checked locally. There is no analytics service or cloud sync.

## Storage, moving and cleanup

The default **30 GB** limit covers saved videos, descriptions, temporary files, posters and antivirus databases. This is a logical disk limit. It does not reserve space or limit RAM, external tools or unrelated processes. The pipeline needs at least 4 GiB free to start a job and space for both input and output. A paused episode starts again from the beginning when you resume.

| Location | Mac | Windows Setup |
| --- | --- | --- |
| Application | `~/Applications/F2W.app` | `%LOCALAPPDATA%\Programs\F2W` |
| Default data | `~/Library/Application Support/F2W/.data` | `%LOCALAPPDATA%\F2W\.data` |
| Playback preferences | UserDefaults | `%LOCALAPPDATA%\F2W\preferences.json` |

Portable builds keep their profile in **F2W Data** beside the executable. Existing Mac development libraries are detected automatically. Check the current location in **Settings → Video folder**.

- In **Storage**, adjust the limit or turn it off. On Windows use zero for unlimited. Lowering the limit keeps existing videos.
- Finish or cancel pending jobs before moving the library. Choose **Settings → Move** and select a parent directory. F2W creates a new **F2W Media** folder, copies saved videos and descriptions, verifies sizes and switches the active location before removing the old copies. An existing folder is never overwritten. Allow room for the second copy. Leave the drive connected until the move finishes and reconnect it before launching F2W.
- Delete one saved version, a season or a whole title in **Storage**. Check the file count and size in the confirmation dialog. Deletion skips the system Trash and also removes viewing progress.

### Uninstall

Use **Settings → Permanently remove F2W** or the standalone uninstaller. Back up videos first if needed. Reconnect any drive containing the library. Full removal permanently deletes managed copies including moved videos. Original imports, unrelated files and shared Homebrew packages stay in place. Unrecognized or damaged files may remain.

| Package | Remove |
| --- | --- |
| Mac | Run `Uninstall.command` from the disk image. Type `APP` to keep data, `DELETE` for full cleanup or press Return to cancel. |
| Windows Setup | Select **Uninstall F2W** in Start or run `unins000.exe`. The uninstaller asks whether to erase your data too. |
| Windows ZIP | Close F2W and launch `Uninstall.cmd` from the extracted folder. Confirm only if you want to delete its data. |

## File checks and limits

F2W checks HTTPS destinations, redirects, file sizes and stream structure. It supports finite MPEG-TS HLS playlists, paired CMAF streams and suitable MP4 files. ClamAV checks temporary inputs. If scanning fails or definitions are over seven days old, the file is withheld. Use **Update definitions** on Mac or **Set up validation** on Windows.

FFprobe inspects tracks and dimensions. FFmpeg checks decoding and joins supported H.264/AAC pairs with timing validation. Other supported inputs are transcoded to H.264/AAC, which may affect quality. Limits of 1 GiB per input and up to 2 GiB per result can exclude long films or large high-resolution versions.

On macOS the processing tools run under a restrictive sandbox-exec profile without network access. Windows runs them as child processes of the current user without equivalent sandbox isolation. The player runs with normal user permissions. These checks cannot guarantee file safety. Only save material you have permission to download. F2W does not unlock DRM-protected media.

## Build from source

Use Node.js 24. Run `npm ci --ignore-scripts` followed by `npm test` from the repository root. Desktop clients use standard input and output to communicate with [desktop.js](desktop.js). The legacy browser prototype is available via `npm start` on 127.0.0.1:4187.

**macOS.** Use Swift and Command Line Tools with a macOS 14+ SDK. Run `npm run desktop` for the local architecture and `open .local/F2W.app`. Run `zsh packaging/macos/release.sh` for a universal DMG. The script checks two Node.js archives, builds SwiftUI for both architectures and combines them using lipo.

**Windows.** From PowerShell run `./packaging/windows/build.ps1`. The script uses the .NET Framework C# compiler, Inno Setup 6 and PowerShell. If Inno Setup is missing it tries Chocolatey. The EXE and ZIP appear under `.local`. See [Windows CI](.github/workflows/windows.yml) for the installation and test steps.

If something breaks, include your system, processor, F2W version and steps to reproduce it. Please leave out private links, tokens, full home paths and personal videos. The [MIT license](LICENSE) covers F2W code. See [third-party notices and data sources](THIRD_PARTY.md).
