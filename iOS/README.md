# Monkey Browser для iPhone

[Все платформы](../README.md) · [Проект Xcode](MonkeyBrowser.xcodeproj/) · [Исходный код](main.m)

В приложении есть адресная строка с поиском, переходы назад и вперёд, обновление, домашняя страница и кнопка **«Войти в Google»**. На стартовой странице доступны Gmail, Диск, YouTube, Документы, Календарь и Фото.

## Что собрано

В `dist/iOS/` локально созданы **14 экспериментальных архивов IPA без подписи**. Внутри каждого находится отдельный исполняемый файл ARM64 с указанным минимумом iOS. Исходный код общий. Движок предоставляет система.

| Минимальная версия iOS | Просмотр сайтов | Вход и сервисы Google |
| --- | --- | --- |
| 7 | UIWebView | Переход в Safari |
| 8 | WKWebView | Переход в Safari |
| 9, 10, 11, 12 | WKWebView | Окно Safari в приложении |
| 13, 14, 15, 16, 17, 18, 26, 27 | WKWebView и UIScene | Окно Safari в приложении |

На iPhone 5s применимы только версии 7–12. Apple выпустила [iPhone 5s с iOS 7 и 64-битным процессором](https://www.apple.com/ca/newsroom/2013/09/10Apple-Announces-iPhone-5s-The-Most-Forward-Thinking-Smartphone-in-the-World/) и включила его в [список устройств для iOS 12](https://support.apple.com/en-us/118387). Более новые цели предназначены для следующих поколений iPhone. [Выпуски iOS](https://support.apple.com/en-us/100100).

**Эти архивы нельзя напрямую установить на iPhone.** На сборочном Mac нет Xcode с iPhoneOS SDK. Для экспериментальной компиляции использованы локальные заголовки Mac Catalyst, Apple Clang для ARM64 iOS и описания импортов системных библиотек. Версия SDK в исполняемых файлах не задана. Для установки нужно заново собрать приложение с совместимым iPhoneOS SDK и подписать его для устройства. Работа на реальном iPhone и прохождение входа с аккаунтом пока не проверены.

## Вход в Google

Кнопка ведёт на [страницу входа Google](https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fmyaccount.google.com%2F). Для доступа к сервисам после входа используйте ссылки на стартовой странице. На iOS 9 и новее они открываются через [SFSafariViewController](https://developer.apple.com/documentation/safariservices/sfsafariviewcontroller/), на iOS 7–8 в Safari. Приложение не получает пароль или cookies Safari. В обычной вкладке WebKit авторизация не переносится автоматически. Для стороннего сайта с кнопкой «Войти через Google» может потребоваться открыть сам сайт в Safari.

[Google ограничивает OAuth во встроенных WebView](https://developers.googleblog.com/en/upcoming-security-changes-to-googles-oauth-20-authorization-endpoint-in-embedded-webviews/). На старых iOS отдельные сайты и авторизация могут быть недоступны даже в Safari. Не вводите конфиденциальные данные на устаревших устройствах.

## Сборка и проверка

Откройте `iOS/MonkeyBrowser.xcodeproj` в Xcode. Выберите цель `MonkeyBrowser`, укажите команду разработчика в Signing & Capabilities, уникальный Bundle Identifier и совместимое устройство. Стандартная цель проекта — iOS 15. Для других версий выберите [совместимые Xcode и SDK](https://developer.apple.com/xcode/system-requirements). При сборке для систем до iOS 13 сценарий `build.py` исключает манифест сцен. В современных версиях используется [жизненный цикл UIScene](https://developer.apple.com/documentation/uikit/transitioning-to-the-uikit-scene-based-life-cycle).

Команды выполняются из корня репозитория. Пример сборки без подписи через Xcode с подходящим SDK для iOS 15–18, 26 и 27.

```sh
python3 iOS/build.py 15 16 17 18 26 27
```

Экспериментальная сборка всех 14 целей на Intel Mac с Command Line Tools и заголовками Mac Catalyst, проверка маршрутизации и контрольных сумм.

```sh
python3 iOS/build.py --clt-experimental
sh iOS/tests/test.sh
(cd dist/iOS && shasum -a 256 -c SHA256SUMS)
```

Сценарий проверяет архитектуру, платформу, минимальную версию iOS, список связанных фреймворков, адрес Google в бинарном файле и целостность ZIP. Тесты на Mac проверяют обработку адресов, размеры элементов на экране 320 × 568 и переходы по кнопкам через Mac Catalyst. Для проверки кнопок используется перехват вызова перед открытием Safari без сетевых запросов и ввода учётных данных.
