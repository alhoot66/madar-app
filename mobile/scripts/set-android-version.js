#!/usr/bin/env node
// يضبط versionCode من رقم بناء Codemagic، ويبقي versionName من app.json.
const fs = require('fs');
const path = require('path');

const appJsonPath = path.join(__dirname, '..', 'app.json');
const app = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
const raw = process.env.VERSION_CODE || process.env.BUILD_NUMBER || String(app.expo.android?.versionCode || 1);
const versionCode = Number(raw);
if (!Number.isInteger(versionCode) || versionCode < 1) {
  console.error('رقم الإصدار غير صالح:', raw);
  process.exit(1);
}
app.expo.android = app.expo.android || {};
app.expo.android.versionCode = versionCode;
fs.writeFileSync(appJsonPath, JSON.stringify(app, null, 2) + '\n');
console.log(`versionName=${app.expo.version} versionCode=${versionCode}`);
