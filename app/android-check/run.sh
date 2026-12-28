#!/bin/bash
# For GitHub's machine (.github/workflows/android.yml): starts the emulator "phone" and plays play.js in it.
# Now and then the emulator itself dies in the middle. Only then a new one is started and everything is played again from the beginning, once. A fault in the game is never tried again.
set -u
cd "$(dirname "$0")"; export PATH=$ANDROID_HOME/platform-tools:$PATH
LOG=/tmp/emulator.log

start() { # $1 = who draws, without a graphics card. swiftshader_indirect crashed the emulator (37.3.10) again and again
  rm -f $LOG.ended
  (nohup $ANDROID_HOME/emulator/emulator -avd phone -no-window -no-snapshot -no-boot-anim -gpu $1 -memory 4096 -cores 4 > $LOG 2>&1; echo "the emulator ended with code $?, $(date -u +%T)" > $LOG.ended) &
  timeout 300 adb wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done' || { echo "the emulator did not start"; cat $LOG; exit 1; }
  adb shell 'input keyevent 82; settings put global window_animation_scale 0; settings put global transition_animation_scale 0'
}

for round in 1 2; do
  [ $round = 1 ] && gpu=software || gpu=swangle
  echo "ROUND $round, -gpu $gpu"; free -m | sed -n 1,2p; start $gpu; node play.js; code=$?
  [ $code = 3 ] || exit $code
  sleep 5; echo "THE EMULATOR DIED in round $round: $(cat $LOG.ended 2>/dev/null || echo 'its program still runs')"
  tail -15 $LOG; sudo dmesg | grep -iE 'out of memory|oom|segfault|qemu' | tail -5; free -m | sed -n 1,2p
  [ -e $LOG.ended ] || exit 1
done
exit 1
