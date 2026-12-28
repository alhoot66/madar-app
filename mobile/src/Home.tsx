import React from 'react';
import {Linking, Pressable, Text} from 'react-native';
import {Tile, Heading, Muted, Button, Card} from './ui';
import {BRAND, PRIVACY_URL, isManager, roleLabel, rtlText} from './theme';
import type {Profile, Screen} from './types';
import {supabase} from './supabase';
import {CurrentPeriod} from './CurrentPeriod';

export function Home({profile, go}: {profile: Profile; go: (s: Screen) => void}) {
  const manager = isManager(profile.role);
  const girls = profile.schools?.school_type === 'girls';
  return (
    <>
      <Heading>{manager ? 'مَدَار الإدارة' : (girls ? 'مَدَار المعلمة' : 'مَدَار المعلم')}</Heading>
      <Muted>{profile.schools?.name || 'المدرسة'} — {roleLabel(profile.role, girls)}</Muted>
      {!manager && <CurrentPeriod profile={profile} go={go}/>}
      {manager && <Tile label="غياب اليوم" hint="من سُجّل غائبًا أو متأخرًا اليوم" onPress={() => go({name: 'today'})}/>}
      <Tile label={manager ? 'الفصول والطلاب' : 'فصولي وملاحظات الطلاب'} hint="الأسماء والملاحظات وتسجيل الغياب والسلوك" onPress={() => go({name: 'classes'})}/>
      <Tile label="الحضور والغياب" hint="رصد الحضور بالحصة" onPress={() => go({name: 'pick', target: 'attendance'})}/>
      <Tile label="السلوك والمواظبة" hint="ملاحظات السلوك والنقاط" onPress={() => go({name: 'pick', target: 'behavior'})}/>
      <Tile label="التقارير" hint="تقرير الغياب الشهري ومشاركته" onPress={() => go({name: 'pick', target: 'report'})}/>
      <Tile label={manager ? 'الاعتمادات' : 'طلب اعتماد'} hint={manager ? 'اعتماد طلبات المعلمين أو رفضها' : 'إرسال طلب ومتابعة حالته'} onPress={() => go({name: 'approvals'})}/>
      <Tile label="قاعة الاجتماعات" hint={manager ? 'إرسال المهام للمعلمين ومتابعتها' : 'المهام المرسلة إليك'} onPress={() => go({name: 'meetings'})}/>
      <Tile label="الحساب" hint="الخصوصية وحذف الحساب" onPress={() => go({name: 'account'})}/>
      {manager && (
        <Card>
          <Muted>الجداول والاختبارات ومتابعة المعلمين وإعدادات المدرسة تُدار من موقع مدار على المتصفح.</Muted>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL('https://manager.madarschool.net')}>
            <Text style={{color: BRAND, fontWeight: '700', ...rtlText}}>فتح موقع مدار</Text>
          </Pressable>
        </Card>
      )}
      <Pressable accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_URL)}>
        <Text style={{color: BRAND, fontWeight: '700', textAlign: 'center'}}>سياسة الخصوصية</Text>
      </Pressable>
      <Button label="تسجيل الخروج" onPress={() => supabase.auth.signOut()}/>
    </>
  );
}
