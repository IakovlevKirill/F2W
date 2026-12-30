# F2W 0.6.0 · Free to Watch

Сделал себе перед перелётом маленький поисковик с проверкой файлов и встроенным плеером. Выбираешь сезон, озвучку и качество дома, а в самолёте просто открываешь медиатеку. Сам пользуюсь, делюсь с друзьями. Кайфуйте!

| Система · System | Файл · Download | Первый запуск · First launch |
| --- | --- | --- |
| Windows 10/11 x64 | [Setup EXE](https://github.com/IakovlevKirill/F2W/releases/download/v0.6.0/F2W-0.6.0-Windows-x64-Setup.exe) | Мастер установки · Run the wizard |
| Windows 10/11 x64 | [Portable ZIP](https://github.com/IakovlevKirill/F2W/releases/download/v0.6.0/F2W-0.6.0-Windows-x64.zip) | Распакуйте всю папку · Extract and run `F2W.exe` |
| macOS 14+ · Apple Silicon / Intel | [Universal DMG](https://github.com/IakovlevKirill/F2W/releases/download/v0.6.0/F2W-0.6.0-macOS-Universal.dmg) | Откройте образ · Run `Install.command` |

[SHA-256](https://github.com/IakovlevKirill/F2W/releases/download/v0.6.0/SHA256SUMS.txt) · [Инструкция](https://github.com/IakovlevKirill/F2W/blob/v0.6.0/README.ru.md) · [English guide](https://github.com/IakovlevKirill/F2W/blob/v0.6.0/README.md) · [Компоненты / Tools](https://github.com/IakovlevKirill/F2W/blob/v0.6.0/THIRD_PARTY.md)

## Первый запуск

- **Windows.** В настройках нажмите «Настроить проверку» и подтвердите загрузку FFmpeg, ClamAV и антивирусных баз. Нужны .NET Framework 4.8 и системная поддержка H.264/AAC.
- **Mac.** В установщике подтвердите установку приложения и отдельно — загрузку инструментов через Homebrew. Если Homebrew ещё нет, [установите его](https://brew.sh/) и повторите настройку в F2W.
- Перед поездкой дождитесь завершения загрузок. Откройте одну серию из медиатеки с выключенным Wi-Fi и проверьте звук.

## Что внутри

- Одна карточка на тайтл, выбор сезона, озвучки и разрешения. Подбор доступного источника и загрузка недостающих серий.
- Импорт MP4, MOV, M4V и MKV, проверка антивирусом и декодирование перед добавлением в медиатеку.
- Пять языков интерфейса, перенос папки с видео, лимит 30 ГБ с возможностью изменения. Удаление отдельных серий, сезонов и тайтлов с подтверждением.

| Windows | macOS |
| --- | --- |
| ![F2W Windows](https://raw.githubusercontent.com/IakovlevKirill/F2W/v0.6.0/docs/windows-ru.png) | ![F2W macOS](https://raw.githubusercontent.com/IakovlevKirill/F2W/v0.6.0/docs/macOS-ru.png) |

## Проверки и ограничения

- 44 теста движка на Windows и на Mac. На Mac версии arm64 и x86_64 проверены на Apple Silicon, для x86_64 использовалась Rosetta. Отдельного Intel Mac для проверки интерфейса не было.
- [На Windows](https://github.com/IakovlevKirill/F2W/actions/runs/52650049044) проверены установка и удаление, запуск установленной и переносимой версий, загрузка инструментов и обработка тестового MP4. Вывод звука на реальном ПК не проверялся.
- На Windows интерфейс проще, без ручного переключения звуковой дорожки. Обработка выполняется с правами пользователя без песочницы macOS. Наличие видео в поиске не гарантирует, что источник отдаст файл. Сохраняйте только то, что вам разрешено скачивать.
- Windows-сборки без цифровой подписи. На Mac локальная подпись без нотариального заверения Apple. Система может предупредить о неизвестном издателе.

## English

I built F2W to queue episodes before a flight and watch them offline. Search by title, choose a season, dub and resolution, or import your own video. Storage shows file sizes down to each episode. You can move the library, adjust the 30 GB limit and remove saved copies.

**Windows** users can choose Setup or the portable ZIP. Open **Settings → Set up validation** before the first download. **Mac** users get one DMG for Apple Silicon and Intel. Run **Install.command** and accept the optional Homebrew step. All packages need an internet connection to set up FFmpeg, ClamAV and definitions. Saved files play offline.

Windows is experimental and unsigned. The Mac app is ad hoc signed without notarization. Windows installation, removal, both launch modes and test video processing were checked in CI. Physical Intel hardware and Windows audio output were not tested.

[MIT](https://github.com/IakovlevKirill/F2W/blob/v0.6.0/LICENSE) · [Report a problem / Сообщить о проблеме](https://github.com/IakovlevKirill/F2W/issues)
