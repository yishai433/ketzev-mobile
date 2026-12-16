import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Image, KeyboardAvoidingView, NativeModules, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import NutritionScreen, { NativeTabBar } from './NutritionScreen';
import trainingCatalog from './native-assets/training.json';
import media from './exercise-media';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import MotionSheet, { SheetInput } from './MotionSheet';
import Dashboard from './Dashboard';
import { ThemeContext, useDarkTheme, darkStyles, night } from './Appearance';
import { Screen } from './NativeUI';
import Animated, { FadeInRight, useReducedMotion } from 'react-native-reanimated';

const prefix = 'ketzev.preview.';
const storage = {
  nutrition: prefix + 'ketzev.nutrition.local.v1',
  training: prefix + 'ketzev.training.design.v1',
  preferences: prefix + 'ketzev.preferences.design.v1',
  pairing: prefix + 'ketzev.gemini.pairing.v1',
  profile: 'ketzev.native.profile.v1',
};
const defaults = { avatar: 'female', goal: 'maintain', level: 'beginner', place: 'gym', days: 4, theme: 'light' };
const profileDefaults = { name: '', age: '', height: '', weight: '', activity: '1.375', stepTarget: '8000', steps: {} };
const weekdays = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const dateKey = () => new Date().toLocaleDateString('en-CA');
const copy = value => JSON.parse(JSON.stringify(value));
const numeric = value => Number(String(value).replace(',', '.'));
const format = value => Math.round(value).toLocaleString('he-IL');
const groups = trainingCatalog.groups;
const preferencesTheme = useDarkTheme;

function Button({ title, onPress, primary, selected, disabled, compact = false }) {
  const dark = preferencesTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.button, compact && s.compactButton, dark && s.darkButton, primary && s.primary, selected && (dark ? s.darkSelected : s.selected), (disabled || pressed) && { opacity: 0.65 }]}>
    <Text style={[s.buttonText, dark && s.darkButtonText, primary && { color: '#fff' }]}>{title}</Text>
  </Pressable>;
}
function Input({ label, value, onChangeText, numeric: isNumeric, ...props }) {
  const dark = preferencesTheme();
  return <View style={s.field}><Text style={[s.small, dark && s.darkSmall]}>{label}</Text>
    <SheetInput accessibilityLabel={label} value={String(value ?? '')} onChangeText={onChangeText}
      keyboardType={isNumeric ? 'decimal-pad' : 'default'} style={[s.input, dark && s.darkInput]} {...props} /></View>;
}
function Heading({ title, back, action }) {
  const dark = preferencesTheme();
  return <View style={s.heading}><Text style={[s.title, dark && s.darkTitle]}>{title}</Text>
    <View style={s.headingAction}>{back ? <Pressable accessibilityRole="button" accessibilityLabel="חזרה" onPress={back}
      style={({pressed}) => [s.backCircle, dark && s.darkButton, pressed && {opacity: 0.7}]}>
      <Text style={[s.buttonText, dark && s.darkButtonText, {fontSize: 23}]}>›</Text></Pressable> : action}</View></View>;
}
function SettingRow({ title, subtitle, onPress }) {
  const dark = preferencesTheme();
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.settingRow, dark && s.darkSettingRow, pressed && { backgroundColor: dark ? '#263b34' : '#eaf0e7' }]}>
    <View style={{ flex: 1, gap: 4 }}><Text style={[s.body, dark && s.darkBody]}>{title}</Text>{!!subtitle && <Text style={[s.small, dark && s.darkSmall]}>{subtitle}</Text>}</View>
    <Text style={{ color: '#91a194', fontSize: 24 }}>‹</Text>
  </Pressable>;
}
function Photo({ exercise, avatar, style }) {
  const [width, setWidth] = useState(0);
  const item = media[exercise?.id];
  const source = exercise?.photo ? { uri: exercise.photo } : item?.source || require('./native-assets/gym-hero.jpg');
  const frames = exercise?.photo ? 1 : item?.frames || 1;
  const frame = frames === 2 && avatar === 'male' ? 1 : 0;
  return <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={[s.photo, style]}>
    <Image source={source} resizeMode="cover" style={{
      position: 'absolute', left: -frame * width, top: 0, width: width * frames, height: '100%',
    }} />
  </View>;
}
function energy(profile, preferences) {
  const weight = numeric(profile.weight), height = numeric(profile.height), age = numeric(profile.age);
  if (!(weight >= 30 && weight <= 350 && height >= 100 && height <= 230 && age >= 18 && age <= 100)) return null;
  const bmi = weight / ((height / 100) ** 2);
  const rest = 10 * weight + 6.25 * height - 5 * age + (preferences.avatar === 'male' ? 5 : -161);
  const maintenance = Math.round(rest * numeric(profile.activity));
  const adjustment = { lose: -300, gain: 250, strength: 250, maintain: 0, health: 0 }[preferences.goal] || 0;
  const calories = Math.max(Math.round(rest), maintenance + (bmi < 18.5 && adjustment < 0 ? 0 : adjustment));
  return { bmi, rest, maintenance, calories, protein: Math.round(calories * 0.25 / 4), carbs: Math.round(calories * 0.45 / 4), fat: Math.round(calories * 0.3 / 9) };
}

