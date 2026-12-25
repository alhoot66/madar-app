import React, {useState} from 'react';
import {Linking, Pressable, Text} from 'react-native';
import {supabase} from './supabase';
import {Back, Button, Card, ErrorText, Field, Heading, Muted} from './ui';
import {BRAND, DANGER, PRIVACY_URL, SITE_URL, rtlText} from './theme';
import type {Profile} from './types';

export function Account({profile, onBack}: {profile: Profile; onBack: () => void}) {
  const isAdmin = profile.role === 'admin';
  const schoolName = profile.schools?.name ?? '';
  const expected = isAdmin ? schoolName : 'حذف';
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function remove() {
    if (confirmText.trim() !== expected) return;
    setBusy(true); setError('');
    const {error: e} = await supabase.rpc('delete_my_account');
    if (e) { setBusy(false); setError('تعذر حذف الحساب. حاول مرة أخرى.'); return; }
    await supabase.auth.signOut();
  }

  return (
    <>
      <Back onPress={onBack}/>
      <Heading>الحساب</Heading>
      <Card>
        <Muted>{profile.full_name || 'مستخدم مدار'}</Muted>
        <Muted>{schoolName}</Muted>
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_URL)}>
          <Text style={{color: BRAND, fontWeight: '700', ...rtlText}}>سياسة الخصوصية</Text>
        </Pressable>
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL(SITE_URL)}>
          <Text style={{color: BRAND, fontWeight: '700', ...rtlText}}>موقع مدار</Text>
        </Pressable>
      </Card>
      <Card style={{borderWidth: 1.5, borderColor: '#e6b8b8'}}>
        <Heading color={DANGER}>حذف الحساب</Heading>
        {isAdmin
          ? <Muted>أنت مدير المدرسة. حذف حسابك يحذف المدرسة كاملة: الفصول والطلاب والغياب والسلوك والدرجات، وحسابات جميع المعلمين والوكلاء. لا يمكن التراجع.</Muted>
          : <Muted>سيُحذف حسابك نهائيًا. تبقى سجلات المدرسة التي أدخلتَها (غياب، سلوك، درجات) منسوبة إلى مدير المدرسة.</Muted>}
        <Muted>للتأكيد اكتب: {expected}</Muted>
        <Field value={confirmText} onChangeText={setConfirmText} placeholder={expected}/>
        <Button danger label="حذف حسابي نهائيًا" onPress={remove} busy={busy} disabled={confirmText.trim() !== expected}/>
        <ErrorText>{error}</ErrorText>
      </Card>
    </>
  );
}
