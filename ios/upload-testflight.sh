#!/bin/sh
set -eu

usage() {
    echo "Usage: ios/upload-testflight.sh TEAM_ID BUILD_NUMBER" >&2
    echo "Optional: set APP_BUNDLE_ID to the bundle ID registered in App Store Connect." >&2
}

if [ "$#" -ne 2 ]; then usage; exit 2; fi
team=$1
build=$2
case "$team" in *[!A-Z0-9]*|'') usage; exit 2 ;; esac
if [ "${#team}" -ne 10 ]; then usage; exit 2; fi
case "$build" in *[!0-9]*|0*|'') usage; exit 2 ;; esac

if ! xcrun --sdk iphoneos --show-sdk-path >/dev/null 2>&1; then
    echo "需要完整的 Xcode 和 iPhoneOS SDK。请先在 Xcode 的 Locations 中选中 Command Line Tools。" >&2
    exit 1
fi

root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
mkdir -p "$root/build"
out=$(mktemp -d "$root/build/testflight-$build.XXXXXX")
archive="$out/OneBiteOnePage.xcarchive"
options="$out/ExportOptions.plist"

/usr/bin/plutil -create xml1 "$options"
/usr/bin/plutil -insert method -string app-store-connect "$options"
/usr/bin/plutil -insert destination -string upload "$options"
/usr/bin/plutil -insert signingStyle -string automatic "$options"
/usr/bin/plutil -insert teamID -string "$team" "$options"
/usr/bin/plutil -insert manageAppVersionAndBuildNumber -bool NO "$options"

# Keep credentials in Xcode's signed-in account. No secrets are read from this repository.
xcodebuild archive -project "$root/OneBiteOnePage.xcodeproj" -scheme OneBiteOnePage \
    -configuration Release -destination 'generic/platform=iOS' -archivePath "$archive" \
    -allowProvisioningUpdates DEVELOPMENT_TEAM="$team" CURRENT_PROJECT_VERSION="$build" \
    PRODUCT_BUNDLE_IDENTIFIER="${APP_BUNDLE_ID:-com.magicyinyin.yikouyiye}"
xcodebuild -exportArchive -archivePath "$archive" -exportPath "$out/upload" \
    -exportOptionsPlist "$options" -allowProvisioningUpdates