function Training({ data, save, preferences, initialRoute = 'browse', active, onExit, dark = false }) {
  const s = dark ? nativeDark : nativeLight;
  const reduceMotion = useReducedMotion();
  const [route, setRoute] = useState(initialRoute);
  const [group, setGroup] = useState(null);
  const [plan, setPlan] = useState(null);
  const [selectedGroups, setSelectedGroups] = useState([]);
  const [detail, setDetail] = useState(null);
  const [custom, setCustom] = useState(null);
  const [run, setRun] = useState(null);
  const [clock, setClock] = useState(Date.now());
  const [restEnd, setRestEnd] = useState(null);
  const all = [...trainingCatalog.exercises, ...(data.custom || [])];
  const find = id => all.find(exercise => exercise.id === id) || { id, name: 'תרגיל אישי', group: 'back', equipment: 'אישי' };
  useEffect(() => {
    if (!active) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (route === 'browse') { onExit(); return true; }
      if (route === 'run') {
        Alert.alert('לצאת מהאימון?', 'ההתקדמות באימון הנוכחי תיסגר.', [{ text: 'להישאר', style: 'cancel' }, { text: 'יציאה', onPress: () => { setRun(null); setRoute('browse'); } }]);
        return true;
      }
      if (['groups', 'exercises', 'editor'].includes(route)) {
        Alert.alert('לצאת מהעריכה?', 'השינויים שלא נשמרו ייסגרו.', [{ text: 'להישאר', style: 'cancel' }, { text: 'יציאה', onPress: () => setRoute('browse') }]);
        return true;
      }
      setRoute('browse'); return true;
    });
    return () => listener.remove();
  }, [active, route, onExit]);
  useEffect(() => { if (!run) return; const timer = setInterval(() => setClock(Date.now()), 1000); return () => clearInterval(timer); }, [run]);
  function begin(day) {
    setPlan({ id: uid(), name: '', days: day == null ? [] : [day], exercises: [] });
    setSelectedGroups([]); setRoute('groups');
  }
  function edit(saved) {
    setPlan(copy(saved)); setSelectedGroups([...new Set(saved.exercises.map(item => find(item.id).group))]); setRoute('editor');
  }
  function toggleExercise(exercise) {
    setPlan(previous => ({ ...previous, exercises: previous.exercises.some(item => item.id === exercise.id)
      ? previous.exercises.filter(item => item.id !== exercise.id)
      : [...previous.exercises, { id: exercise.id, sets: 3, reps: '10', weight: '' }] }));
  }
  const groupName = id => groups.find(entry => entry[0] === id)?.[1] || 'אישי';
  function exerciseCards(exercises, select = false) {
    return <View style={s.grid}>{exercises.map(exercise => <Pressable key={exercise.id} accessibilityRole="button"
      accessibilityLabel={exercise.name} style={s.exerciseTile}
      onPress={() => select ? toggleExercise(exercise) : setDetail(exercise)}>
      <Photo exercise={exercise} avatar={preferences.avatar} style={s.tileImage} />
      <LinearGradient colors={['transparent', '#0e251ed9']} style={s.tileShade} />
      <View style={s.tileLabel}><Text style={s.tileTitle}>{exercise.name}</Text><Text style={s.tileSubtitle}>{exercise.equipment}</Text></View>
      {select && <View style={[s.check, plan.exercises.some(item => item.id === exercise.id) && s.checked]}>
        <Text style={s.checkText}>{plan.exercises.some(item => item.id === exercise.id) ? '✓' : '+'}</Text></View>}
    </Pressable>)}</View>;
  }
  function planCard(saved) {
    return <View style={[s.card, dark && s.darkCard]} key={saved.id}><Text style={[s.section, dark && s.darkSection]}>{saved.name}</Text>
      <Text style={s.small}>{saved.exercises.length} תרגילים · {saved.days?.map(day => weekdays[day]).join(', ') || 'לבחירתך'}</Text>
      <View style={s.row}><Button primary title="התחלת אימון" onPress={() => {
        setRun({ id: uid(), plan: copy(saved), startedAt: Date.now(), done: {}, weights: {} }); setClock(Date.now()); setRoute('run');
      }} /><Button title="עריכה" onPress={() => edit(saved)} /></View></View>;
  }
  const heading = <Heading title={route === 'browse' ? 'אימונים' : route === 'week' ? 'תכנון השבוע' : route === 'plans' ? 'התוכניות שלי' : route === 'category' ? groupName(group) : route === 'run' ? run?.plan.name || 'אימון' : 'בונים תוכנית'}
    back={route !== 'browse' ? () => {
      if (route === 'run') return Alert.alert('לצאת מהאימון?', 'ההתקדמות באימון הנוכחי תיסגר.', [{ text: 'להישאר', style: 'cancel' }, { text: 'יציאה', onPress: () => { setRun(null); setRoute('browse'); } }]);
      if (['editor', 'groups', 'exercises'].includes(route)) return Alert.alert('לצאת מהעריכה?', 'שמרו את התוכנית לפני יציאה כדי לשמור את השינויים.', [{ text: 'להמשיך בעריכה', style: 'cancel' }, { text: 'יציאה', onPress: () => setRoute('browse') }]);
      setRoute('browse');
    } : null} action={<Button title="התוכניות שלי" onPress={() => setRoute('plans')} />} />;
  return <View style={[s.fill, dark && s.darkScreen]}><Animated.View key={route} entering={reduceMotion ? undefined : FadeInRight.duration(520)} style={s.fill}>
  <ScrollView style={dark && s.darkScreen} contentContainerStyle={s.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
    {heading}
    {route === 'browse' && <>
      <View style={s.trainingHero}><Image source={require('./native-assets/gym-hero.jpg')} style={s.fullImage} />
        <LinearGradient colors={['transparent', '#09291edc']} style={s.fullImage} />
        <View style={s.heroText}><Text style={s.heroSmall}>{new Date().toLocaleDateString('he-IL', { weekday: 'long' })}</Text>
          <Text style={s.heroTitle}>יום בקצב שלך</Text>
          <Text style={s.tileSubtitle}>{data.plans.filter(item => item.days?.includes(new Date().getDay())).map(item => item.name).join(' · ') || 'בונים שגרה שמתאימה לך'}</Text>
          <Button primary title="תכנון השבוע" onPress={() => setRoute('week')} /></View></View>
      <Text style={s.section}>על מה עובדים?</Text>
      <View style={s.grid}>{groups.map(([id, label]) => <Pressable key={id} style={s.category} accessibilityRole="button" onPress={() => { setGroup(id); setRoute('category'); }}>
        <Photo exercise={find(id + (id === 'shoulders' ? '-1' : '-0'))} avatar={preferences.avatar} style={s.tileImage} />
        <LinearGradient colors={['transparent', '#0e251ee5']} style={s.tileShade} />
        <View style={s.tileLabel}><Text style={s.tileTitle}>{label}</Text><Text style={s.tileSubtitle}>{all.filter(exercise => exercise.group === id).length} תרגילים</Text></View>
      </Pressable>)}</View>
    </>}
    {route === 'category' && exerciseCards(all.filter(exercise => exercise.group === group))}
    {route === 'plans' && <><Button compact title="תוכנית חדשה" primary onPress={() => begin()} />{data.plans.map(planCard)}
      {!data.plans.length && <Text style={s.small}>בחרו קטגוריות ותרגילים כדי לבנות את התוכנית הראשונה.</Text>}</>}
    {route === 'week' && <><View style={[s.card, dark && s.darkCard]}><Text style={[s.section, dark && s.darkSection]}>הקצב שלך</Text><Text style={[s.small, dark && s.darkSmall]}>יעד של {preferences.days} אימונים בשבוע</Text></View>
      {weekdays.map((label, day) => <View key={label} style={[s.card, dark && s.darkCard]}><Text style={[s.section, dark && s.darkSection]}>יום {label}</Text>
        {data.plans.filter(item => item.days?.includes(day)).map(planCard)}
        <Button title="בואו נבנה תוכנית" primary onPress={() => begin(day)} /></View>)}</>}
    {route === 'groups' && <>
      <Text style={s.small}>אפשר לבחור כמה אזורים יחד</Text><View style={s.grid}>{groups.map(([id, label]) =>
        <Button key={id} title={label} selected={selectedGroups.includes(id)} onPress={() => setSelectedGroups(value => value.includes(id) ? value.filter(item => item !== id) : [...value, id])} />)}</View>
      <Button primary title="לבחירת תרגילים" disabled={!selectedGroups.length} onPress={() => setRoute('exercises')} />
    </>}
    {route === 'exercises' && <>
      <Button title="שינוי קטגוריות" onPress={() => setRoute('groups')} />
      {exerciseCards(all.filter(exercise => selectedGroups.includes(exercise.group)), true)}
      <Button title="תרגיל אישי" onPress={() => setCustom({ id: 'custom-' + uid(), name: '', equipment: '', notes: '', group: selectedGroups[0] || 'back' })} />
      <Button title={'המשך · ' + plan.exercises.length + ' תרגילים'} primary disabled={!plan.exercises.length} onPress={() => setRoute('editor')} />
    </>}
    {route === 'editor' && plan && <>
      <Input label="שם התוכנית" value={plan.name} onChangeText={name => setPlan({ ...plan, name })} />
      <Text style={s.section}>ימים בשבוע</Text><View style={s.row}>{weekdays.map((day, index) =>
        <Button key={day} title={day} selected={plan.days.includes(index)} onPress={() => setPlan({ ...plan, days: plan.days.includes(index) ? plan.days.filter(day => day !== index) : [...plan.days, index] })} />)}</View>
      {plan.exercises.map((item, index) => <View key={item.id} style={[s.card, dark && s.darkCard]}>
        <Text style={s.section}>{find(item.id).name}</Text><View style={s.row}>{[['sets', 'סטים'], ['reps', 'חזרות'], ['weight', 'משקל בק״ג']].map(([field, label]) =>
          <Input key={field} numeric label={label} value={String(item[field])} onChangeText={value => setPlan({ ...plan, exercises: plan.exercises.map((entry, i) => i === index ? { ...entry, [field]: value } : entry) })} />)}</View>
        <View style={s.row}><Button title="הסרה" onPress={() => setPlan({ ...plan, exercises: plan.exercises.filter(entry => entry.id !== item.id) })} />
          <Button title="הזזה למעלה" disabled={index === 0} onPress={() => {
            const exercises = [...plan.exercises]; [exercises[index - 1], exercises[index]] = [exercises[index], exercises[index - 1]];
            setPlan({ ...plan, exercises });
          }} /></View></View>)}
      <Button title="הוספת תרגילים" onPress={() => setRoute('exercises')} />
      <Button title="שמירת תוכנית" primary onPress={async () => {
        if (!plan.name.trim() || !plan.exercises.length || plan.exercises.some(item => !Number.isInteger(numeric(item.sets)) || numeric(item.sets) < 1 || numeric(item.sets) > 20 || !String(item.reps).trim() || (item.weight !== '' && (!Number.isFinite(numeric(item.weight)) || numeric(item.weight) < 0))))
          return Alert.alert('בדקו את התוכנית', 'יש להזין שם, תרגילים, סטים וחזרות תקינים.');
        const next = { ...plan, name: plan.name.trim(), exercises: plan.exercises.map(item => ({ ...item, sets: numeric(item.sets) })) };
        if (await save({ ...data, plans: [...data.plans.filter(item => item.id !== plan.id), next] })) setRoute('plans');
      }} />
      {data.plans.some(item => item.id === plan.id) && <Button title="מחיקת תוכנית" onPress={() => Alert.alert('למחוק את התוכנית?', '', [
        { text: 'ביטול', style: 'cancel' }, { text: 'מחיקה', style: 'destructive', onPress: async () => {
          if (await save({ ...data, plans: data.plans.filter(item => item.id !== plan.id) })) setRoute('plans');
        } },
      ])} />}
    </>}
    {route === 'run' && run && <>
      <View style={[s.card, dark && s.darkCard]}><Text style={[s.section, dark && s.darkSection]}>זמן האימון</Text><Text style={[s.big, dark && s.darkBig]}>{Math.floor((clock - run.startedAt) / 60000)}:{String(Math.floor((clock - run.startedAt) / 1000) % 60).padStart(2, '0')}</Text>
        {restEnd > clock && <Text style={s.section}>מנוחה · {Math.ceil((restEnd - clock) / 1000)} שניות</Text>}</View>
      {run.plan.exercises.map(item => <View style={[s.card, dark && s.darkCard]} key={item.id}>
        <Pressable onPress={() => setDetail(find(item.id))}><Photo exercise={find(item.id)} avatar={preferences.avatar} style={{ height: 200 }} /><Text style={s.section}>{find(item.id).name}</Text></Pressable>
        <Text style={s.small}>{item.sets} סטים · {item.reps} חזרות · {item.weight || 0} ק״ג</Text>
        <Input label={'משקל שבוצע · ' + find(item.id).name} numeric value={run.weights[item.id] ?? String(item.weight)} onChangeText={weight => setRun({ ...run, weights: { ...run.weights, [item.id]: weight } })} />
        <View style={s.row}>{Array.from({ length: Math.min(20, Number(item.sets) || 1) }, (_, index) => {
          const key = item.id + '-' + index;
          return <Button key={key} title={'סט ' + (index + 1) + (run.done[key] ? ' ✓' : '')} selected={!!run.done[key]} onPress={() => {
            setRun({ ...run, done: { ...run.done, [key]: !run.done[key] } }); if (!run.done[key]) setRestEnd(Date.now() + 60000);
          }} />;
        })}</View></View>)}
      <Button title="סיום ושמירת האימון" primary onPress={async () => {
        if (!Object.values(run.done).some(Boolean)) return Alert.alert('סמנו לפחות סט אחד שבוצע');
        if (Object.values(run.weights).some(value => !Number.isFinite(numeric(value)) || numeric(value) < 0)) return Alert.alert('בדקו את המשקלים');
        const session = { ...run, finishedAt: new Date().toISOString() };
        if (await save({ ...data, sessions: [...(data.sessions || []), session] })) { setRun(null); setRoute('browse'); }
      }} />
    </>}
  </ScrollView></Animated.View>
  <MotionSheet dark={dark} open={!!(detail || custom)} onClose={() => { setDetail(null); setCustom(null); }}>
    <Button title="סגירה" onPress={() => { setDetail(null); setCustom(null); }} />
    {detail && <><Photo exercise={detail} avatar={preferences.avatar} style={{ height: 260 }} /><Text style={s.section}>{detail.name}</Text>
      <Text style={s.small}>{groupName(detail.group)} · {detail.equipment}</Text>
      <Text style={s.body}>{detail.notes || 'התאימו את הציוד למידות הגוף, התחילו בעומס קל ובצעו תנועה מבוקרת בטווח נוח.'}</Text>
      <Button title="הוספה לתוכנית חדשה" onPress={() => {
        setPlan({ id: uid(), name: '', days: [], exercises: [{ id: detail.id, sets: 3, reps: '10', weight: '' }] });
        setSelectedGroups([detail.group]); setDetail(null); setRoute('editor');
      }} /></>}
    {custom && <><Text style={s.section}>תרגיל אישי</Text>
      <Input label="שם התרגיל" value={custom.name} onChangeText={name => setCustom({ ...custom, name })} />
      <Input label="ציוד" value={custom.equipment} onChangeText={equipment => setCustom({ ...custom, equipment })} />
      <Input label="הערות" value={custom.notes} onChangeText={notes => setCustom({ ...custom, notes })} multiline />
      <View style={s.row}>{groups.map(([id, label]) => <Button key={id} title={label} selected={custom.group === id} onPress={() => setCustom({ ...custom, group: id })} />)}</View>
      <Button title="הוספת תמונה" onPress={async () => {
        const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.4, base64: true });
        if (!result.canceled && result.assets[0]?.base64) setCustom({ ...custom, photo: 'data:image/jpeg;base64,' + result.assets[0].base64 });
      }} />
      <Button title="שמירה והוספה לתוכנית" primary onPress={async () => {
        if (!custom.name.trim()) return Alert.alert('יש להזין שם לתרגיל');
        const exercise = { ...custom, name: custom.name.trim(), equipment: custom.equipment || 'אישי' };
        if (await save({ ...data, custom: [...(data.custom || []), exercise] })) { toggleExercise(exercise); setCustom(null); }
      }} />
    </>}
  </MotionSheet>
  </View>;
}

