#!/usr/bin/env python3
"""Compile unsigned iPhone binaries. The CLT mode is an experimental ABI check."""
import argparse
import hashlib
from pathlib import Path
import plistlib
import re
import shutil
import subprocess
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
BUILD = HERE.parent / 'build' / 'ios'
OUTPUT = HERE.parent / 'dist' / 'iOS'
MAJORS = [*range(7, 19), 26, 27]


def run(*args):
    return subprocess.run(args, check=True, stdout=subprocess.PIPE, text=True).stdout.strip()


def import_files(work, major):
    # Public iPhone framework install names. These are import declarations only.
    # No framework executable or substitute implementation is shipped.
    objc = ('__objc_empty_cache _objc_msgSend _objc_msgSendSuper2 _objc_autoreleasePoolPop '
            '_objc_autoreleasePoolPush _objc_autoreleaseReturnValue _objc_retain _objc_release '
            '_objc_retainAutoreleasedReturnValue _objc_storeStrong').split()
    if major >= 8:
        objc.append('_objc_alloc')
    if major >= 9:
        objc.append('_objc_unsafeClaimAutoreleasedReturnValue')
    if major >= 12:
        objc.extend(['_objc_alloc_init', '_objc_opt_class'])
    if major >= 16:
        objc.extend(f'_objc_{action}_x{x}' for action in ('release', 'retain') for x in range(29))
        objc.append('_objc_claimAutoreleasedReturnValue')
    libs = {
        'libSystem': ('/usr/lib/libSystem.B.dylib', 'dyld_stub_binder ___stack_chk_fail ___stack_chk_guard', ''),
        'libobjc': ('/usr/lib/libobjc.A.dylib', ' '.join(objc), 'NSObject'),
        'CoreFoundation': ('', '___CFConstantStringClassReference', 'NSArray NSURL NSConstantArray'),
        'Foundation': ('', '_NSStringFromClass', 'NSCharacterSet NSURLRequest'),
        'CoreGraphics': ('', '_CGRectGetMaxY _CGRectZero', ''),
        'UIKit': ('', '_UIApplicationMain', 'UIApplication UIButton UIColor UIFont UILabel UIResponder '
                  'UIScreen UIScrollView UITextField UIViewController UIWindow' + (' UIWebView' if major == 7 else '')),
    }
    if major >= 8:
        libs['WebKit'] = ('', '', 'WKWebView WKWebViewConfiguration')
    if major >= 9:
        libs['SafariServices'] = ('', '', 'SFSafariViewController')
    for name, (location, symbols, classes) in libs.items():
        location = location or f'/System/Library/Frameworks/{name}.framework/{name}'
        lines = ['--- !tapi-tbd', 'tbd-version: 4', 'targets: [ arm64-ios ]',
                 f"install-name: '{location}'", 'exports:', '  - targets: [ arm64-ios ]']
        if symbols:
            lines.append('    symbols: [ ' + ', '.join(symbols.split()) + ' ]')
        if classes:
            lines.append('    objc-classes: [ ' + ', '.join(classes.split()) + ' ]')
        stub = work / f'{name}.tbd'
        stub.write_text('\n'.join(lines + ['...', '']))
        yield stub


def experimental(work, major):
    version = f'{major}.0'
    sdk = Path(run('xcrun', '--sdk', 'macosx', '--show-sdk-path'))
    support = sdk / 'System/iOSSupport/System/Library/Frameworks'
    if not (support / 'UIKit.framework').exists():
        raise SystemExit('The CLT test requires local Mac Catalyst headers.')
    app = work / 'MonkeyBrowser.app'
    app.mkdir()
    preprocessed, obj, binary = work / 'main.mi', work / 'main.o', app / 'MonkeyBrowser'
    # The preprocessor sees Apple's local public arm64 Catalyst headers. Only the
    # compilation phase selects the CPU ABI, target and availability checks.
    flags = ['-fobjc-arc', '-fblocks', '-Wall', '-Wextra', '-Oz', '-Werror=unguarded-availability']
    run('xcrun', 'clang', '-target', 'arm64-apple-ios18.0-macabi', *flags,
        '-isysroot', sdk, '-iframework', support, f'-DMB_MAJOR={major}', '-E', HERE / 'main.m', '-o', preprocessed)
    run('xcrun', 'clang', '-target', f'arm64-apple-ios{version}', *flags, '-isysroot', work,
        '-c', preprocessed, '-o', obj)
    # SDK 0.0 means unknown. Never claim that an iPhoneOS SDK was used here.
    run('xcrun', 'ld', '-arch', 'arm64', '-platform_version', 'ios', version, '0.0',
        '-o', binary, obj, *import_files(work, major), '-no_adhoc_codesign')
    info = plistlib.loads((HERE / 'Info.plist').read_bytes())
    info.update(CFBundleExecutable=binary.name, CFBundleIdentifier='io.github.lazar2038.monkeybrowser.ios',
                CFBundleSupportedPlatforms=['iPhoneOS'], UIDeviceFamily=[1], MinimumOSVersion=version,
                CFBundleIcons={'CFBundlePrimaryIcon': {'CFBundleIconFiles': ['AppIcon60x60']}})
    if major < 13:
        del info['UIApplicationSceneManifest']
    (app / 'Info.plist').write_bytes(plistlib.dumps(info))
    for scale in (2, 3):
        shutil.copyfile(HERE / 'Assets.xcassets/AppIcon.appiconset' / f'Icon-{60 * scale}.png',
                        app / f'AppIcon60x60@{scale}x.png')
    shutil.copyfile(HERE / 'Default-568h@2x.png', app / 'Default-568h@2x.png')
    return app


