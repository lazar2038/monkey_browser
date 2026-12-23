"""Cross-build the Windows editions on macOS. Python 3.9+ and system tools only."""
import argparse
from hashlib import sha256
from pathlib import Path
from shutil import copyfile
import struct
from subprocess import run
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

SOURCE = Path(__file__).resolve().parent
ROOT = SOURCE.parent
BUILD = ROOT / "build/windows"
DIST = ROOT / "dist/Windows"
TOOLS = BUILD / "tools"
PACKAGES = {
    "toolchain.tar.xz": (
        "https://github.com/mstorsjo/llvm-mingw/releases/download/20261215/llvm-mingw-20261215-ucrt-macos-universal.tar.xz",
        "b4351e7d29b9b0a706802a29e9006b0c617e06608d8d781d521d463c783bf46c"),
    "supermium.zip": (
        "https://github.com/win32ss/supermium/releases/download/v150-r350/supermium_150_32_nonsetup.zip",
        "f67f4c7dd9778b2ae5d6e78e729c905f8d6797521d92690b6b414e427a8f75e8"),
    "chromium.zip": (
        "https://storage.googleapis.com/chromium-browser-snapshots/Win_x64/1781464/chrome-win.zip",
        "4a3def15007e3292c62db91484ead17afd1b26e2a2f0f423073c034ca147189e"),
}
# PE subsystem version and Windows application compatibility declaration.
# Windows 10 and 11 share the OS identifier and NT version.
TARGETS = {
    "XP": (5, 1), "Vista": (6, 0), "7": (6, 1), "8": (6, 2), "8.1": (6, 3),
    "10": (10, 0), "11": (10, 0),
}
COMPATIBILITY = {
    (6, 0): "e2011457-1546-43c5-a5fe-008deee3d3f0",
    (6, 1): "35138b9a-5d96-4fbd-8e2d-a2440225f93a",
    (6, 2): "4a2f28e3-53b9-4441-ba9c-d69d4a4a6e38",
    (6, 3): "1f676c76-80e1-4239-95bb-83d0f6d0da78",
    (10, 0): "8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a",
}
START = "Monkey Browser.exe"
GOOGLE = "Monkey Browser - Google.exe"


def digest(filename):
    value = sha256()
    with filename.open("rb") as src:
        for block in iter(lambda: src.read(1024 * 1024), b""):
            value.update(block)
    return value.hexdigest()


def fetch(name):
    url, expected = PACKAGES[name]
    output = BUILD / name
    candidate = output
    if not output.exists():
        candidate = BUILD / (name + ".part")
        run(["curl", "--proto", "=https", "--location", "--fail", "--retry", "3",
             "--continue-at", "-", "--output", candidate, url], check=True)
    if digest(candidate) != expected:
        raise ValueError(f"SHA-256 mismatch: {candidate}")
    if candidate != output:
        candidate.replace(output)
    return output


def install_tools():
    marker = TOOLS / ".verified-archive"
    checksum = PACKAGES["toolchain.tar.xz"][1]
    if marker.exists() and marker.read_text() == checksum:
        return
    bundle = fetch("toolchain.tar.xz")
    TOOLS.mkdir(exist_ok=True)
    run(["tar", "-x", "-f", bundle, "-C", TOOLS, "--strip-components", "1"], check=True)
    marker.write_text(checksum)


def manifest(target):
    version = TARGETS[target]
    compatible = "".join(f'<supportedOS Id="{{{guid}}}"/>'
                         for minimum, guid in COMPATIBILITY.items() if minimum >= version)
    return f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">
  <assemblyIdentity version="0.3.0.0" name="MonkeyBrowser.Win{target}" type="win32" processorArchitecture="*"/>
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v3">
    <security><requestedPrivileges>
      <requestedExecutionLevel level="asInvoker" uiAccess="false"/>
    </requestedPrivileges></security>
  </trustInfo>
  <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1">
    <application>{compatible}</application>
  </compatibility>