function Settings({ preferences, profile, pairing, savePreferences, saveProfile, savePairing, navigate, exportData, dark = false }) {
  const s = dark ? nativeDark : nativeLight;
  const [draft, setDraft] = useState({ ...profile });
  const [prefs, setPrefs] = useState({ ...preferences });
  const [code, setCode] = useState(pairing);
  const [guide, setGuide] = useState(false);
  const [editor, setEditor] = useState(null);
  const target = energy(draft, prefs);
  return <ScrollView style={dark && s.darkScreen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
    <Heading title="הגדרות" />
    <View style={s.profileSummary}><View style={s.profileBadge}>{profile.photo ? <Image source={{ uri: profile.photo }} style={s.profilePhoto} /> : <Text style={{ color: '#2b6c51', fontSize: 24 }}>{(profile.name || 'ק').slice(0, 1)}</Text>}</View>
      <Text style={s.section}>{profile.name || 'הפרופיל שלך'}</Text><Text style={s.small}>המטרות, הקצב וההעדפות שלך</Text></View>
    <View style={[s.settingGroup, dark && s.darkSettingGroup]}>
      <SettingRow title="הפרופיל והמטרות שלי" subtitle={energy(profile, preferences) ? format(energy(profile, preferences).calories) + ' קק״ל · ' + preferences.days + ' אימונים בשבוע' : 'הגדרת יעדים אישיים'} onPress={() => { setDraft(copy(profile)); setPrefs(copy(preferences)); setEditor('profile'); }} />
      <SettingRow title="תכנון שבועי" subtitle="ימי האימון והתוכניות שלך" onPress={() => navigate(2, 'week')} />
      <View style={{ padding: 16, gap: 8 }}>
        <Text style={[s.body, dark && s.darkBody]}>תצוגה</Text>
        <View style={s.row}>{[['light', 'בהיר'], ['dark', 'כהה']].map(([theme, label]) =>
          <Button key={theme} title={label} selected={preferences.theme === theme}
            onPress={() => savePreferences({ ...preferences, theme })} />)}</View>
      </View>
    </View>
    <View style={[s.settingGroup, dark && s.darkSettingGroup]}>
      <SettingRow title="זיהוי ארוחות" subtitle={pairing ? 'חיבור הזיהוי מוגדר' : 'הגדרת חיבור לזיהוי תמונות'} onPress={() => { setCode(pairing); setEditor('pairing'); }} />
      <SettingRow title="איך מחשבים את הערכים?" subtitle="כמויות, קלוריות והיעד האישי" onPress={() => setGuide(true)} />
      <SettingRow title="ייצוא הנתונים שלי" subtitle="שמירת עותק של הארוחות והאימונים" onPress={exportData} />
    </View>
    <MotionSheet dark={dark} open={editor === 'profile'} onClose={() => setEditor(null)} height={90}>
    <View style={[s.card, dark && s.darkCard]}><Text style={[s.section, dark && s.darkSection]}>הפרופיל שלי</Text>
      <Button compact title="בחירת תמונת פרופיל" onPress={async () => {
        setEditor(null);
        await new Promise(resolve => setTimeout(resolve, 480));
        try {
          const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.8, allowsEditing: true, aspect: [1, 1] });
          if (result.canceled || !result.assets[0]) return;
          const image = await manipulateAsync(result.assets[0].uri, [{ resize: { width: 320 } }], { format: SaveFormat.JPEG, compress: 0.72, base64: true });
          if (!image.base64) throw new Error('empty-photo');
          const next = { ...draft, photo: 'data:image/jpeg;base64,' + image.base64 };
          setDraft(next);
          await saveProfile(next);
        } catch { Alert.alert('תמונת פרופיל', 'לא הצלחנו לשמור את התמונה. נסו לבחור תמונה אחרת.'); }
      }} />
      {[['name', 'שם'], ['age', 'גיל'], ['height', 'גובה בס״מ'], ['weight', 'משקל בק״ג'], ['stepTarget', 'יעד צעדים יומי']].map(([field, label]) =>
        <Input key={field} label={label} numeric={field !== 'name'} value={draft[field]} onChangeText={value => setDraft({ ...draft, [field]: value })} />)}
      <Text style={s.small}>נתון לחישוב הצריכה והדמות בתרגילים</Text><View style={s.row}>{[['female', 'אישה'], ['male', 'גבר']].map(([id, label]) =>
        <Button key={id} title={label} selected={prefs.avatar === id} onPress={() => setPrefs({ ...prefs, avatar: id })} />)}</View>
      <Text style={s.section}>המטרה שלי</Text><View style={s.row}>{[['maintain', 'שמירה'], ['lose', 'ירידה במשקל'], ['gain', 'עלייה במסה']].map(([id, label]) =>
        <Button key={id} title={label} selected={prefs.goal === id} onPress={() => setPrefs({ ...prefs, goal: id })} />)}</View>
      <Text style={s.small}>רמת פעילות</Text><View style={s.row}>{[['1.2', 'מעטה'], ['1.375', 'קלה'], ['1.55', 'בינונית'], ['1.725', 'גבוהה']].map(([id, label]) =>
        <Button key={id} title={label} selected={draft.activity === id} onPress={() => setDraft({ ...draft, activity: id })} />)}</View>
      <Text style={s.small}>רמת ניסיון באימונים</Text><View style={s.row}>{[['beginner', 'מתחילים'], ['intermediate', 'בינוני'], ['advanced', 'מתקדמים']].map(([id, label]) =>
        <Button key={id} title={label} selected={prefs.level === id} onPress={() => setPrefs({ ...prefs, level: id })} />)}</View>
      <Text style={s.small}>מקום האימון</Text><View style={s.row}>{[['gym', 'מכון'], ['home', 'בית']].map(([id, label]) =>
        <Button key={id} title={label} selected={prefs.place === id} onPress={() => setPrefs({ ...prefs, place: id })} />)}</View>
      <Text style={s.small}>אימונים בשבוע</Text><View style={s.row}>{[2, 3, 4, 5, 6, 7].map(days =>
        <Button key={days} title={String(days)} selected={Number(prefs.days) === days} onPress={() => setPrefs({ ...prefs, days })} />)}</View>
      {target && <View style={[s.card, dark && s.darkCard]}><Text style={[s.section, dark && s.darkSection]}>BMI · {target.bmi.toFixed(1)}</Text><Text style={[s.body, dark && s.darkBody]}>יעד צריכה משוער · {format(target.calories)} קק״ל</Text></View>}
      <Button primary title="שמירת הפרופיל" onPress={async () => {
        if (!target || !(numeric(draft.stepTarget) > 0 && numeric(draft.stepTarget) <= 100000)) return Alert.alert('בדקו את הפרופיל', 'יש להזין גיל מגיל 18, גובה, משקל ויעד צעדים תקינים.');
        if (await saveProfile(draft) && await savePreferences(prefs)) setEditor(null);
      }} />
    </View>
    </MotionSheet>
    <MotionSheet dark={dark} open={editor === 'pairing'} onClose={() => setEditor(null)} height={65}>
    <View style={[s.card, dark && s.darkCard]}><Text style={[s.section, dark && s.darkSection]}>זיהוי ארוחות</Text><Text style={[s.small, dark && s.darkSmall]}>צילום נשלח ל־Gemini דרך שרת המחשב כשקוד החיבור מופעל. הזנה ידנית וחישוב ערכים זמינים גם ללא חיבור.</Text>
      <Input label="קוד החיבור למחשב" value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} secureTextEntry />
      <Button title="שמירת החיבור" primary onPress={async () => {
        if (!/^[a-f\d]{32}$/.test(code.trim())) return Alert.alert('קוד לא תקין');
        if (await savePairing(code.trim())) setEditor(null);
      }} /><Button title="ניתוק הזיהוי" onPress={() => { setCode(''); savePairing(''); }} />
    </View>
    </MotionSheet>
    <MotionSheet dark={dark} open={guide} onClose={() => setGuide(false)} height={72}>
    <Text style={s.section}>איך מחשבים את הערכים?</Text>
    <View style={s.card}><Text style={s.body}>ערך ל־100 גרם × הכמות שאכלתם ÷ 100. מחברים את הרכיבים לקלוריות, חלבון, פחמימות ושומן. שמן ורטבים מוסיפים בנפרד כשאינם כלולים במתכון.</Text>
      <Text style={s.body}>הערכת צריכה משתמשת בנוסחת Mifflin–St Jeor ובמקדם פעילות. BMI הוא משקל חלקי הגובה במטרים בריבוע. היעדים הם אומדן למבוגרים. אפשר לתקן את המזון והכמות בכל ארוחה.</Text>
      <Text style={s.small}>צעדים מוזנים ידנית בגרסת Expo Go זו. חיבור ל־Apple Health דורש בניית אפליקציה עם הרשאות מערכת.</Text></View>
    </MotionSheet>
  </ScrollView>;
}

