#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build/ios-tests
work=$(mktemp -d "$PWD/build/ios-tests/run.XXXXXX")
trap 'rm -r "$work"' EXIT
plutil -lint iOS/Info.plist iOS/MonkeyBrowser.xcodeproj/project.pbxproj
xcrun clang -fobjc-arc -Wall -Wextra -Werror -framework Foundation \
    iOS/tests/BrowserURLTests.m -o "$work/urls"
"$work/urls"
app="$work/CatalystTests.app"
mkdir -p "$app/Contents/MacOS"
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
    <key>CFBundleIdentifier</key><string>io.github.lazar2038.monkeybrowser.ios.tests</string>
    <key>CFBundleExecutable</key><string>Check</string>
    <key>CFBundleName</key><string>Monkey Browser UI Tests</string>
    <key>CFBundlePackageType</key><string>APPL</string>
    <key>LSUIElement</key><true/>
    <key>CFBundleVersion</key><string>1</string>
</dict></plist>
PLIST
sdk=$(xcrun --sdk macosx --show-sdk-path)
frameworks="$sdk/System/iOSSupport/System/Library/Frameworks"
xcrun clang -target "$(uname -m)-apple-ios15.0-macabi" -fobjc-arc -fblocks -Wall -Wextra -Werror \
    -isysroot "$sdk" -iframework "$frameworks" -Wl,-F,"$frameworks" \
    -framework Foundation -framework CoreGraphics -framework UIKit -framework WebKit -framework SafariServices \
    iOS/tests/CatalystTests.m -o "$app/Contents/MacOS/Check"
codesign --force -s - "$app"
python3 - "$app/Contents/MacOS/Check" <<'PY'
import subprocess, sys
subprocess.run([sys.argv[1]], check=True, timeout=30)
PY