</assembly>'''


def compile_launchers(target, engine_dir, folder):
    major, minor = TARGETS[target]
    x64 = major >= 10
    machine = "x86_64" if x64 else "i686"
    compiler = TOOLS / "bin" / (machine + "-w64-mingw32-clang")
    resource_compiler = TOOLS / "bin" / (machine + "-w64-mingw32-windres")
    (folder / "compatibility.manifest").write_text(manifest(target), encoding="utf8")
    for output in (START, GOOGLE):
        desc = f"{output[:-4]} for Windows {target}"
        (folder / "target.h").write_text(
            f'#define TARGET_NAME L"{target}"\n#define ENGINE_DIR L"{engine_dir}"\n'
            f'#define DESCRIPTION "{desc}"\n', encoding="ascii")
        run([resource_compiler, "-I", SOURCE, "-I", folder,
             "-i", SOURCE / "launcher.rc", "-o", "resources.o", "-O", "coff"],
            check=True, cwd=folder)
        # No CRT, so legacy targets never import UCRT DLLs that are absent on XP.
        run([compiler, "-Os", "-Wall", "-Wextra", "-Werror", "-ffreestanding",
             "-nostdlib", "-mwindows", "-s", f"-D_WIN32_WINNT=0x{major:02x}{minor:02x}",
             "-Wl,--no-insert-timestamp", f"-Wl,--subsystem,windows:{major}.{minor}",
             "-Wl,--entry," + ("start" if x64 else "_start"),
             *(["-DGOOGLE_ENTRY"] if output == GOOGLE else []), "-I", folder,
             SOURCE / "launcher.c", "resources.o", "-lshell32", "-lshlwapi",
             "-luser32", "-lkernel32", "-o", output], check=True, cwd=folder)


def verify_pe(data, target, launcher):
    pe = struct.unpack_from("<I", data, 60)[0]
    machine = 0x8664 if TARGETS[target][0] == 10 else 0x14c
    if data[:2] != b"MZ" or struct.unpack_from("<4sH", data, pe) != (b"PE\0\0", machine):
        raise ValueError("Incorrect executable format or architecture")
    version = struct.unpack_from("<HH", data, pe + 24 + 48)
    subsystem = struct.unpack_from("<H", data, pe + 24 + 68)[0]
    if subsystem != 2 or version > TARGETS[target] or (launcher and version != TARGETS[target]):
        raise ValueError(f"Invalid GUI subsystem for Windows {target}: {version}")


def add(z, name, data):
    # Avoid host-dependent timestamps or Windows locales in archive headers.
    info = ZipInfo(name, (2026, 12, 1, 0, 0, 0))
    info.external_attr = 0o100644 << 16
    z.writestr(info, data, compress_type=ZIP_DEFLATED)


def package(target, base_zip, folder):
    modern = TARGETS[target][0] == 10
    engine_dir = "chrome-win" if modern else "Supermium"
    engine = "Chromium 162.0.8236.0" if modern else "Supermium 150.0.7871.289"
    notice = ("Тестовая сборка Chromium. Обновления устанавливаются вручную." if modern else
              "Устаревшая система. Для входа в важные аккаунты используйте поддерживаемое устройство.")
    compile_launchers(target, engine_dir, folder)
    name = f"Monkey-Browser-Windows-{target}-{'x64' if modern else 'x86'}.zip"
    output = folder / name
    copyfile(base_zip, output)
    page = (SOURCE / "welcome.html").read_text(encoding="utf8")
    page = page.replace("@TARGET@", target).replace("@ENGINE@", engine).replace("@NOTICE@", notice)
    with ZipFile(output, "a") as z:
        for exe in (START, GOOGLE):
            add(z, exe, (folder / exe).read_bytes())
        add(z, "welcome.html", page.encode("utf8"))
        add(z, "welcome.css", (SOURCE / "welcome.css").read_bytes())
        add(z, "LICENSE-Chromium.txt", (ROOT / "macOS/scripts/chromium-license.txt").read_bytes())
        add(z, "README.txt", (SOURCE / "README.md").read_text(encoding="utf8")
            .replace("\n", "\r\n").encode("utf-8-sig"))
    with ZipFile(output) as z:
        verify_pe(z.read(engine_dir + "/chrome.exe"), target, False)
        for exe in (START, GOOGLE):
            data = z.read(exe)
            verify_pe(data, target, True)
            if ("https://accounts.google.com/".encode("utf-16-le") in data) != (exe == GOOGLE):
                raise ValueError(f"Wrong Google entry point in {exe}")
        if b'https://accounts.google.com/' not in z.read("welcome.html"):
            raise ValueError("Missing Google sign-in link")
        broken = z.testzip()
        if broken is not None:
            raise ValueError(f"Damaged ZIP member: {broken}")
    checksum = digest(output)
    output.replace(DIST / name)
    (DIST / (name + ".sha256")).write_text(f"{checksum}  {name}\n", encoding="ascii")
    print(name, checksum, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", choices=TARGETS, action="append", help="Build only this Windows edition")
    args = parser.parse_args()
    BUILD.mkdir(parents=True, exist_ok=True)
    DIST.mkdir(parents=True, exist_ok=True)
    install_tools()
    for modern, name in [(False, "supermium.zip"), (True, "chromium.zip")]:
        targets = [t for t in args.target or TARGETS if (TARGETS[t][0] == 10) == modern]
        if not targets:
            continue
        with TemporaryDirectory(dir=BUILD) as directory:
            folder = Path(directory)
            base = folder / "runtime.zip"
            archive = fetch(name)
            # Omit the vendor's separate setup, test tools and alternative launch scripts.
            omit = ["chrome-win/interactive_ui_tests.exe", "chrome-win/setup.exe"] if modern else [
                "setup.exe", "Supermium/*.cmd", "Supermium/uninstall.exe"]
            run(["zip", "-q", "-d", archive, *omit, "--out", base], check=True, cwd=folder)
            for target in targets:
                package(target, base, folder)


if __name__ == "__main__":
    main()
