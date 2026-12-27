import React, {useState} from 'react';
import {Linking, Pressable, Text, View} from 'react-native';
import {supabase} from './supabase';
import {authError} from './authError';
import {Button, Card, ErrorText, Field, Heading, Muted, OkText} from './ui';
import {BRAND, PRIVACY_URL, RESET_URL, rtlText} from './theme';

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reset, setReset] = useState(false);
  const [sent, setSent] = useState(false);

  async function login() {
    setBusy(true); setError('');
    const typed = email.trim().replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
    const loginEmail = /^\d{6}$/.test(typed) ? `${typed}@login.madarschool.net` : typed;
    const {error: e} = await supabase.auth.signInWithPassword({email: loginEmail, password});
    if (e) setError(authError(e, 'تعذر الدخول. حاول مرة أخرى.'));
    setBusy(false);
  }

  async function sendReset() {
    setBusy(true); setError(''); setSent(false);
    const typed = email.trim().replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
    if (/^\d{6}$/.test(typed) || /@(login\.madarschool\.net|login\.madar\.invalid)$/i.test(typed)) {
      setBusy(false); setError('تدخل برقم وليس ببريد؟ اطلب كلمة مرور جديدة من مدير المدرسة.'); return;
    }
    const {error: e} = await supabase.auth.resetPasswordForEmail(email.trim(), {redirectTo: RESET_URL});
    setBusy(false);
    if (e) setError(authError(e, 'تعذر إرسال الرابط. حاول مرة أخرى.'));
    else setSent(true);
  }

  return (
    <View style={{gap: 14}}>
      <Card>
        <Heading>{reset ? 'نسيت كلمة المرور' : 'تسجيل الدخول'}</Heading>
        <Muted>ادخل ببريد المدرسة وكلمة المرور. إنشاء المدرسة وإضافة المعلمين يتم من موقع مدار.</Muted>
        <Field placeholder="البريد الإلكتروني أو رقم الدخول" autoCapitalize="none" keyboardType="email-address" autoComplete="username" value={email} onChangeText={setEmail}/>
        {!reset && <Field placeholder="كلمة المرور" secureTextEntry autoComplete="password" value={password} onChangeText={setPassword}/>}
        {reset
          ? <Button label="أرسل رابط الاستعادة" onPress={sendReset} busy={busy} disabled={!email.trim()}/>
          : <Button label="دخول" onPress={login} busy={busy} disabled={!email.trim() || !password}/>}
        {sent && <OkText>إن كان هذا البريد مسجّلًا فسيصلك رابط لاختيار كلمة مرور جديدة.</OkText>}
        <ErrorText>{error}</ErrorText>
        <Pressable accessibilityRole="button" onPress={() => { setReset(!reset); setError(''); setSent(false); }}>
          <Text style={{color: BRAND, fontWeight: '700', ...rtlText}}>{reset ? 'العودة إلى الدخول' : 'نسيت كلمة المرور؟'}</Text>
        </Pressable>
      </Card>
      <Pressable accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_URL)}>
        <Text style={{color: BRAND, fontWeight: '700', textAlign: 'center'}}>سياسة الخصوصية</Text>
      </Pressable>
    </View>
  );
}
