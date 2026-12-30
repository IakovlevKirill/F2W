import Foundation

let languages=[("ru","Русский"),("en","English"),("fr","Français"),("de","Deutsch"),("zh","简体中文")]
private let words:[String:[String]] = {
    let rows="""
Сеть|Network|Réseau|Netzwerk|网络
Повторять запросы без прокси при сбое|Retry without proxy on failure|Réessayer sans proxy en cas d’échec|Bei Fehler ohne Proxy erneut versuchen|代理失败时直接重试
Сначала используется системный прокси. При прямом подключении сайт может увидеть ваш IP.|The system proxy is used first. A direct connection can reveal your IP to the site.|Le proxy système est utilisé en premier. Une connexion directe peut révéler votre IP au site.|Zuerst wird der Systemproxy verwendet. Bei direkter Verbindung sieht die Website ggf. deine IP.|优先使用系统代理。直接连接时网站可能看到你的 IP。
Продолжить просмотр|Continue watching|Reprendre la lecture|Weiterschauen|继续观看
Воспроизведение|Playback|Lecture|Wiedergabe|播放
Автопереход к следующей серии|Autoplay next episode|Lire automatiquement l’épisode suivant|Nächste Folge automatisch abspielen|自动播放下一集
Скорость|Speed|Vitesse|Tempo|播放速度
Громкость|Volume|Volume|Lautstärke|音量
На весь экран|Full screen|Plein écran|Vollbild|全屏
Версия на диске|Local version|Version locale|Lokale Version|本地版本
Пропустить заставку|Skip intro|Passer le générique|Intro überspringen|跳过片头
Пропустить титры|Skip credits|Passer le générique de fin|Abspann überspringen|跳过片尾
Начало заставки|Intro starts at|Début du générique|Intro ab|片头开始
Длина заставки|Intro length|Durée du générique|Intro-Länge|片头时长
Титры до конца|Credits at the end|Durée du générique de fin|Abspann am Ende|片尾时长
Интервалы в секундах для этого сезона или видео. Ноль отключает пропуск.|Seconds for this season or video. Set length to zero to disable.|Secondes pour cette saison ou vidéo. Durée nulle pour désactiver.|Sekunden für diese Staffel oder dieses Video. Länge null deaktiviert die Funktion.|按季或视频设置秒数。时长为零时禁用。
Горячие клавиши|Shortcuts|Raccourcis|Tastenkürzel|快捷键
Пробел — пауза · ← → 10 с · ↑ ↓ звук · F экран · M без звука · E серии · P назад · N далее · S пропуск|Space pause · ← → 10s · ↑ ↓ volume · F full screen · M mute · E episodes · P previous · N next · S skip|Espace pause · ← → 10 s · ↑ ↓ volume · F plein écran · M muet · E épisodes · P précédent · N suite · S passer|Leertaste Pause · ← → 10 s · ↑ ↓ Lautstärke · F Vollbild · M stumm · E Folgen · P zurück · N weiter · S überspringen|空格 暂停 · ← → 10 秒 · ↑ ↓ 音量 · F 全屏 · M 静音 · E 剧集 · P 上一集 · N 下一集 · S 跳过
Свободно на диске|Free on disk|Espace libre|Freier Speicher|磁盘可用空间
На этом компьютере|On this PC|Sur cet ordinateur|Auf diesem PC|在此电脑上
Откройте поиск или добавьте видео с компьютера.|Search or add a video from your PC.|Recherchez ou ajoutez une vidéo de votre PC.|Suche oder füge ein Video vom PC hinzu.|搜索或添加电脑上的视频。
Изменить|Edit|Modifier|Ändern|更改
Свернуть|Collapse|Réduire|Einklappen|收起
Видео|Video|Vidéo|Video|视频
Сначала самые большие|Largest first|Du plus volumineux au plus petit|Größte zuerst|按大小降序
Удалить тайтл|Delete entire title|Supprimer le titre entier|Ganzen Titel löschen|删除整个作品
Удалить сезон|Delete season|Supprimer la saison|Staffel löschen|删除本季
Удалить серию|Delete episode|Supprimer l’épisode|Folge löschen|删除此集
Удалить видео|Delete video|Supprimer la vidéo|Video löschen|删除视频
Удалить|Delete|Supprimer|Löschen|删除
Файлы F2W и прогресс просмотра будут удалены безвозвратно.|F2W files and viewing progress will be permanently deleted.|Les fichiers F2W et la progression de lecture seront définitivement supprimés.|Die Dateien in F2W und der Wiedergabefortschritt werden endgültig gelöscht.|将永久删除 F2W 文件与播放进度。
Медиатека изменилась. Проверьте выбор ещё раз.|The library has changed. Check your selection again.|La bibliothèque a changé. Vérifiez votre sélection.|Die Mediathek hat sich geändert. Prüfe deine Auswahl erneut.|媒体库已发生变化，请重新检查所选项目。
Не удалось удалить все файлы. Проверьте медиатеку.|Some files could not be deleted. Check your library.|Certains fichiers n’ont pas pu être supprimés. Vérifiez la bibliothèque.|Nicht alle Dateien konnten gelöscht werden. Prüfe deine Mediathek.|部分文件无法删除，请检查媒体库。
Обновления|Updates|Mises à jour|Updates|更新
Проверять обновления при запуске|Check for updates at startup|Rechercher les mises à jour au démarrage|Beim Start nach Updates suchen|启动时检查更新
Проверить обновления|Check for updates|Rechercher les mises à jour|Nach Updates suchen|检查更新
Проверяем обновления…|Checking for updates…|Recherche de mises à jour…|Updates werden gesucht…|正在检查更新…
Установлена последняя версия|You’re up to date|Votre version est à jour|Du bist auf dem neuesten Stand|已是最新版本
Не удалось проверить обновления. Повторите позже.|Could not check for updates. Try again later.|Vérification impossible. Réessayez plus tard.|Updateprüfung fehlgeschlagen. Später erneut versuchen.|检查更新失败，请稍后重试。
Скачать обновление и перезапустить F2W?|Download the update and restart F2W?|Télécharger la mise à jour et relancer F2W ?|Update herunterladen und F2W neu starten?|下载更新并重启 F2W？
Обновить|Update|Mettre à jour|Aktualisieren|更新
Позже|Later|Plus tard|Später|稍后
Больше не показывать|Don’t show again|Ne plus afficher|Nicht mehr anzeigen|不再提示
Обновление доступно в настройках|Update available in Settings|Mise à jour disponible dans les réglages|Update in den Einstellungen verfügbar|可在设置中更新
Загружаем и проверяем обновление…|Downloading and checking the update…|Téléchargement et vérification…|Update wird geladen und geprüft…|正在下载并验证更新…
Не удалось установить обновление. Повторите позже.|Could not install the update. Try again later.|Installation impossible. Réessayez plus tard.|Update fehlgeschlagen. Später erneut versuchen.|安装更新失败，请稍后重试。
Настройки|Settings|Réglages|Einstellungen|设置
Папка с видео|Video folder|Dossier des vidéos|Videoordner|视频文件夹
Перенести…|Move…|Déplacer…|Verschieben…|迁移…
Перенести медиатеку?|Move your library?|Déplacer la bibliothèque ?|Mediathek verschieben?|迁移媒体库？
Будет создана папка F2W Media. После копирования старые копии F2W удалятся.|F2W Media will be created. Old F2W copies will be removed after copying.|Le dossier F2W Media sera créé. Les anciennes copies F2W seront supprimées après la copie.|F2W Media wird erstellt. Nach dem Kopieren werden die alten F2W-Kopien entfernt.|将新建 F2W Media 文件夹。复制后会移除旧的 F2W 副本。
Перенести|Move|Déplacer|Verschieben|迁移
Открыть папку|Open folder|Ouvrir le dossier|Ordner öffnen|打开文件夹
Проверка файлов|File checks|Vérification des fichiers|Dateiprüfung|文件检查
Обновить базы|Update definitions|Actualiser les signatures|Signaturen aktualisieren|更新病毒库
Настроить проверку|Set up validation|Configurer la vérification|Prüfung einrichten|配置检查
Сначала завершите или отмените загрузки|Finish or cancel downloads first|Terminez ou annulez les téléchargements|Downloads zuerst abschließen oder abbrechen|请先完成或取消下载
Настройте проверку файлов в настройках|Set up file checks in Settings|Configurez la vérification dans Réglages|Dateiprüfung in den Einstellungen einrichten|请在设置中配置文件检查
Нужны FFmpeg и ClamAV. Обновляйте базы перед загрузкой.|FFmpeg and ClamAV are required. Update definitions before downloading.|FFmpeg et ClamAV sont requis. Actualisez les signatures avant le téléchargement.|FFmpeg und ClamAV sind erforderlich. Signaturen vor dem Download aktualisieren.|需要 FFmpeg 和 ClamAV。请在下载前更新病毒库。
Загрузить FFmpeg, ClamAV и антивирусные базы?|Download FFmpeg, ClamAV and virus definitions?|Télécharger FFmpeg, ClamAV et les signatures antivirus ?|FFmpeg, ClamAV und Virensignaturen herunterladen?|是否下载 FFmpeg、ClamAV 和病毒库？
Удалить F2W навсегда…|Permanently remove F2W…|Supprimer F2W définitivement…|F2W endgültig entfernen…|永久卸载 F2W…
Удалить F2W и данные?|Remove F2W and its data?|Supprimer F2W et ses données ?|F2W und Daten entfernen?|卸载 F2W 并删除数据？
Приложение, его видео и настройки будут удалены безвозвратно. Исходники импорта сохранятся.|The app, its videos and settings will be permanently deleted. Original imports are kept.|L’application, ses vidéos et ses réglages seront supprimés définitivement. Les fichiers d’origine seront conservés.|App, Videos und Einstellungen werden endgültig entfernt. Importierte Originale bleiben erhalten.|应用、视频和设置将永久删除。导入的源文件将保留。
Папка F2W Media уже существует. Выберите другую.|F2W Media already exists. Choose another folder.|F2W Media existe déjà. Choisissez un autre dossier.|F2W Media existiert bereits. Anderen Ordner wählen.|F2W Media 已存在。请选择其他文件夹。
Папка медиатеки недоступна|Library folder unavailable|Dossier inaccessible|Mediathek nicht verfügbar|媒体库文件夹不可用
Недостаточно места для переноса|Not enough space to move the library|Espace insuffisant|Nicht genug Speicherplatz zum Verschieben|空间不足
Установить инструменты…|Install tools…|Installer les outils…|Werkzeuge installieren…|安装工具…
Подготовка…|Preparing…|Préparation…|Vorbereitung…|正在准备…
Хранилище|Storage|Stockage|Speicher|存储空间
Занято|Used|Utilisé|Belegt|已用
Занято в F2W|Used by F2W|Utilisé par F2W|Von F2W belegt|F2W 已用
Лимит F2W|F2W limit|Limite F2W|F2W-Limit|F2W 限额
Осталось по лимиту|Remaining allowance|Quota restant|Verbleibendes Kontingent|剩余额度
Свободно|Free|Libre|Verfügbar|可用
Свободно на Mac|Free on Mac|Libre sur ce Mac|Auf dem Mac frei|Mac 可用空间
Без лимита|Unlimited|Sans limite|Unbegrenzt|不限
Временные файлы|Temporary files|Fichiers temporaires|Temporäre Dateien|临时文件
Постеры и базы|Posters and databases|Affiches et bases|Poster und Datenbanken|海报与数据库
Лимит хранилища исчерпан|Storage limit reached|Limite de stockage atteinte|Speicherlimit erreicht|存储空间不足
Некорректный лимит|Enter 1 to 100000 GB|Entrez de 1 à 100000 Go|1 bis 100000 GB eingeben|请输入 1 至 100000 GB
Дождитесь окончания обработки|Wait until the current job finishes|Attendez la fin du traitement|Warte auf den Abschluss der Verarbeitung|请等待当前任务完成
ГБ|GB|Go|GB|GB
Сохранить|Save|Enregistrer|Speichern|保存
Сохранено|Saved|Enregistré|Gespeichert|已保存
Новые загрузки будут приостановлены. Ваши видео останутся на диске.|New downloads will pause. Saved videos will stay on disk.|Les téléchargements seront suspendus. Les vidéos resteront sur le disque.|Neue Downloads werden pausiert. Deine Videos bleiben erhalten.|新下载将暂停。已保存的视频会保留。
Лимит учитывает видео, временные файлы, постеры и базы антивируса. Место на диске заранее не резервируется.|Includes videos, temporary files, posters and antivirus databases. Disk space is not reserved in advance.|Inclut les vidéos, les fichiers temporaires, les affiches et les bases antivirus. Aucun espace n’est réservé à l’avance.|Videos, temporäre Dateien, Poster und Virendatenbanken zählen mit. Es wird kein Speicherplatz vorab reserviert.|包括视频、临时文件、海报和病毒库。不会预先占用磁盘空间。
Очередь на паузе|Queue paused|File en pause|Warteschlange pausiert|队列已暂停
Возобновить|Resume|Reprendre|Fortsetzen|继续
Главная|Home|Accueil|Startseite|首页
Поиск|Search|Recherche|Suche|搜索
Медиатека|Library|Bibliothèque|Mediathek|媒体库
Загрузки|Downloads|Téléchargements|Downloads|下载
Добавить видео|Import video|Importer une vidéo|Video hinzufügen|导入视频
На этом Mac|On this Mac|Sur ce Mac|Auf diesem Mac|本机已保存
в медиатеке|in library|dans la bibliothèque|in der Mediathek|媒体库已用
Фильмы, сериалы и аниме|Movies, shows and anime|Films, séries et animés|Filme, Serien und Anime|电影、剧集和动漫
Язык|Language|Langue|Sprache|语言
Назад|Back|Retour|Zurück|返回
Предыдущая серия|Previous episode|Épisode précédent|Vorherige Folge|上一集
Следующая серия|Next episode|Épisode suivant|Nächste Folge|下一集
Открываем видео…|Opening video…|Ouverture de la vidéo…|Video wird geöffnet…|正在打开视频…
Следующая|Next|Suivant|Weiter|下一集
Звук|Audio|Audio|Ton|音频
Одна дорожка|One track|Une piste|Eine Tonspur|单音轨
Закрыть|Close|Fermer|Schließen|关闭
Очередь пуста|No downloads|Aucun téléchargement|Keine Downloads|暂无下载
Здесь появятся загрузки и результаты проверки.|Downloads and scan results will appear here.|Les téléchargements et les résultats des analyses apparaîtront ici.|Hier erscheinen Downloads und Prüfergebnisse.|下载和检测结果将显示在这里。
Вся медиатека|All videos|Toutes les vidéos|Alle Videos|全部视频
Смотреть с первой серии|Play from episode one|Lire depuis le premier épisode|Ab Folge eins ansehen|从第一集播放
Серий пока нет|No episodes yet|Aucun épisode|Noch keine Folgen|暂无剧集
Загрузите серии в поиске.|Download episodes from Search.|Téléchargez des épisodes depuis la recherche.|Lade Folgen über die Suche herunter.|使用搜索下载剧集。
Пока нет видео|No videos yet|Aucune vidéo|Noch keine Videos|暂无视频
Откройте поиск или добавьте видео с Mac.|Search or import videos from your Mac.|Recherchez ou importez des vidéos depuis votre Mac.|Suche oder importiere Videos vom Mac.|搜索或从 Mac 导入视频。
ДОСТУПНО ОФЛАЙН|AVAILABLE OFFLINE|DISPONIBLE HORS LIGNE|OFFLINE VERFÜGBAR|可离线观看
Аниме, фэнтези|Anime, fantasy|Animé, fantastique|Anime, Fantasy|动漫、奇幻
Криминал, драма|Crime, drama|Crime, drame|Krimi, Drama|犯罪、剧情
Пилот|Pilot|Pilote|Pilotfolge|试播集
мин|min|min|Min.|分钟
Продолжить|Resume|Reprendre|Fortsetzen|继续播放
Смотреть|Play|Lecture|Abspielen|播放
Найти серии|Find episodes|Trouver les épisodes|Folgen finden|查找剧集
Найти сериал|Find show|Trouver la série|Serie finden|查找剧集
Что посмотреть|Discover|À découvrir|Entdecken|推荐观看
Все подборки  ›|See all  ›|Tout voir  ›|Alle anzeigen  ›|查看全部  ›
Загружаем данные…|Loading…|Chargement…|Wird geladen…|正在加载…
На сайт ↗|Website ↗|Site web ↗|Website ↗|访问网站 ↗
Скачать все|Download all|Tout télécharger|Alle laden|全部下载
Показать|Show|Afficher|Anzeigen|显示
Все|All|Tous|Alle|全部
Нет доступных вариантов|No options available|Aucune option disponible|Keine Optionen verfügbar|没有可用选项
Попробуйте другое название или источник.|Try another title or source.|Essayez un autre titre ou une autre source.|Versuche einen anderen Titel oder eine andere Quelle.|请尝试其他片名或来源。
Подборки|Collections|Sélections|Sammlungen|精选
Данные сериалов · TVmaze ↗|Show data · TVmaze ↗|Données des séries · TVmaze ↗|Seriendaten · TVmaze ↗|剧集数据 · TVmaze ↗
Серий на диске|Saved episodes|Épisodes enregistrés|Gespeicherte Folgen|已保存集数
Все серии|All episodes|Tous les épisodes|Alle Folgen|全部剧集
Варианты|Options|Options|Optionen|选项
Скачать|Download|Télécharger|Laden|下载
Серии|Episodes|Épisodes|Folgen|剧集
Сезоны|Seasons|Saisons|Staffeln|季数
Найти серию|Find episode|Trouver l’épisode|Folge finden|查找单集
Озвучки|Audio versions|Doublages|Synchronfassungen|配音版本
Скрыть|Dismiss|Masquer|Ausblenden|隐藏
Отменить|Cancel|Annuler|Abbrechen|取消
Файлы|Files|Fichiers|Dateien|文件
Качество|Quality|Qualité|Qualität|画质
Озвучка|Audio|Doublage|Tonfassung|配音
Сезон|Season|Saison|Staffel|季
Серия|Episode|Épisode|Folge|集
Студия не указана|Unspecified audio|Doublage non précisé|Tonfassung unbekannt|配音未知
Открыть|Open|Ouvrir|Öffnen|打开
По площадкам|Browse sources|Voir les sources|Quellen anzeigen|按来源浏览
Совпадений нет|No results|Aucun résultat|Keine Treffer|无搜索结果
Аниме|Anime|Animé|Anime|动漫
Сериал|Series|Série|Serie|剧集
Фильм|Movie|Film|Film|电影
Подбираем варианты…|Finding available versions…|Recherche des versions…|Verfügbare Fassungen werden gesucht…|正在查找可用版本…
Нет подходящих загрузок|No matching download available|Aucun téléchargement compatible|Kein passender Download verfügbar|没有匹配的下载
Повторить|Retry|Réessayer|Erneut versuchen|重试
Скачать серии|Download episodes|Télécharger les épisodes|Folgen laden|下载剧集
Автовыбор источника|Automatic source selection|Source automatique|Automatische Quellenwahl|自动选择来源
Доступна только часть сезона|Only part of this season is available|Une partie de la saison est disponible|Nur ein Teil der Staffel ist verfügbar|仅部分剧集可用
Проверим качество каждой серии при загрузке|Quality is verified per episode during download.|La qualité de chaque épisode sera vérifiée pendant le téléchargement.|Die Qualität wird für jede Folge beim Download geprüft.|下载时将逐集验证画质。
В очереди|Queued|En attente|In Warteschlange|排队中
Загрузка|Downloading|Téléchargement|Wird geladen|下载中
Проверка дорожек|Checking tracks|Vérification des pistes|Spuren werden geprüft|正在检查音轨
Антивирусная проверка|Scanning for viruses|Analyse antivirus|Virenscan|病毒扫描
Проверка всех кадров и сборка MP4|Checking frames and creating MP4|Vérification des images et création du MP4|Bilder prüfen und MP4 erstellen|检查所有帧并生成 MP4
Обработка видео и звука|Processing video and audio|Traitement audio et vidéo|Bild und Ton verarbeiten|处理视频和音频
Готово|Ready|Prêt|Bereit|已就绪
Русский|Russian|Russe|Russisch|俄语
Английский|English|Anglais|Englisch|英语
Японский|Japanese|Japonais|Japanisch|日语
Корейский|Korean|Coréen|Koreanisch|韩语
Дорожек|Audio tracks|Pistes audio|Tonspuren|音轨数
На диске|Saved|Enregistré|Gespeichert|已保存
Мой Mac|My Mac|Mon Mac|Mein Mac|我的 Mac
Переводы|Translations|Traductions|Übersetzungen|译制版本
Выбор серий|Select episodes|Choisir les épisodes|Folgen wählen|选择剧集
Загрузить выбранное?|Download selection?|Télécharger la sélection ?|Auswahl laden?|下载所选内容？
Будут добавлены только недостающие серии.|Only missing episodes will be added.|Seuls les épisodes manquants seront ajoutés.|Nur fehlende Folgen werden hinzugefügt.|仅添加缺少的剧集。
Все серии в этом качестве уже добавлены|All episodes are already added at this quality|Tous les épisodes ont déjà été ajoutés dans cette qualité|Alle Folgen in dieser Qualität wurden bereits hinzugefügt|此画质的剧集已全部添加
Файл отсутствует на диске|File not found on disk|Fichier introuvable|Datei nicht gefunden|找不到文件
Нет доступной ссылки|Link unavailable|Lien indisponible|Link nicht verfügbar|链接不可用
Повторите поиск релиза|Please repeat the search|Relancez la recherche|Bitte erneut suchen|请重新搜索
Ссылка устарела. Повторите поиск|Link expired. Search again.|Lien expiré. Relancez la recherche.|Link abgelaufen. Bitte erneut suchen.|链接已过期，请重新搜索。
Не удалось прочитать ответ каталога|Could not read the catalogue|Catalogue illisible|Katalog konnte nicht gelesen werden|无法读取目录
Не удалось запустить сервис|Service could not start|Impossible de démarrer le service|Dienst konnte nicht gestartet werden|无法启动服务
Сервис остановился. Откройте приложение заново.|Service stopped. Reopen the app.|Service arrêté. Relancez l’application.|Dienst beendet. App neu öffnen.|服务已停止，请重新打开应用。
Нужно хотя бы 4 ГБ свободного места|At least 4 GB of free space required|4 Go d’espace libre requis|Mindestens 4 GB freier Speicher erforderlich|至少需要 4 GB 可用空间
Сбой ClamAV. Обновите базы через npm run signatures|Scan failed. Run npm run signatures|Échec de l’analyse. Exécutez npm run signatures|Prüfung fehlgeschlagen. npm run signatures ausführen|扫描失败，请运行 npm run signatures
Для этой серии нет выбранного разрешения|Selected quality is missing for this episode|Qualité indisponible pour cet épisode|Qualität für diese Folge nicht verfügbar|此集不支持所选画质
Не удалось выполнить операцию|Operation failed|Échec de l’opération|Vorgang fehlgeschlagen|操作失败
MOV, MP4, M4V или MKV до 1 ГиБ. Видео пройдёт проверку и конвертацию.|MOV, MP4, M4V or MKV up to 1 GiB. Video will be scanned and converted.|MOV, MP4, M4V ou MKV jusqu’à 1 Gio. Analyse et conversion automatiques.|MOV, MP4, M4V oder MKV bis 1 GiB. Videos werden geprüft und konvertiert.|支持不超过 1 GiB 的 MOV、MP4、M4V 或 MKV。将扫描并转换视频。
Повелитель|Overlord|Overlord|Overlord|不死者之王
Банши|Banshee|Banshee|Banshee|黑吃黑
Фрирен|Frieren|Frieren|Frieren|葬送的芙莉莲
Провожающая в последний путь Фрирен|Frieren: Beyond Journey’s End|Frieren|Frieren|葬送的芙莉莲
Во все тяжкие|Breaking Bad|Breaking Bad|Breaking Bad|绝命毒师
Настоящий детектив|True Detective|True Detective|True Detective|真探
Семья шпиона|Spy × Family|Spy × Family|Spy × Family|间谍过家家
Одни из нас|The Last of Us|The Last of Us|The Last of Us|最后生还者
Чёрное зеркало|Black Mirror|Black Mirror|Black Mirror|黑镜
Игра престолов|Game of Thrones|Game of Thrones|Game of Thrones|权力的游戏
Ван-Пис|One Piece|One Piece|One Piece|海贼王
"""
    var map=[String:[String]]()
    for line in rows.split(separator:"\n") {
        let cols=line.components(separatedBy:"|")
        precondition(cols.count==languages.count)
        map[cols[0]]=cols
    }
    return map
}()

