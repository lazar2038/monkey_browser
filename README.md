# Monkey Browser

| Платформа | Доступные версии |
| --- | --- |
| [iOS](iOS/) | Сборки для iPhone пока нет |
| [macOS](macOS/) | Monkey Browser, Chromium Preview и Legacy для OS X Lion на Intel Mac |
| [Windows](Windows/) | Сборки для Windows пока нет |
| [Android](Android/) | Сборки для Android пока нет |

## Сборка для Mac

Запускайте команды из корня репозитория. Установочные образы и приложения появятся в `dist/macOS/`.

| Версия | Система | Команда |
| --- | --- | --- |
| Monkey Browser 0.1.2 | macOS 14 Sonoma, Intel | `npm run build:mac` |
| Monkey Browser Preview 0.2.2 | macOS 14 Sonoma, Intel | `npm run build:chromium-preview` |
| Monkey Browser iOS 124 Legacy | OS X 10.7 Lion, Intel | `npm run build:lion` |

Для Legacy рекомендуется OS X 10.7.5. Движок Chromium 124 устарел. Не вводите в этой версии пароли и платёжные данные.

[Установка и сборка на Mac](macOS/README.md) · [Сертификаты НУЦ](assets/certificates/manifest.json)
