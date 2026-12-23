# Monkey Browser для macOS

[Все платформы](../README.md) · [Приложение](app/) · [Нативный код](native/) · [Скрипты сборки](scripts/)

Выполняйте команды из корня репозитория. Пути к `dist/macOS/` и `build/` указаны относительно него.

## Вход в Google

В Preview, Legacy и версиях из ZIP откройте новую вкладку (⌘T) и выберите «Войти в Google». Стартовая страница загружается из комплекта браузера как расширение без разрешений. Обычная домашняя страница доступна по ⌘⇧H. В режиме инкогнито Chromium может показывать собственную новую вкладку.

В Monkey Browser 0.1.2 используйте кнопку Google справа от адреса, меню Google или ⌘⌥G. Установленная версия запускает отдельное окно комплектного Chromium с профилем `~/Library/Application Support/Monkey Browser Google`. В нём открываются вход, Gmail, Диск, Документы и YouTube. Обычные вкладки Electron не получают cookies этого профиля. При разработке через `npm start` ссылки открывает системный браузер. [Почему Google ограничивает вход во встроенных окнах](https://support.google.com/accounts/answer/7675428?hl=ru).

Сайт Google сам проводит авторизацию и может отказать устаревшему браузеру. Доступ к веб-сервисам Google не включает [Chrome Sync](https://blog.chromium.org/2021/01/limiting-private-api-availability-in.html).

## Версии macOS

| Система | Процессор | Движок | Формат |
| --- | --- | --- | --- |
| 10.7 Lion | Intel | Chromium Legacy 124 | DMG |
| 10.12 Sierra, 10.13 High Sierra, 10.14 Mojave | Intel | Chromium Legacy 124 | ZIP |
| 10.15 Catalina | Intel | Chromium 128 | ZIP |
| 11 Big Sur | Intel | Chromium 138 | ZIP |
| 12 Monterey | Intel | Chromium 150 | ZIP |
| 13 Ventura | Intel | Chromium 161 | ZIP |
| 14 Sonoma | Intel | Chromium 161 (Preview) или Electron 45 | DMG |
| 15 Sequoia | Intel | Chromium 161 | ZIP |
| 26 Tahoe, 27 Golden Gate | Apple Silicon | Chromium 161 | ZIP |

Распакуйте ZIP или откройте DMG и перенесите приложение в «Программы». Для каждой версии из ZIP создаётся отдельный профиль в `~/Library/Application Support/Monkey Browser macOS <версия>`. Подписи локальные (ad hoc), нотарификации Apple нет. Старые движки предназначены для тестов. Не вводите в них пароли и платёжные данные.

Команда `npm run build:mac:releases` собирает десять ZIP. Для отдельных выпусков передайте номера систем, например `npm run build:mac:releases -- 10.15 11 12`. Для DMG используйте команды ниже. Сборка сверяет SHA-256 каждого [архива Chromium](scripts/targets.cjs), проверяет версию движка и архитектуру, компилирует загрузчик с выбранным минимумом macOS, подписывает приложение и проверяет ZIP.

На Intel Mac с macOS 14.8.9 проверено открытие формы Google до поля ввода почты или телефона в версиях для 10.7, 10.12–10.15 и 11–14. В Electron проверены отдельно кнопка и открытие страницы в комплектном Chromium. Пароли не вводились. У пакетов для 15, 26 и 27 проверены архитектура, версия загрузчика, подписи и архивы без запуска. Работа на каждой заявленной версии ОС требует отдельной проверки.

## Monkey Browser 0.1.2

Monkey Browser с вкладками, поиском из адресной строки и отдельным профилем на Chromium 156.0.8078.129 (Electron 45.6.1). Сборка 0.1.2 предназначена для Intel Mac с macOS 14 Sonoma. Проверена на macOS 14.8.9.

### Запуск

Откройте `dist/macOS/Monkey-Browser-0.1.2-macOS-Intel.dmg` и перетащите `Monkey Browser.app` в «Программы». Приложение также можно запустить из `dist/macOS/Monkey Browser-darwin-x64/`. У этой локальной сборки подпись ad hoc. Для распространения с обычной проверкой Gatekeeper нужны Developer ID и нотарификация Apple.

### Сборка

Нужны Intel Mac, Node.js 22.12+ и Xcode Command Line Tools.

```sh
npm ci
npm run build:mac
```

Для запуска из исходников используйте `npm start`. Установочный образ и приложение создаются в `dist/macOS/`.

## Monkey Browser iOS 124 Legacy

Эта версия предназначена для Intel Mac (x86_64) с **OS X 10.7 Lion**. На iPhone она не запускается. Откройте `dist/macOS/Monkey Browser iOS 124 Legacy.dmg` и перетащите `Monkey Browser iOS 124 Legacy.app` в «Программы». Рекомендуется **10.7.5**. На этой версии [авторы Chromium Legacy проверяли движок](https://github.com/blueboxd/chromium-legacy#system-requirements).

**Используйте сборку только для тестов.** В основе лежит [Chromium Legacy 124.0.6367.207.1](https://github.com/blueboxd/chromium-legacy/releases/tag/stable) от мая 2024 года. В сборке нет современных исправлений безопасности. Не вводите пароли и платёжные данные. Chrome Sync отключён из-за [сбоя при запуске на Lion](https://github.com/blueboxd/chromium-legacy/issues/270).

Сборка использует прежний профиль `~/Library/Application Support/Monkey Browser Lion`. При первом запуске в `Default/Preferences` записываются корневой сертификат НУЦ и два промежуточных сертификата для построения цепочки. Системная связка ключей не меняется. При повторном запуске браузер сохраняет существующие настройки.

Для пересборки на Intel Mac используйте `npm run build:lion`. Нужны Node.js 22.12+ и Xcode Command Line Tools с `ld_classic` (здесь использован Apple Clang 16). Сценарий сверяет SHA-256 архива движка, компилирует загрузчик, проверяет архитектуру и минимальную версию macOS в файлах Mach-O, подписывает приложение ad hoc и создаёт образ HFS+.

На macOS 14.8.9 проверены запуск, стартовая страница, переход к справочнику, открытие сайта НУЦ и отказ для самоподписанного сертификата. Запуск Monkey Browser на самой OS X 10.7 пока не проверен.

## Сертификаты НУЦ Минцифры

В комплекте TLS RSA от 6 декабря 2026 года содержится один корневой сертификат `Russian Trusted Root CA` и два выпускающих сертификата `Russian Trusted Sub CA` (2022 и 2024). Источники и SHA-256 зафиксированы в [манифесте](../assets/certificates/manifest.json). При сборке проверяются отпечатки, подписи и сроки действия всех трёх сертификатов. [Сертификаты на Госуслугах](https://www.gosuslugi.ru/crt).

Обычные соединения проверяет Chromium. При ошибке неизвестного центра сертификации браузер может дополнительно проверить имя сайта и цепочку с помощью Security.framework macOS. Единственный дополнительный якорь доверия — встроенный корневой сертификат НУЦ. Выпускающие сертификаты только помогают построить цепочку. Проверка ограничена профилем Monkey Browser. Сборка поддерживает TLS RSA. Для соединений, требующих ГОСТ TLS, нужен движок с поддержкой ГОСТ.

Чтобы обновить комплект, скачайте сертификаты с официальной страницы, сверьте SHA-256, обновите PEM-файлы и их манифест, затем повторите сборку. Обновления Chromium устанавливаются пересборкой с актуальным выпуском Electron.

## Chromium Preview 0.2 для Intel Mac

`npm run build:chromium-preview` собирает образ `dist/macOS/Monkey-Browser-0.2.2-Preview-macOS-Intel.dmg` из официального снимка Chromium 161.0.8204.0. Сценарий закрепляет ревизию и SHA-256 архива. Preview использует каталог `~/Library/Application Support/Monkey Browser Preview`. Начальный профиль получает сертификаты НУЦ для штатной проверки TLS Chromium. [Исходный проект Chromium](https://www.chromium.org/getting-involved/download-chromium/)

| Действие | Где открыть |
| --- | --- |
| Управление расширениями Manifest V3 | `chrome://extensions/`. Для локального расширения включите режим разработчика и выберите «Загрузить распакованное». [Документация Manifest V3](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3) |
| Консоль разработчика | `⌘⌥J`. Для всех панелей DevTools используйте `⌘⌥I`. [Сочетания клавиш](https://developer.chrome.com/docs/devtools/shortcuts) |
| Импорт логинов и паролей из Chrome | Экспортируйте CSV в Chrome, затем в Preview откройте `chrome://password-manager/settings` и выберите «Импорт паролей». [Формат импорта](https://support.google.com/chrome/answer/13068232) |
| Вход на сайты Google | Кнопка «Войти в Google» на новой вкладке ведёт на `accounts.google.com`. Google ограничивает доступ сторонних браузеров к Chrome Sync. [Ограничения Chrome Sync](https://blog.chromium.org/2021/01/limiting-private-api-availability-in.html) |

Preview 0.2.2 включает встроенный справочник «Клавиши и DevTools» на стартовой странице. Вкладки, окна, адресная строка и действия DevTools используют нативные сочетания Chromium для macOS. При повторных запусках Chromium применяет настройки запуска профиля. [Сочетания Chrome для macOS](https://support.google.com/chrome/answer/157179?hl=ru), [реализация клавиш Chromium](https://chromium.googlesource.com/chromium/src/+/main/docs/mac/about_hotkeys_and_keycodes.md)

В панели DevTools доступны Network, Performance, Recorder, Elements, Console, Sources, Memory, Application, Security и Lighthouse. Через `⌘⇧P` при фокусе DevTools можно открыть дополнительные разделы, например Rendering, Coverage, Network conditions, Request conditions, CSS overview, Changes и WebAuthn. Для текущей ветки проверены журнал запроса в Network, экспортируемая трасса Performance и запись с повтором действия в Recorder. [Открытые исходники DevTools](https://github.com/ChromeDevTools/devtools-frontend), [палитра команд](https://developer.chrome.com/docs/devtools/command-menu/)

Firebug повлиял на инструменты разработчика. Основой ранней реализации Chrome DevTools был открытый WebKit Web Inspector. [История Chromium](https://blog.chromium.org/2018/09/10-years-of-chrome-devtools.html?version=published), [история Firebug](https://hacks.mozilla.org/2017/10/saying-goodbye-to-firebug/)

Preview собран из ветки разработки Chromium. Обновления движка требуют пересборки образа. Его профиль отделён от версии 0.1.2 и от установленных браузеров. Для выпуска на стабильной ветке потребуется сборочная среда Chromium с полным Xcode и свободным дисковым пространством под исходники и зависимости. [Сборка Chromium для macOS](https://chromium.googlesource.com/chromium/src/+/main/docs/mac_build_instructions.md)

### Веб-стандарты и проверка совместимости

В готовом Preview на macOS 14.8.9 проверены переход с `yandex.ru` на `dzen.ru`, доверие к цепочке НУЦ и отказ для самоподписанного сертификата. Проверены локальное расширение Manifest V3, стартовая страница Chrome Web Store, фронтенд DevTools, импорт синтетического CSV в хранилище паролей и открытие страницы входа Google. Выборочный прогон WPT дал 44 успешных теста для `URLSearchParams` и Fetch Headers ([ревизия WPT](https://github.com/web-platform-tests/wpt/tree/5b1610119463e24e1bd85746b390785d829a30ef)).

| Область | Спецификации и способ проверки |
| --- | --- |
| Документы и адреса | HTML, DOM, URL и Fetch поддерживает Chromium. Для проверки используются соответствующие каталоги Web Platform Tests. [HTML](https://html.spec.whatwg.org/), [DOM](https://dom.spec.whatwg.org/), [URL](https://url.spec.whatwg.org/), [Fetch](https://fetch.spec.whatwg.org/) |
| Отображение и выполнение кода | CSS обрабатывает Blink, JavaScript выполняет V8. Для проверки применяются тесты CSS и Test262. [W3C CSS](https://www.w3.org/TR/?tag=css), [ECMA-262](https://ecma-international.org/publications-and-standards/standards/ecma-262/), [Test262](https://github.com/tc39/test262) |
| Сеть и доверие | HTTP, TLS, WebSocket и cookies относятся к сетевому стеку Chromium. В Monkey Browser дополнительно проверяются переход с IPv6 на IPv4, редиректы и цепочка НУЦ в свежем профиле. [HTTP RFC 9110](https://www.rfc-editor.org/rfc/rfc9110), [TLS RFC 8446](https://www.rfc-editor.org/rfc/rfc8446), [WebSocket RFC 6455](https://www.rfc-editor.org/rfc/rfc6455), [Cookies RFC 6265](https://www.rfc-editor.org/rfc/rfc6265) |
| Изоляция сайтов и расширения | Проверяются CSP, изоляция origin и разрешения Manifest V3. W3C WebExtensions Community Group разрабатывает общий набор API расширений. [CSP](https://www.w3.org/TR/CSP3/), [WebExtensions CG](https://www.w3.org/community/webextensions/), [WPT](https://web-platform-tests.org/) |

Результаты отдельного теста подтверждают конкретный сценарий в конкретной сборке. Для оценки полного покрытия нужны результаты полного прогона WPT и регрессионных тестов Chromium по выбранной ветке и платформе.
