# F2W 0.7.1 · Free to Watch

**Новый интерфейс Windows.** В F2W теперь проще перейти с Mac на ПК. Поиск, тайтлы и управление местом на диске расположены привычным образом.

**Уже установлена 0.7.0?** Откройте **Настройки → Обновления → Проверить обновления** и нажмите **Обновить**. Для 0.6.0 установите 0.7.1 вручную один раз. Промежуточный релиз можно пропустить.

| Система · System | Файл · Download | Первый запуск · First launch |
| --- | --- | --- |
| Windows 10/11 x64 | [Setup EXE](https://github.com/IakovlevKirill/F2W/releases/download/v0.7.1/F2W-0.7.1-Windows-x64-Setup.exe) | Мастер установки · Run the wizard |
| Windows 10/11 x64 | [Portable ZIP](https://github.com/IakovlevKirill/F2W/releases/download/v0.7.1/F2W-0.7.1-Windows-x64.zip) | Распакуйте всю папку · Extract and run `F2W.exe` |
| macOS 14+ · Apple Silicon / Intel | [Universal DMG](https://github.com/IakovlevKirill/F2W/releases/download/v0.7.1/F2W-0.7.1-macOS-Universal.dmg) | Откройте образ · Run `Install.command` |

[SHA-256](https://github.com/IakovlevKirill/F2W/releases/download/v0.7.1/SHA256SUMS.txt) · [Инструкция](https://github.com/IakovlevKirill/F2W/blob/v0.7.1/README.ru.md) · [English guide](https://github.com/IakovlevKirill/F2W/blob/v0.7.1/README.md) · [Компоненты / Tools](https://github.com/IakovlevKirill/F2W/blob/v0.7.1/THIRD_PARTY.md)

![Главная на Windows](https://raw.githubusercontent.com/IakovlevKirill/F2W/v0.7.1/docs/windows-home-ru.png)

## Windows и macOS

| Windows | macOS |
| --- | --- |
| ![F2W Windows](https://raw.githubusercontent.com/IakovlevKirill/F2W/v0.7.1/docs/windows-ru.png) | ![F2W macOS](https://raw.githubusercontent.com/IakovlevKirill/F2W/v0.7.1/docs/macOS-ru.png) |

## Что изменилось в Windows

- **Главная** с широким баннером, подборками и постерами. В боковой панели видны количество видео, очередь и расход места. Нажимать можно на всю строку.
- **Поиск** доступен через Ctrl+F. Откройте карточку, выберите сезон, озвучку и качество. Можно добавить одну серию или все недостающие. Ctrl+O открывает импорт.
- **Медиатека** сгруппирована по тайтлам и сезонам. Во время просмотра панели скрываются, следующая серия сезона запускается автоматически. Esc возвращает в медиатеку.
- **Хранилище** показывает свободное место, остаток лимита и разбивку по категориям. Раскройте тайтл или сезон, чтобы оценить размер отдельных серий и удалить выбранное.
- **Настройки** собраны в карточки. Здесь можно переключить язык, настроить обновления и проверку файлов, открыть или перенести медиатеку.

## Проверки

- [Сборка Windows и проверка обновления](https://github.com/IakovlevKirill/F2W/actions/runs/52656207404) охватывает Setup и Portable. Тест использует опубликованный обновлятор 0.7.0, проверяет версию, перезапуск, сохранность тестового профиля и отдельно обработку MP4.
- 48 тестов движка. Универсальный пакет Mac проверяется на наличие arm64 и x86_64 в приложении и встроенном Node. Для проверки архитектур сборке не нужна Rosetta.
- На Windows используется системная звуковая дорожка. Выбор аудиодорожки в плеере доступен на Mac. Воспроизведение на физическом ПК и интерфейс на отдельном Intel Mac не проверялись.

## English

**Windows now follows the Mac layout.** Home features a banner and poster grid. Use Ctrl+F to find a title, pick a season, voice and quality, or Ctrl+O to import a local file. Expand a title in Storage to inspect individual seasons and episodes. The Windows player uses the default audio track.

**On 0.7.0** choose **Settings → Updates → Check for updates → Update**. From 0.6.0 install 0.7.1 manually once. The updater preserves the library and settings.

Windows builds are unsigned. The Mac app is ad hoc signed without notarization. Updates verify the size and SHA-256 reported by GitHub. The update source is this repository.

[MIT](https://github.com/IakovlevKirill/F2W/blob/v0.7.1/LICENSE) · [Report a problem / Сообщить о проблеме](https://github.com/IakovlevKirill/F2W/issues)
