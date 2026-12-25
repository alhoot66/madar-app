#!/usr/bin/env bash
# يرفع ملف AAB إلى المسار الداخلي كمسودة فقط إذا كانت بيانات حساب الخدمة موجودة.
set -euo pipefail

AAB=$(ls mobile/android/app/build/outputs/bundle/release/*.aab | head -1)
if [ -z "${AAB}" ]; then
  echo "لم يُعثر على ملف AAB"
  exit 1
fi
echo "AAB: ${AAB}"

if [ -z "${GOOGLE_PLAY_SERVICE_ACCOUNT_CREDENTIALS:-}" ]; then
  echo "لم يُضبط GOOGLE_PLAY_SERVICE_ACCOUNT_CREDENTIALS. البناء نجح، ويمكن تنزيل ملف AAB ورفعه يدويًا إلى Play Console."
  exit 0
fi

google-play bundles publish \
  --credentials @env:GOOGLE_PLAY_SERVICE_ACCOUNT_CREDENTIALS \
  --bundle "${AAB}" \
  --track internal \
  --draft
echo "رُفع AAB إلى المسار الداخلي كمسودة."
