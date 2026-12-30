# External components · Внешние компоненты

[English guide](README.md) · [Инструкция на русском](README.ru.md) · [MIT](LICENSE)

The F2W license covers the project’s own code. The Node.js runtime and its notices ship with the application. FFmpeg and ClamAV run as separate programs. The installers and portable ZIP do not redistribute their executables or virus definitions.

Лицензия MIT распространяется на код F2W. В приложение включены Node.js и его файл лицензий. FFmpeg и ClamAV устанавливаются отдельно. Базы антивируса обновляются утилитой freshclam.

| Component · Компонент | Distribution · Поставка | Upstream · Источник |
| --- | --- | --- |
| Node.js 24.24.0 | Windows x64, macOS arm64 and x64. See `NODE-LICENSE.txt` | [Archives](https://nodejs.org/dist/v24.24.0/) · [Source and licenses](https://github.com/nodejs/node/blob/v24.24.0/LICENSE) |
| FFmpeg, FFprobe | [Windows 9.1 essentials ZIP](https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.zip) · [Mac Homebrew](https://formulae.brew.sh/formula/ffmpeg) | [Source](https://github.com/FFmpeg/FFmpeg/tree/n9.1) · [Licenses](https://ffmpeg.org/legal.html) |
| ClamAV, freshclam | [Windows 1.5.5 ZIP](https://github.com/Cisco-Talos/clamav/releases/download/clamav-1.5.5/clamav-1.5.5.win.x64.zip) · [Mac Homebrew](https://formulae.brew.sh/formula/clamav) | [Source and license](https://github.com/Cisco-Talos/clamav/tree/clamav-1.5.5) · [Documentation](https://docs.clamav.net/) |
| Inno Setup | Windows setup wizard and uninstaller | [Project](https://jrsoftware.org/isinfo.php) |

## Integrity · Целостность

[macOS build](native/build.sh) and [Windows build](packaging/windows/build.ps1) check the Node.js archives against pinned SHA-256 digests. [Windows tool setup](lib/tools.js) checks each downloaded archive before extraction. On Mac, Homebrew manages packages and dependencies.

Сборочные сценарии сверяют SHA-256 архивов Node.js. Установщик компонентов Windows проверяет каждый архив до распаковки. На Mac пакетами и их зависимостями управляет Homebrew.

## Catalogues · Каталоги

- [TVmaze](https://www.tvmaze.com/api) — [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/). The app combines catalogue entries and may display translated names.
- [Wikidata](https://www.wikidata.org/) — title translations and aliases.
- [AniLibria](https://anilibria.top/), [AnimeGO](https://animego.me/), [Anime365](https://smotret-anime.online/), [RUTUBE](https://rutube.ru/), [Internet Archive](https://archive.org/) — search, artwork or media depending on availability.

F2W is independent of these services. The release includes no films, series or user library. Screenshots in the documentation show fictional titles.

F2W не связан с перечисленными площадками. Изображения и видео принадлежат их правообладателям. В релизе нет фильмов, сериалов и пользовательской медиатеки. На снимках интерфейса в документации показаны вымышленные названия.

## Network client · Сетевой клиент

F2W bundles [Undici](https://github.com/nodejs/undici) 8.14.1 in the desktop engine. Its MIT notice is included in `lib/agents.js` in the packaged engine. The build uses [esbuild](https://esbuild.github.io/) 0.28.2.

В настольном приложении используется Undici 8.14.1. Текст лицензии MIT включён в файл `lib/agents.js` в сборке. esbuild нужен только при сборке.
