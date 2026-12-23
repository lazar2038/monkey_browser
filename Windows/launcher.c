// Win32 bootstrapper. No C runtime or WebView is needed, even on XP.
#define UNICODE
#define _UNICODE
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shlobj.h>
#include <shlwapi.h>
#include "target.h"

static WCHAR command[4096], base[MAX_PATH], browser[MAX_PATH], profile[MAX_PATH];
static STARTUPINFOW startup;
static PROCESS_INFORMATION process;

static void fail(LPCWSTR reason) {
    MessageBoxW(NULL, reason, L"Monkey Browser · Windows " TARGET_NAME, MB_OK | MB_ICONERROR);
    ExitProcess(1);
}

static void append(LPCWSTR value) {
    static unsigned int used;
    for (; *value; ++value) {
        if (used >= ARRAYSIZE(command) - 1) fail(L"Слишком длинный путь к браузеру.");
        command[used++] = *value;
    }
    command[used] = 0;
}

void start(void) {
    DWORD length = GetModuleFileNameW(NULL, base, ARRAYSIZE(base));
    if (!length || length >= ARRAYSIZE(base) || !PathRemoveFileSpecW(base) ||
        !PathCombineW(browser, base, ENGINE_DIR L"\\chrome.exe") ||
        !PathFileExistsW(browser)) {
        fail(L"Распакуйте ZIP целиком в папку с коротким именем и повторите запуск.");
    }

    // LOCALAPPDATA is not always present in XP's environment.
    if (FAILED(SHGetFolderPathW(NULL, CSIDL_LOCAL_APPDATA | CSIDL_FLAG_CREATE,
                                NULL, SHGFP_TYPE_CURRENT, profile)) ||
        !PathAppendW(profile, L"Monkey Browser\\Windows " TARGET_NAME)) {
        fail(L"Не удалось определить папку профиля.");
    }

    // Nothing from the caller's command line is passed through to the engine.
    append(L"\"");
    append(browser);
    append(L"\" --no-first-run --no-default-browser-check --user-data-dir=\"");
    append(profile);
    append(L"\" ");
#ifdef GOOGLE_ENTRY
    append(L"https://accounts.google.com/");
#else
    static WCHAR home[MAX_PATH], url[2048];
    DWORD capacity = ARRAYSIZE(url);
    if (!PathCombineW(home, base, L"welcome.html") || !PathFileExistsW(home) ||
        FAILED(UrlCreateFromPathW(home, url, &capacity, 0))) {
        fail(L"Не найдена стартовая страница. Распакуйте ZIP целиком.");
    }
    append(L"\"");
    append(url);
    append(L"\"");
#endif

    startup.cb = sizeof(startup);
    if (!CreateProcessW(browser, command, NULL, NULL, FALSE, 0, NULL, base, &startup, &process)) {
        fail(L"Не удалось запустить браузер. Проверьте версию Windows, разрядность и содержимое папки.");
    }
    CloseHandle(process.hThread);
    CloseHandle(process.hProcess);
    ExitProcess(0);
}
