set -e
cd "$(dirname "$0")"
export PYTHONIOENCODING=utf8 PYTHONUTF8=1 EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 EXPO_PUBLIC_SUPABASE_ANON_KEY=preview EXPO_NO_TELEMETRY=1 CI=1
python build.py
# 바뀐 시안만 다시 찍으려면 ONLY=home,day 처럼
for t in home matchday; do (cd $t; node ../../../node_modules/typescript/bin/tsc --noEmit -p . | grep "Split\|Meet\|mock/ui\|ScreenGradient\|TabHeader" || true; node ../../../node_modules/expo/bin/cli export -p web --output-dir dist >exp.log 2>&1 || cat exp.log); done
node capture.mjs C:/tmp/dgc-tools/node_modules/playwright-core C:/Users/my/AppData/Local/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe
python contrast.py > raw/contrast.txt
python compose.py