def xcode(work, major):
    if int(run('xcrun', '--sdk', 'iphoneos', '--show-sdk-version').split('.')[0]) < major:
        raise SystemExit(f'iOS {major} requires a newer iPhoneOS SDK.')
    info = plistlib.loads((HERE / 'Info.plist').read_bytes())
    if major < 13:
        del info['UIApplicationSceneManifest']
    source = work / 'Input.plist'
    source.write_bytes(plistlib.dumps(info))
    run('xcodebuild', '-project', HERE / 'MonkeyBrowser.xcodeproj', '-target', 'MonkeyBrowser',
        '-configuration', 'Release', '-sdk', 'iphoneos', f'IPHONEOS_DEPLOYMENT_TARGET={major}.0',
        f'INFOPLIST_FILE={source}', f'CONFIGURATION_BUILD_DIR={work}', f'OBJROOT={work}/obj', f'SYMROOT={work}/products',
        'CODE_SIGNING_ALLOWED=NO', 'ARCHS=arm64', 'build')
    return work / 'MonkeyBrowser.app'


def package(app, major, mode):
    info = plistlib.loads((app / 'Info.plist').read_bytes())
    binary = app / info['CFBundleExecutable']
    header = run('xcrun', 'vtool', '-show-build', binary)
    imports = run('xcrun', 'otool', '-L', binary)
    if not (run('xcrun', 'lipo', '-archs', binary) == 'arm64'
            and info['MinimumOSVersion'] == f'{major}.0'
            and ('platform IOS\n' in header or 'LC_VERSION_MIN_IPHONEOS' in header)
            and re.search(rf'(?:minos|version) {major}\.0\s', header)
            and 'UIKit.framework/UIKit' in imports
            and ('WebKit.framework/WebKit' in imports) == (major >= 8)
            and ('SafariServices.framework/SafariServices' in imports) == (major >= 9)
            and '/System/iOSSupport/' not in imports and 'https://accounts.google.com/ServiceLogin' in run('strings', binary)):
        raise SystemExit(f'Unverified binary for iOS {major}: {header}\n{imports}')
    archive = OUTPUT / f'Monkey-Browser-iOS-{major}-arm64-{mode}-unsigned.ipa'
    with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED) as z:
        for item in sorted(app.rglob('*')):
            if item.is_file():
                z.write(item, Path('Payload') / app.name / item.relative_to(app))
    with zipfile.ZipFile(archive) as z:
        if z.testzip() is not None:
            raise SystemExit(f'Archive error in {archive}')
    print(f'{archive.name} OK', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('versions', nargs='*', type=int, help='target major versions, default all')
    parser.add_argument('--clt-experimental', action='store_true', help='compile without the iPhoneOS SDK for ABI inspection only')
    args = parser.parse_args()
    BUILD.mkdir(parents=True, exist_ok=True)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    mode = 'experimental' if args.clt_experimental else 'xcode'
    for major in args.versions or MAJORS:
        if major not in MAJORS:
            parser.error(f'Invalid major version {major}')
        with tempfile.TemporaryDirectory(prefix=f'ios-{major}-', dir=BUILD) as temporary:
            app = (experimental if args.clt_experimental else xcode)(Path(temporary), major)
            package(app, major, mode)
    hashes = [f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n' for p in sorted(OUTPUT.glob('*.ipa'))]
    (OUTPUT / 'SHA256SUMS').write_text(''.join(hashes))


if __name__ == '__main__':
    main()
