import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { MotiView } from 'moti';
import { useReducedMotion } from 'react-native-reanimated';
import { night, darkStyles } from './Appearance';
import MotionSheet, { SheetInput } from './MotionSheet';

const dayKey = () => new Date().toLocaleDateString('en-CA');
const format = value => Math.round(value).toLocaleString('he-IL');

function Ring({ progress, dark }) {
  const ratio = Math.min(1, Math.max(0, progress));
  // SVG is included in Expo Go, so the dashboard remains stable in the
  // standard client as well as in a custom dev build. Skia stays optional for
  // future surfaces and is no longer on this critical render path.
  const reduced = useReducedMotion();
  return <MotiView from={reduced ? undefined : { opacity: 0.5, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'timing', duration: 720 }}>
    <Svg width={320} height={190} viewBox="0 0 320 190">
      {Array.from({ length: 81 }, (_, index) => {
        const angle = Math.PI * (1 - index / 80);
        const radius = index % 10 === 0 ? 124 : 130;
        const active = index < Math.round(ratio * 81);
        return <Line key={index} x1={160 + radius * Math.cos(angle)} y1={155 - radius * Math.sin(angle)}
          x2={160 + 149 * Math.cos(angle)} y2={155 - 149 * Math.sin(angle)}
          stroke={active ? (dark ? '#7bd1ae' : '#307b62') : (dark ? '#354941' : '#dce5df')} strokeWidth={3} strokeLinecap="round" />;
      })}
    </Svg>
  </MotiView>;
}
function Action({ title, onPress, secondary }) {
  return <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.action, secondary && s.secondary, pressed && { opacity: 0.7 }]}>
    <Text style={[s.actionText, secondary && { color: '#16745c' }]}>{title}</Text>
  </Pressable>;
}
export default function Dashboard({ nutrition, training, preferences, profile, target, navigate, shortcut, saveProfile, dark = false }) {
  const s = dark ? dashboardDark : dashboardLight;
  const [stepsOpen, setStepsOpen] = useState(false);
  const [steps, setSteps] = useState('');
  const [error, setError] = useState('');
  const today = dayKey();
  const meals = nutrition.meals.filter(meal => meal.date === today);
  const values = [0, 1, 2, 3].map(index => meals.flatMap(meal => meal.items).reduce((sum, item) =>
    sum + (Number(item.grams) || 0) * (Number(item.food.values[index]) || 0) / 100, 0));
  const sunday = new Date(); sunday.setHours(0, 0, 0, 0); sunday.setDate(sunday.getDate() - sunday.getDay());
  const completed = (training.sessions || []).filter(item => new Date(item.finishedAt) >= sunday).length;
  const stepCount = profile.steps[today] || 0;
  const recent = [...nutrition.meals].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 4);
  return <View style={[s.fill, dark && s.darkScreen]}>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.content}>
      <View style={s.greeting}>
        <Pressable accessibilityRole="button" accessibilityLabel="פתיחת הפרופיל" style={s.avatar} onPress={() => navigate(3)}>
          {profile.photo ? <Image source={{ uri: profile.photo }} style={s.avatarPhoto} /> : <Text style={s.avatarText}>{(profile.name || 'ק').slice(0, 1)}</Text>}
        </Pressable>
        <View style={s.greetingText}><Text style={[s.date, dark && s.darkMuted]}>{new Date().toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
          <Text style={[s.heading, dark && s.darkText]}>{profile.name ? 'היי, ' + profile.name : 'היום בקצב שלך'}</Text></View>
      </View>
      <View>
        <View style={s.ringWrap}><Ring dark={dark} progress={target ? values[0] / target.calories : 0} />
          <View style={s.ringCenter}><Text style={[s.caption, dark && s.darkMuted]}>קלוריות שנרשמו</Text><Text style={[s.calories, dark && s.darkText]}>{format(values[0])}</Text>
            <Text style={[s.caption, dark && s.darkMuted]}>{target ? 'מתוך ' + format(target.calories) + ' קק״ל' : 'קק״ל היום'}</Text></View>
        </View>
        {target ? <View style={s.energyFoot}><View style={s.dot} /><Text style={s.caption}>{format(Math.max(0, target.calories - values[0]))} קק״ל נותרו ליעד</Text></View>
          : <Pressable onPress={() => navigate(3)} style={s.energyFoot}><Text style={s.link}>הגדרת היעד האישי שלך ‹</Text></Pressable>}
      </View>
      <View style={s.macros}>{['חלבון', 'פחמימות', 'שומן'].map((label, index) => <View key={label} style={{flex: 1, gap: 4, alignItems: 'flex-end'}}>
        
        <Text style={[s.macroLabel, dark && s.darkMuted]}>{label}</Text><Text style={[s.macroNumber, dark && s.darkText]}>{format(values[index + 1])}<Text style={s.unit}> ג׳</Text></Text>
        <Text style={[s.macroGoal, dark && s.darkMuted]}>{target ? 'מתוך ' + [target.protein, target.carbs, target.fat][index] + ' ג׳' : 'נרשמו היום'}</Text>
        <View style={[s.bar, {width: '100%', backgroundColor: dark ? '#354941' : '#dfe6df'}]}><View style={[s.barFill, {
          backgroundColor: ['#39896c', '#cc9949', '#8178b7'][index],
          width: Math.min(100, values[index + 1] / ([target?.protein, target?.carbs, target?.fat][index] || Infinity) * 100) + '%',
        }]} /></View>
      </View>)}</View>
      <View style={s.activityGrid}>
        <Pressable style={[s.activity, s.activityFull, { backgroundColor: '#e6f0e9' }, dark && s.darkCard]} accessibilityRole="button" accessibilityLabel="עדכון צעדים היום" onPress={() => {
          setSteps(String(stepCount)); setError(''); setStepsOpen(true);
        }}>
          <Text style={s.activityIcon}>↗</Text><Text style={[s.activityTitle, dark && s.darkText]}>צעדים היום</Text>
          <Text style={[s.activityNumber, dark && s.darkText]}>{format(stepCount)}</Text><Text style={[s.caption, dark && s.darkMuted]}>מתוך {format(profile.stepTarget)}</Text>
          <View style={s.bar}><View style={[s.barFill, { width: Math.min(100, stepCount / Number(profile.stepTarget) * 100) + '%' }]} /></View>
          <Text style={s.activityNote}>עדכון ידני ‹</Text>
        </Pressable>
        <Pressable style={[s.activity, s.activityFull, dark && s.darkCard]} accessibilityRole="button" onPress={() => navigate(2, 'week')}>
          <Text style={s.activityIcon}>◷</Text><Text style={[s.activityTitle, dark && s.darkText]}>אימונים השבוע</Text>
          <Text style={[s.activityNumber, dark && s.darkText]}>{completed}<Text style={s.unit}> / {preferences.days}</Text></Text><Text style={[s.caption, dark && s.darkMuted]}>בקצב שלך</Text>
          <View style={s.weekSegments}>{Array.from({ length: Number(preferences.days) || 4 }, (_, index) => <View key={index} style={[s.segment, index < completed && s.segmentDone]} />)}</View>
          <Text style={s.activityNote}>לתוכנית השבוע ‹</Text>
        </Pressable>
      </View>
      <View style={s.sectionRow}><Text style={s.sectionTitle}>הארוחות האחרונות</Text><Pressable onPress={() => navigate(1)}><Text style={s.link}>לכל הארוחות</Text></Pressable></View>
      {recent.length ? recent.map(meal => <Pressable key={meal.id} accessibilityRole="button" style={[s.mealRow, dark && s.darkCard]} onPress={() => shortcut('meal', meal.id)}>
        {meal.photo ? <Image source={{ uri: meal.photo }} style={s.mealPhoto} /> : <View style={[s.mealPhoto, s.mealPlaceholder]}><Text style={s.link}>◌</Text></View>}
        <View style={s.mealText}><Text style={s.mealName}>{meal.name}</Text><Text style={s.caption}>{meal.time} · {meal.date === today ? 'היום' : meal.date}</Text></View>
        <Text style={s.mealCalories}>{format(meal.items.reduce((total, item) => total + item.grams * item.food.values[0] / 100, 0))}<Text style={s.unit}> קק״ל</Text></Text>
      </Pressable>) : <Pressable style={s.empty} onPress={() => shortcut('manual')}><Text style={s.caption}>הוסיפו את הארוחה הראשונה של היום</Text><Text style={s.link}>הוספת ארוחה ‹</Text></Pressable>}
    </ScrollView>
    <MotionSheet dark={dark} open={stepsOpen} onClose={() => setStepsOpen(false)} height={44}>
      <Text style={s.sectionTitle}>צעדים היום</Text><Text style={s.caption}>הזינו את מספר הצעדים מהטלפון או השעון.</Text>
      <SheetInput accessibilityLabel="מספר צעדים" keyboardType="number-pad" value={steps} onChangeText={setSteps} style={s.stepsInput} />
      {!!error && <Text style={s.error}>{error}</Text>}
      <Action title="שמירת הצעדים" onPress={async () => {
        const count = Number(steps);
        if (!steps.trim() || !Number.isInteger(count) || count < 0 || count > 200000) { setError('יש להזין מספר בין 0 ל־200,000.'); return; }
        if (await saveProfile({ ...profile, steps: { ...profile.steps, [today]: count } })) setStepsOpen(false);
      }} />
    </MotionSheet>
  </View>;
}
const s = StyleSheet.create({
  fill: { flex: 1 }, darkScreen: { backgroundColor: '#101c19' }, darkCard: { backgroundColor: '#1a2a25', borderColor: '#30443d' }, darkMacro: { backgroundColor: '#22352f' }, darkText: { color: '#eef7f0' }, darkMuted: { color: '#aebfb5' }, content: { padding: 20, paddingBottom: 210, gap: 16 },
  greeting: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }, greetingText: { gap: 4 },
  heading: { fontSize: 27, fontWeight: '700', color: '#193c30', textAlign: 'right' }, date: { fontSize: 12, color: '#839088', textAlign: 'right' },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#e4eee4', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#d3e0d3', overflow: 'hidden' }, avatarPhoto: { width: '100%', height: '100%' }, avatarText: { color: '#22634b', fontSize: 17, fontWeight: '600' },
  energy: { borderRadius: 28, padding: 18, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e5ece4' }, ringWrap: { height: 184, alignItems: 'center', justifyContent: 'center' }, ringCenter: { position: 'absolute', alignItems: 'center', gap: 2 }, energyRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }, energyText: { gap: 3 },
  calories: { fontSize: 46, fontWeight: '600', letterSpacing: -1.5, color: '#193c30', textAlign: 'center' }, caption: { fontSize: 12, lineHeight: 20, color: '#839088', textAlign: 'right' },
  energyFoot: { flexDirection: 'row-reverse', alignItems: 'center', gap: 7, paddingTop: 14, marginTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#e4eae1' }, dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#78a486' }, link: { fontSize: 12, color: '#16745c', fontWeight: '600' },
  macros: { flexDirection: 'row-reverse', gap: 8 }, macro: { flex: 1, backgroundColor: '#eaf0e7', borderRadius: 20, paddingVertical: 14, alignItems: 'center', gap: 6 },
  macroDot: { width: 5, height: 5, borderRadius: 3 }, macroLabel: { fontSize: 12, color: '#657a6d' }, macroNumber: { fontSize: 20, color: '#203c30', fontWeight: '600' }, unit: { fontSize: 11, fontWeight: '400', color: '#839088' }, macroGoal: { fontSize: 10, color: '#839088' },
  activityGrid: { gap: 12 }, activity: { flex: 1, padding: 16, borderRadius: 24, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e5ece4', gap: 7 }, activityFull: { flex: 0 },
  activityIcon: { fontSize: 24, color: '#81a18a', textAlign: 'right' }, activityTitle: { fontSize: 13, fontWeight: '600', color: '#3c5847', textAlign: 'right' }, activityNumber: { fontSize: 30, fontWeight: '600', color: '#203c30', textAlign: 'right' }, activityNote: { fontSize: 10, color: '#88a08d', textAlign: 'right', marginTop: 4 },
  bar: { height: 5, borderRadius: 3, backgroundColor: '#eef2eb', overflow: 'hidden', alignItems: 'flex-end' }, barFill: { height: 5, borderRadius: 3, backgroundColor: '#91b39c' }, weekSegments: { flexDirection: 'row-reverse', gap: 3, height: 5 }, segment: { flex: 1, backgroundColor: '#eef2eb', borderRadius: 3 }, segmentDone: { backgroundColor: '#91b39c' },
  actions: { flexDirection: 'row-reverse', gap: 10 }, action: { flex: 1, minHeight: 49, alignItems: 'center', justifyContent: 'center', borderRadius: 25, backgroundColor: '#11765b', paddingHorizontal: 12 }, secondary: { backgroundColor: '#e7eee3', borderWidth: 1, borderColor: '#dce7d7' }, actionText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  training: { height: 122, borderRadius: 22, overflow: 'hidden', backgroundColor: '#193c30' }, fullImage: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }, trainingText: { position: 'absolute', right: 16, left: 16, bottom: 14, gap: 4 }, trainingSmall: { fontSize: 10, color: '#f1f5ec', textAlign: 'right' }, trainingTitle: { fontSize: 18, fontWeight: '600', color: '#fff', textAlign: 'right' },
  sectionRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginTop: 7 }, sectionTitle: { fontSize: 18, color: '#254333', fontWeight: '600', textAlign: 'right' }, mealRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 11, backgroundColor: '#fff', borderRadius: 19, padding: 12 }, mealPhoto: { width: 49, height: 49, borderRadius: 14 }, mealPlaceholder: { backgroundColor: '#eaf0e7', alignItems: 'center', justifyContent: 'center' }, mealText: { flex: 1, gap: 4 }, mealName: { fontSize: 14, fontWeight: '600', color: '#254333', textAlign: 'right' }, mealCalories: { fontSize: 17, fontWeight: '600', color: '#254333' }, empty: { padding: 18, gap: 10, borderRadius: 20, backgroundColor: '#fff', alignItems: 'flex-end' },
  stepsInput: { minHeight: 54, borderRadius: 16, padding: 14, textAlign: 'right', color: '#254333', fontSize: 22, backgroundColor: '#fff', borderWidth: 1, borderColor: '#d6e2d2' }, error: { color: '#ab4638', fontSize: 13, textAlign: 'right' },
});
const dashboardLight = s;
const dashboardDark = darkStyles(s, {
  sectionTitle: {color: night.text}, mealName: {color: night.text}, mealCalories: {color: night.text},
  caption: {color: night.muted}, link: {color: night.accent}, activityNote: {color: night.accent},
  stepsInput: {backgroundColor: night.raised, color: night.text, borderColor: night.line},
  empty: {backgroundColor: night.surface}, bar: {backgroundColor: night.line}, segment: {backgroundColor: night.line},
});
