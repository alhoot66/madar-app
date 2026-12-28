import React, {useEffect, useState} from 'react';
import {ActivityIndicator, KeyboardAvoidingView, Platform, SafeAreaView, ScrollView, StyleSheet, Text, View} from 'react-native';
import {StatusBar} from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import type {User} from '@supabase/supabase-js';
import {supabase} from './src/supabase';
import {Login} from './src/Login';
import {Home} from './src/Home';
import {Classes, ClassHome} from './src/Classes';
import {PickClass} from './src/PickClass';
import {Attendance} from './src/Attendance';
import {Behavior} from './src/Behavior';
import {Report} from './src/Report';
import {StudentNote} from './src/ClassNotes';
import {TodayAbsences} from './src/Today';
import {Approvals} from './src/Approvals';
import {Meetings} from './src/Meetings';
import {Account} from './src/Account';
import {Button, ErrorText, Heading, Muted} from './src/ui';
import {BG, BRAND, MUTED, rtlText} from './src/theme';
import type {Profile, Screen} from './src/types';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState('');
  const [screen, setScreen] = useState<Screen>({name: 'home'});

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({data}) => {
      if (!alive) return;
      setUser(data.session?.user ?? null);
      setLoading(false);
    });
    const {data: {subscription}} = supabase.auth.onAuthStateChange((_event, session) => {
      if (alive) setUser(session?.user ?? null);
    });
    return () => { alive = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync().catch(() => {});
  }, [loading]);

  useEffect(() => {
    if (!user) { setProfile(null); setProfileError(''); setScreen({name: 'home'}); return; }
    let alive = true;
    supabase.from('profiles').select('role,school_id,full_name,active,schools(name,school_type)').eq('user_id', user.id).single()
      .then(({data, error}) => {
        if (!alive) return;
        if (error || !data) { setProfile(null); setProfileError('لا يوجد حساب مدرسي مفعّل لهذا المستخدم.'); return; }
        setProfile(data as unknown as Profile); setProfileError('');
      });
    return () => { alive = false; };
  }, [user]);

  const go = (s: Screen) => setScreen(s);
  const home = () => setScreen({name: 'home'});

  let body: React.ReactNode = null;
  if (loading) body = <ActivityIndicator color={BRAND} style={{marginTop: 40}}/>;
  else if (!user) body = <Login/>;
  else if (!profile) body = (
    <View style={{gap: 12}}>
      {profileError ? <ErrorText>{profileError}</ErrorText> : <ActivityIndicator color={BRAND}/>}
      {!!profileError && <Muted>اطلب من إدارة المدرسة تفعيل حسابك، أو أكمل التسجيل من موقع مدار.</Muted>}
      <Button label="تسجيل الخروج" onPress={() => supabase.auth.signOut()}/>
    </View>
  );
  else if (profile.active === false) body = (
    <View style={{gap: 12}}>
      <Heading>الحساب موقوف</Heading>
      <Muted>أوقفت إدارة المدرسة هذا الحساب. تواصل مع المدير لإعادة تفعيله.</Muted>
      <Button label="تسجيل الخروج" onPress={() => supabase.auth.signOut()}/>
    </View>
  );
  else if (screen.name === 'home') body = <Home profile={profile} go={go}/>;
  else if (screen.name === 'classes') body = <Classes profile={profile} onBack={home} go={go}/>;
  else if (screen.name === 'class') body = <ClassHome profile={profile} classId={screen.classId} className={screen.className} onBack={() => go({name: 'classes'})} go={go}/>;
  else if (screen.name === 'pick') body = <PickClass schoolId={profile.school_id} manager={profile.role === 'admin' || profile.role === 'deputy' || profile.role === 'counselor'} target={screen.target} onBack={home} go={go}/>;
  else if (screen.name === 'attendance') body = <Attendance profile={profile} classId={screen.classId} className={screen.className} initialPeriod={screen.period} onBack={() => go({name: 'class', classId: screen.classId, className: screen.className})}/>;
  else if (screen.name === 'behavior') body = <Behavior profile={profile} classId={screen.classId} className={screen.className} onBack={() => go({name: 'class', classId: screen.classId, className: screen.className})}/>;
  else if (screen.name === 'report') body = <Report profile={profile} classId={screen.classId} className={screen.className} onBack={() => go({name: 'class', classId: screen.classId, className: screen.className})}/>;
  else if (screen.name === 'notes') body = <StudentNote studentId={screen.studentId} studentName={screen.studentName} onBack={() => go({name: 'class', classId: screen.classId, className: screen.className})}/>;
  else if (screen.name === 'today') body = <TodayAbsences profile={profile} onBack={home}/>;
  else if (screen.name === 'approvals') body = <Approvals profile={profile} onBack={home}/>;
  else if (screen.name === 'meetings') body = <Meetings profile={profile} onBack={home}/>;
  else if (screen.name === 'account') body = <Account profile={profile} onBack={home}/>;

  return (
    <SafeAreaView style={s.page}>
      <StatusBar style="dark"/>
      <KeyboardAvoidingView style={{flex: 1}} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          <Text style={s.title}>مَدَار</Text>
          {body}
          <Text style={s.footer}>نظام مدرسي مستقل، ولا يمثل منصة رسمية تابعة لوزارة التعليم.{'\n'}جميع الحقوق محفوظة © الأستاذ سعيد سعدي القرني</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  page: {flex: 1, backgroundColor: BG},
  content: {padding: 24, gap: 14, paddingBottom: 40},
  title: {fontSize: 40, fontWeight: '900', textAlign: 'center', color: BRAND, marginTop: 12},
  footer: {textAlign: 'center', color: MUTED, fontSize: 11, marginTop: 28, lineHeight: 20, ...rtlText, textAlignVertical: 'center'},
});