function AppContent() {
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState(0);
  const [trainingRoute, setTrainingRoute] = useState('browse');
  const [nutrition, setNutrition] = useState({ meals: [], foods: [] });
  const [training, setTraining] = useState({ plans: [], favorites: [], custom: [], sessions: [] });
  const [preferences, setPreferences] = useState(defaults);
  const [profile, setProfile] = useState(profileDefaults);
  const [pairing, setPairing] = useState('');
  const [shortcut, setShortcut] = useState(null);
  const [loadError, setLoadError] = useState('');
  const writes = useRef(Promise.resolve());
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (tab === 3) { setTab(0); return true; }
      return false;
    });
    return () => listener.remove();
  }, [tab]);
  async function load() {
    try {
      const entries = Object.fromEntries(await AsyncStorage.multiGet(Object.values(storage)));
      const read = key => { try { return JSON.parse(entries[key]); } catch { return null; } };
      const diary = read(storage.nutrition), workouts = read(storage.training);
      if (Array.isArray(diary?.meals) && Array.isArray(diary?.foods)) setNutrition(diary);
      if (Array.isArray(workouts?.plans)) setTraining({ favorites: [], custom: [], sessions: [], ...workouts });
      setPreferences({ ...defaults, ...read(storage.preferences) });
      const savedProfile = read(storage.profile);
      setProfile({ ...profileDefaults, ...savedProfile, steps: savedProfile?.steps || {} });
      setPairing(entries[storage.pairing] || '');
      setReady(true); setLoadError('');
    } catch { setLoadError('הנתונים לא נטענו. אפשר לנסות שוב.'); }
  }
  useEffect(() => { load(); }, []);
  async function persist(key, next, setter, raw = false) {
    try {
      writes.current = writes.current.catch(() => {}).then(() => AsyncStorage.setItem(key, raw ? next : JSON.stringify(next)));
      await writes.current; setter(next); return true;
    } catch { Alert.alert('השמירה נכשלה', 'הנתונים נשארו פתוחים. נסו שוב.'); return false; }
  }
  function navigate(index, route) {
    if (index === 2 && route) setTrainingRoute(route);
    setTab(index);
  }
  async function scan(photo) {
    if (!pairing) throw new Error('missing-pairing');
    const source = NativeModules.SourceCode;
    const bundle = source?.getConstants?.()?.scriptURL || source?.scriptURL;
    const hostname = Platform.OS === 'web' ? location.hostname : new URL(bundle).hostname;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 55000);
    try {
      const response = await fetch('http://' + hostname + ':4191/meal-scan', {
        method: 'POST', headers: { 'Content-Type': 'text/plain', Authorization: 'Bearer ' + pairing },
        body: photo.split(',')[1], signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok || !Array.isArray(result.items)) throw new Error(result.error || 'scan-failed');
      return result;
    } finally { clearTimeout(timeout); }
  }
  async function exportData() {
    try {
      const json = JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), nutrition, training, preferences, profile }, null, 2);
      if (Platform.OS === 'web') {
        const link = document.createElement('a'); const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        link.href = url; link.download = 'ketzev-' + dateKey() + '.json'; link.click(); URL.revokeObjectURL(url); return;
      }
      const file = new File(Paths.cache, 'ketzev-' + dateKey() + '.json'); file.create({ overwrite: true }); file.write(json);
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json' });
    } catch { Alert.alert('הייצוא נכשל', 'אפשר לנסות שוב.'); }
  }
  if (!ready) return <SafeAreaView style={s.screen}><View style={s.loading}>{loadError
    ? <><Text style={s.body}>{loadError}</Text><Button title="ניסיון נוסף" onPress={load} /></>
    : <ActivityIndicator accessibilityLabel="טוען את היומן" color="#08745c" />}</View></SafeAreaView>;
  const dark = preferences.theme === 'dark';
  return <ThemeContext.Provider value={dark}><SafeAreaView style={[s.screen, dark && s.darkScreen]}><StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
    <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen active={tab === 0}><Dashboard dark={preferences.theme === 'dark'} nutrition={nutrition} training={training} profile={profile} preferences={preferences}
        target={energy(profile, preferences)}
        navigate={navigate} shortcut={(kind, mealId) => { setShortcut({ kind, mealId }); setTab(1); }}
        saveProfile={value => persist(storage.profile, value, setProfile)} /></Screen>
      <Screen active={tab === 1}>
        <NutritionScreen dark={preferences.theme === 'dark'} data={nutrition} visible={tab === 1} shortcut={shortcut} scan={scan} onTab={index => navigate(index)}
          saveData={async value => { if (!await persist(storage.nutrition, value, setNutrition)) throw new Error('storage'); }} />
      </Screen>
      <Screen active={tab === 2}>
        <Training key={trainingRoute} dark={preferences.theme === 'dark'} active={tab === 2} onExit={() => setTab(0)} data={training} preferences={preferences} initialRoute={trainingRoute}
          save={value => persist(storage.training, value, setTraining)} />
      </Screen>
      <Screen active={tab === 3}><Settings dark={preferences.theme === 'dark'} preferences={preferences} profile={profile} pairing={pairing} navigate={navigate} exportData={exportData}
        saveProfile={value => persist(storage.profile, value, setProfile)}
        savePreferences={value => persist(storage.preferences, value, setPreferences)}
        savePairing={value => persist(storage.pairing, value, setPairing, true)} /></Screen>
      {tab !== 1 && <NativeTabBar dark={preferences.theme === 'dark'} selected={tab} onTab={index => navigate(index)} />}
    </KeyboardAvoidingView>
  </SafeAreaView></ThemeContext.Provider>;
}
export default function App() {
  return <GestureHandlerRootView style={s.fill}><SafeAreaProvider><BottomSheetModalProvider>
    <AppContent />
  </BottomSheetModalProvider></SafeAreaProvider></GestureHandlerRootView>;
}

