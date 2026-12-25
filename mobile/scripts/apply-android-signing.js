#!/usr/bin/env node
// بعد expo prebuild: وقّع نسخة release بمفتاح الرفع من Codemagic، وليس بمفتاح debug.
const fs = require('fs');
const path = require('path');

const required = ['CM_KEYSTORE_PATH', 'CM_KEYSTORE_PASSWORD', 'CM_KEY_ALIAS', 'CM_KEY_PASSWORD'];
const missing = required.filter(name => !process.env[name]);
if (missing.length) {
  console.error('توقيع أندرويد غير مكتمل. المتغيرات الناقصة:', missing.join(', '));
  process.exit(1);
}
if (!fs.existsSync(process.env.CM_KEYSTORE_PATH)) {
  console.error('ملف مفتاح الرفع غير موجود:', process.env.CM_KEYSTORE_PATH);
  process.exit(1);
}

function blockAfter(source, marker, from = 0) {
  const start = source.indexOf(marker, from);
  if (start < 0) return null;
  const open = source.indexOf('{', start);
  if (open < 0) return null;
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') {
      depth--;
      if (depth === 0) return {start, open, end: i + 1, text: source.slice(start, i + 1)};
    }
  }
  return null;
}

const gradlePath = path.join(__dirname, '..', 'android', 'app', 'build.gradle');
let gradle = fs.readFileSync(gradlePath, 'utf8');

let signing = blockAfter(gradle, 'signingConfigs');
if (!signing) {
  console.error('لم يُعثر على signingConfigs في build.gradle');
  process.exit(1);
}
if (!/\brelease\s*\{/.test(signing.text)) {
  const releaseConfig = `
        release {
            storeFile file(System.getenv("CM_KEYSTORE_PATH"))
            storePassword System.getenv("CM_KEYSTORE_PASSWORD")
            keyAlias System.getenv("CM_KEY_ALIAS")
            keyPassword System.getenv("CM_KEY_PASSWORD")
        }`;
  gradle = gradle.slice(0, signing.open + 1) + releaseConfig + gradle.slice(signing.open + 1);
}

const buildTypes = blockAfter(gradle, 'buildTypes');
if (!buildTypes) {
  console.error('لم يُعثر على buildTypes في build.gradle');
  process.exit(1);
}
const release = blockAfter(gradle, 'release', buildTypes.start);
const debug = blockAfter(gradle, 'debug', buildTypes.start);
if (!release || !debug) {
  console.error('لم يُعثر على debug/release داخل buildTypes');
  process.exit(1);
}
if (!/signingConfig\s+signingConfigs\.\w+/.test(release.text)) {
  console.error('لم يُعثر على signingConfig داخل release');
  process.exit(1);
}
const updatedRelease = release.text.replace(/signingConfig\s+signingConfigs\.\w+/, 'signingConfig signingConfigs.release');
gradle = gradle.slice(0, release.start) + updatedRelease + gradle.slice(release.end);

const signingAfter = blockAfter(gradle, 'signingConfigs');
const buildTypesAfter = blockAfter(gradle, 'buildTypes');
const releaseAfter = blockAfter(gradle, 'release', buildTypesAfter.start);
const debugAfter = blockAfter(gradle, 'debug', buildTypesAfter.start);
if (!signingAfter?.text.includes('CM_KEYSTORE_PATH') || !releaseAfter?.text.includes('signingConfigs.release') || !debugAfter?.text.includes('signingConfigs.debug')) {
  console.error('فشل التحقق من إعداد التوقيع');
  process.exit(1);
}

fs.writeFileSync(gradlePath, gradle);
console.log('تم ضبط توقيع release على مفتاح الرفع');
