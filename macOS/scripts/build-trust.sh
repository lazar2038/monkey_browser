#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
mkdir -p build
xcrun clang -arch x86_64 -mmacosx-version-min=14.0 -O2 -fobjc-arc -Wall -Wextra -Werror \
  -framework Foundation -framework Security macOS/native/verify-tls.m -o build/verify-tls