func L(_ key:String)->String {
    let code=UserDefaults.standard.string(forKey:"uiLang") ?? "ru"
    return words[key]?[languages.firstIndex{$0.0==code} ?? 0] ?? key
}
func displayTitle(_ value:String)->String {
    if let exact=words[value] {return L(exact[0])}
    var text=value
    if text.range(of:"^Повелитель [IVX]+( · |$)",options:.regularExpression) != nil {
        text=text.replacingOccurrences(of:"Повелитель",with:L("Повелитель"))
    }
    for part in ["Банши","Пилот","Серия","На диске","Выбор серий","Озвучка","Переводы"] {
        if text.hasPrefix(part+" · ") || text.contains(" · "+part) || text==part || (part=="Серия" && text.hasPrefix("Серия ")) {
            text=text.replacingOccurrences(of:part,with:L(part))
        }
    }
    return text
}
func message(_ value:String)->String {
    if words[value] != nil {return L(value)}
    if (UserDefaults.standard.string(forKey:"uiLang") ?? "ru") != "ru" && value.range(of:"[А-Яа-я]",options:.regularExpression) != nil {
        return L("Не удалось выполнить операцию")+" · "+value
    }
    return value
}

func fileSize(_ bytes:Int)->String {
    let code=UserDefaults.standard.string(forKey:"uiLang") ?? "ru"
    let style=ByteCountFormatStyle(style:.file,spellsOutZero:false,locale:Locale(identifier:code))
    return Int64(bytes).formatted(style)
}
