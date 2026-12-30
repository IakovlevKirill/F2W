# F2W 0.8.0 · Free to Watch

**Остановились на середине серии?** На главной появилась кнопка «Продолжить просмотр». Она вернёт к нужному моменту, даже если вы закрыли приложение и остались без интернета.

С версии 0.7.0 откройте **Настройки → Обновления → Проверить обновления**. Для 0.6.0 установите новую версию вручную один раз.

| Система · System | Файл · Download | Первый запуск · First launch |
| --- | --- | --- |
| Windows 10/11 x64 | [Setup EXE](https://github.com/IakovlevKirill/F2W/releases/download/v0.8.0/F2W-0.8.0-Windows-x64-Setup.exe) | Мастер установки · Run the wizard |
| Windows 10/11 x64 | [Portable ZIP](https://github.com/IakovlevKirill/F2W/releases/download/v0.8.0/F2W-0.8.0-Windows-x64.zip) | Распакуйте всю папку · Extract and run `F2W.exe` |
| macOS 14+ · Apple Silicon / Intel | [Universal DMG](https://github.com/IakovlevKirill/F2W/releases/download/v0.8.0/F2W-0.8.0-macOS-Universal.dmg) | Откройте образ · Run `Install.command` |

[SHA-256](https://github.com/IakovlevKirill/F2W/releases/download/v0.8.0/SHA256SUMS.txt) · [Инструкция](https://github.com/IakovlevKirill/F2W/blob/v0.8.0/README.ru.md) · [English guide](https://github.com/IakovlevKirill/F2W/blob/v0.8.0/README.md) · [Компоненты / Tools](https://github.com/IakovlevKirill/F2W/blob/v0.8.0/THIRD_PARTY.md)

![Главная F2W](https://raw.githubusercontent.com/IakovlevKirill/F2W/v0.8.0/docs/windows-home-ru.png)

## Плеер на Mac и Windows

- **Следующая серия** запускается сама, если она сохранена в той же версии. Пропущенные серии плеер не перескакивает. Автопереход можно выключить.
- **Воспроизведение** объединяет скорость от 0,5× до 2×, выбор дорожки и сохранённой версии. На Windows смена встроенной дорожки требует FFmpeg, завершения загрузок и места для временной копии.
- **Заставки и титры** можно пропускать кнопкой или клавишей S. По умолчанию используются первые и последние 90 секунд. Выставьте свои интервалы для всего сезона. Распознавания сцен нет.

| Клавиши | Действие |
| --- | --- |
| Пробел · ← / → | Пауза · перемотка на 10 секунд |
| ↑ / ↓ · M | Громкость · отключение звука |
| F · Esc | На весь экран · выход |
| N · S | Следующая серия · пропуск заставки или титров |

## Если сайт недоступен

F2W учитывает системный прокси при поиске, загрузке постеров, видео и обновлений. Если связь оборвалась, приложение может повторить запрос напрямую. **Так сайт может увидеть ваш IP.** Повтор включён по умолчанию. Его можно выключить в **Настройки → Сеть**. Системный VPN остаётся под вашим управлением.

## Что проверили

- 56 тестов движка. В том числе повтор запросов при обрыве связи, сохранение диапазона при скачивании и отказ от повторов при ошибке сертификата.
- На Apple Silicon проверили продолжение просмотра, звук, скорость, пропуск и переход с первой серии на вторую. Когда третьей серии на диске нет, четвёртая не запускается.
- В Windows проверили установку, обновление Setup и Portable с 0.7.1, сохранение тестового профиля и выбор второй дорожки у видео с двумя языками. Для тестов использовался виртуальный компьютер GitHub Actions. Отдельного Intel Mac для проверки не было.

## English

Resume a saved episode from Home, adjust playback speed, switch local versions and audio tracks, or let the next consecutive episode play. Press **S** to skip an intro or credits using adjustable season timers. On Windows, switching embedded tracks needs FFmpeg and temporary space.

F2W uses your system proxy. **Direct retries may reveal your IP.** Disable them under **Settings → Network**. Upgrade from 0.7.x via **Settings → Updates**. Install manually once if you are on 0.6.0.

## Сборки · Builds

[Проверки Windows / Windows checks](https://github.com/IakovlevKirill/F2W/actions/runs/52669825926) · [MIT](https://github.com/IakovlevKirill/F2W/blob/v0.8.0/LICENSE) · [Сообщить о проблеме / Report a problem](https://github.com/IakovlevKirill/F2W/issues)

На Mac используется локальная подпись без нотариального заверения Apple. Windows может предупредить о неизвестном издателе. Сверьте контрольные суммы перед установкой.

The Mac app is ad hoc signed and has no Apple notarization. Windows may show an unknown publisher warning. Check the SHA-256 sums before installing.
