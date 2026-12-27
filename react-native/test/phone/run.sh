#!/bin/bash
# Presses through the app on the phone that is running (an Android emulator or an iPhone simulator): run.sh <built app>
cd "$(dirname "$0")" || exit 1
mkdir -p out
node server.mjs > out/server.log 2>&1 &
SERVER=$!
if [[ "$1" == *.apk ]]; then
  adb install -r "$1" || exit 1
  adb shell settings put secure show_ime_with_hard_keyboard 1
  adb logcat -c
else
  xcrun simctl install booted "$1" || exit 1
  # The first web view of a phone that has just started takes a while on a busy machine: Safari has it over with.
  xcrun simctl openurl booted http://localhost:8099/photo.jpg; sleep 20; xcrun simctl io booted screenshot out/0-safari.png
fi
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_DRIVER_STARTUP_TIMEOUT=300000
~/.maestro/bin/maestro test --debug-output out/maestro flow.yaml; ENDED=$?
if [[ "$1" == *.apk ]]; then adb exec-out screencap -p > out/end.png; adb logcat -d | grep -iE "chromium|ReactNativeJS|AndroidRuntime|FATAL" | tail -200 > out/phone.log; else xcrun simctl io booted screenshot out/end.png; xcrun simctl spawn booted log show --last 6m --style compact --predicate 'process == "Markuptest" OR process CONTAINS "WebContent" OR process CONTAINS "WebKit"' 2>/dev/null | tail -2500 > out/phone.log; fi
kill $SERVER
exit $ENDED
