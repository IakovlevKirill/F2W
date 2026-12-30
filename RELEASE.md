# F2W 0.7.0 · Free to Watch

**Обновление через GitHub.** Если сейчас установлена версия 0.6.0, поставьте этот выпуск вручную один раз. В следующий раз F2W сам предложит скачать и установить подходящую сборку.

| Система · System | Файл · Download | Первый запуск · First launch |
| --- | --- | --- |
| Windows 10/11 x64 | [Setup EXE](https://github.com/IakovlevKirill/F2W/releases/download/v0.7.0/F2W-0.7.0-Windows-x64-Setup.exe) | Мастер установки · Run the wizard |
| Windows 10/11 x64 | [Portable ZIP](https://github.com/IakovlevKirill/F2W/releases/download/v0.7.0/F2W-0.7.0-Windows-x64.zip) | Распакуйте всю папку · Extract and run `F2W.exe` |
| macOS 14+ · Apple Silicon / Intel | [Universal DMG](https://github.com/IakovlevKirill/F2W/releases/download/v0.7.0/F2W-0.7.0-macOS-Universal.dmg) | Откройте образ · Run `Install.command` |

[SHA-256](https://github.com/IakovlevKirill/F2W/releases/download/v0.7.0/SHA256SUMS.txt) · [Инструкция](https://github.com/IakovlevKirill/F2W/blob/v0.7.0/README.ru.md) · [English guide](https://github.com/IakovlevKirill/F2W/blob/v0.7.0/README.md) · [Компоненты / Tools](https://github.com/IakovlevKirill/F2W/blob/v0.7.0/THIRD_PARTY.md)

## Изменения

- При запуске F2W проверяет последний стабильный релиз в фоне. Выберите «Обновить» для установки с перезапуском или «Позже», чтобы вернуться к предложению при следующем запуске.
- В «Настройки → Обновления» есть версия приложения, ручная проверка и переключатель проверки при запуске.
- Обновление сохраняет медиатеку и профиль. Windows Setup ставится поверх текущей версии, Portable обновляется из ZIP, на Mac заменяется только пакет приложения. Перед установкой сверяются размер и SHA-256 из метаданных GitHub.
- Исправлено переполнение буфера при долгой загрузке антивирусных баз.

| Windows | macOS |
| --- | --- |
| ![F2W Windows](https://raw.githubusercontent.com/IakovlevKirill/F2W/v0.7.0/docs/windows-ru.png) | ![F2W macOS](https://raw.githubusercontent.com/IakovlevKirill/F2W/v0.7.0/docs/macOS-ru.png) |

## Проверки

- 48 тестов движка. На Mac проверены скачивание реального DMG с GitHub, подпись, замена и откат на тестовой копии. Для Intel использовалась Rosetta.
- [Windows CI](https://github.com/IakovlevKirill/F2W/actions/runs/52653832505) проверяет установку и перезапуск обеих версий с сохранением тестового профиля, а также обработку MP4.
- Windows пока без сертификата издателя. На Mac локальная подпись без нотариального заверения. Обновления доверяют этому репозиторию GitHub. Воспроизведение на физическом ПК и интерфейс на отдельном Intel Mac не проверялись.

## English

**Install this version manually once if you are on 0.6.0.** From 0.7.0 onward, F2W checks for stable releases on GitHub. Choose **Update** to download, verify and restart, or **Later** to defer. Manage checks under **Settings → Updates**. Your library and settings stay in place.

Windows builds are unsigned. The Mac app is ad hoc signed without notarization. Updates verify the size and SHA-256 reported by GitHub. The update source is this repository.

[MIT](https://github.com/IakovlevKirill/F2W/blob/v0.7.0/LICENSE) · [Report a problem / Сообщить о проблеме](https://github.com/IakovlevKirill/F2W/issues)