const s = StyleSheet.create({
  backCircle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#e5eee8' },
  profileSummary: { alignItems: 'center', paddingVertical: 24, gap: 9 },
  profileBadge: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#e4eee1', alignItems: 'center', justifyContent: 'center', marginBottom: 5, overflow: 'hidden' }, profilePhoto: { width: '100%', height: '100%' },
  settingGroup: { borderRadius: 24, backgroundColor: '#fff', overflow: 'hidden', borderWidth: 1, borderColor: '#e3ebe0' }, darkSettingGroup: { backgroundColor: '#1a2a25', borderColor: '#30483e' },
  settingRow: { minHeight: 74, flexDirection: 'row-reverse', gap: 12, alignItems: 'center', padding: 18, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#e6ece3' }, darkSettingRow: { borderColor: '#30483e' },
  screen: { flex: 1, backgroundColor: '#f5f7f3' }, darkScreen: { backgroundColor: '#101c19' }, darkContent: { backgroundColor: '#101c19' }, fill: { flex: 1 },
  content: { padding: 18, paddingBottom: 110, gap: 16 }, heading: { alignItems: 'flex-end', gap: 8 }, headingAction: { alignSelf: 'flex-end' },
  title: { color: '#193b2e', fontSize: 28, fontWeight: '700', textAlign: 'right', flexShrink: 1 }, darkTitle: { color: '#f0f6f0' }, darkBody: { color: '#e1eee6' }, darkSmall: { color: '#aebfb5' },
  section: { color: '#20382e', fontSize: 19, fontWeight: '700', textAlign: 'right' },
  body: { color: '#20382e', fontSize: 15, textAlign: 'right', writingDirection: 'rtl', lineHeight: 24 },
  small: { color: '#748279', fontSize: 13, textAlign: 'right', writingDirection: 'rtl', lineHeight: 21 },
  card: { backgroundColor: '#fff', borderRadius: 24, padding: 18, gap: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: '#e1e8e1' }, darkCard: { backgroundColor: '#1a2a25', borderColor: '#30483e' }, darkSection: { color: '#eaf5ee' },
  row: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  button: { minHeight: 46, borderRadius: 24, paddingVertical: 10, paddingHorizontal: 15, borderWidth: 1, borderColor: '#d8e2da', alignItems: 'center', justifyContent: 'center' }, compactButton: { minHeight: 38, borderRadius: 20, paddingVertical: 7, paddingHorizontal: 13, backgroundColor: '#ffffffd9', borderColor: '#dce7de' },
  buttonText: { color: '#17634d', fontSize: 14, fontWeight: '600', textAlign: 'center' }, darkButton: { backgroundColor: '#1a2a25', borderColor: '#536b60' }, darkButtonText: { color: '#dcebe1' },
  primary: { backgroundColor: '#08745c', borderColor: '#08745c' }, selected: { backgroundColor: '#dceee3', borderColor: '#6d9a83' }, darkSelected: { backgroundColor: '#2c6552', borderColor: '#7db39b' },
  field: { flexGrow: 1, minWidth: 74, gap: 5 }, input: { minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: '#d4ded5', padding: 11, fontSize: 16, color: '#183b2b', textAlign: 'right', backgroundColor: '#fff' }, darkInput: { color: '#f0f6f0', backgroundColor: '#1a2a25', borderColor: '#536b60' },
  big: { fontSize: 42, color: '#193b2e', fontWeight: '600', textAlign: 'right' }, darkBig: { color: '#f0f6f0' }, stat: { flex: 1, gap: 5, alignItems: 'center' }, statNumber: { fontSize: 24, fontWeight: '600', color: '#193b2e', textAlign: 'right' },
  progress: { height: 7, backgroundColor: '#ecf1ea', borderRadius: 4, overflow: 'hidden', alignItems: 'flex-end' }, progressFill: { height: 7, backgroundColor: '#2a9473', borderRadius: 4 },
  link: { color: '#08745c', fontSize: 14, textAlign: 'right' },
  listRow: { flexDirection: 'row-reverse', justifyContent: 'space-between', gap: 8, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#e1e8e1' },
  grid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12 }, category: { width: '48%', height: 190, borderRadius: 24, overflow: 'hidden', backgroundColor: '#dfe8df' },
  exerciseTile: { width: '48%', height: 225, borderRadius: 24, overflow: 'hidden', backgroundColor: '#dfe8df' },
  photo: { overflow: 'hidden', borderRadius: 18, backgroundColor: '#dfe8df' }, tileImage: { height: '100%', width: '100%', borderRadius: 0 },
  tileShade: { position: 'absolute', bottom: 0, left: 0, right: 0, height: '60%' },
  tileLabel: { position: 'absolute', right: 13, left: 10, bottom: 15, gap: 5 }, tileTitle: { color: '#fff', textAlign: 'right', fontSize: 18, fontWeight: '700' }, tileSubtitle: { color: '#f4f6ee', textAlign: 'right', fontSize: 12 },
  check: { position: 'absolute', top: 10, left: 10, width: 30, height: 30, borderRadius: 15, backgroundColor: '#ffffffdd', alignItems: 'center', justifyContent: 'center' }, checked: { backgroundColor: '#aee3be' }, checkText: { color: '#193b2e', fontSize: 20 },
  trainingHero: { height: 300, borderRadius: 28, overflow: 'hidden', backgroundColor: '#193b2e' }, fullImage: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  heroText: { position: 'absolute', left: 18, right: 18, bottom: 20, gap: 12 }, heroSmall: { color: '#eef6ec', textAlign: 'right', fontSize: 13 }, heroTitle: { color: '#fff', textAlign: 'right', fontSize: 31, fontWeight: '700' },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: '#15251f66', justifyContent: 'flex-end', zIndex: 5 },
  sheet: { height: '91%', backgroundColor: '#f5f7f3', borderTopLeftRadius: 28, borderTopRightRadius: 28 }, sheetContent: { padding: 18, paddingBottom: 100, gap: 16 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 },
});
const nativeLight = s;
const nativeDark = darkStyles(s, {
  section: {color: night.text}, body: {color: night.text}, small: {color: night.muted},
  statNumber: {color: night.text}, card: {backgroundColor: night.surface, borderColor: night.line},
  link: {color: night.accent},
});
