# Monkey Browser для Windows

## Запуск и вход в Google

1. Распакуйте **весь ZIP** в отдельную папку с коротким путём, например `C:\Monkey`. Запуск из окна архива работать не будет.
2. Откройте `Monkey Browser.exe`. На стартовой странице нажмите **Войти в Google**. Для прямого перехода к аккаунту из Проводника есть `Monkey Browser - Google.exe`.
3. Проверьте, что открылась страница `https://accounts.google.com/`. После входа откройте Gmail, Диск, Календарь или YouTube в этом же профиле.

Оба загрузчика открывают обычные вкладки одного браузера. Google обрабатывает авторизацию на своём сайте. Загрузчики не запрашивают пароль и не переносят cookies между профилями. Доступ к [Chrome Sync](https://blog.chromium.org/2021/01/limiting-private-api-availability-in.html) не гарантируется.

**Для старых систем используйте только тестовые аккаунты.** Вход может быть ограничен Google. Оба движка распространяются без автоматического обновления в составе Monkey Browser. При ошибке сертификата не продолжайте вход.

## Версии

| Windows | Архитектура | Движок | Файл |
| --- | --- | --- | --- |
| XP | x86 | Supermium 150 | `Monkey-Browser-Windows-XP-x86.zip` |
| Vista | x86 | Supermium 150 | `Monkey-Browser-Windows-Vista-x86.zip` |
| 7 | x86 | Supermium 150 | `Monkey-Browser-Windows-7-x86.zip` |
| 8 | x86 | Supermium 150 | `Monkey-Browser-Windows-8-x86.zip` |
| 8.1 | x86 | Supermium 150 | `Monkey-Browser-Windows-8.1-x86.zip` |
| 10 | x64 | Chromium 162 | `Monkey-Browser-Windows-10-x64.zip` |
| 11 | x64 | Chromium 162 | `Monkey-Browser-Windows-11-x64.zip` |

В комплект входят нативные загрузчики Monkey Browser, локальная стартовая страница и готовый браузерный движок. В окне и диспетчере задач может отображаться имя Chromium или Supermium. Каждый выпуск хранит данные в локальной папке пользователя `Local AppData\Monkey Browser\Windows <версия>`. Удаление архива и распакованных файлов не удаляет этот профиль.

[Supermium 150.0.7871.289 R3.50](https://github.com/win32ss/supermium/releases/tag/v150-r350) — сторонняя сборка Chromium для [Windows XP и новее с поддержкой CPU с SSE2](https://github.com/win32ss/supermium). Для Windows 10 и 11 используется [снимок Chromium](https://www.chromium.org/getting-involved/download-chromium/) Win_x64 162.0.8236.0, ревизия 1781464. Лицензии компонентов доступны в `chrome://credits/`. Дополнительные сертификаты НУЦ в Windows-версии не устанавливаются.

## Сборка на Mac

Нужны macOS, Python 3.9+, curl, tar и zip. Из корня репозитория выполните одну из команд.

```sh
python3 Windows/build.py
python3 Windows/build.py --target XP --target 11
```

Сценарий скачивает [LLVM-MinGW 20261215](https://github.com/mstorsjo/llvm-mingw/releases/tag/20261215) и архивы движков в `build/windows/`, сверяет SHA-256, компилирует загрузчики с привязкой к версии Windows и формирует отдельные ZIP с контрольными суммами в `dist/Windows/`. Разрешения администратора не требуются. Для повторной загрузки повреждённого архива удалите только указанную в ошибке копию из кеша сборки.

Проверки при сборке охватывают целостность ZIP, архитектуру и версию PE-подсистемы, наличие страницы и перехода на Google. Загрузчики без цифровой подписи. Проверка на реальных установках Windows и авторизация в личном аккаунте не выполнялись.

[Все платформы](../README.md)
