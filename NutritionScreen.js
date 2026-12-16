import React, { useEffect, useRef, useState } from 'react';
import { Alert, AppState, BackHandler, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import Svg, { Path, Circle } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import catalog from './nutrition-assets/food-catalog.he.json';
import MotionSheet, { SheetInput } from './MotionSheet';
import Reanimated, { FadeIn, runOnJS, useAnimatedStyle, useSharedValue, withTiming, useReducedMotion } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { darkStyles, night, useDarkTheme } from './Appearance';

const green = '#17392b';
const cream = '#f5f7f3';
const labels = ['קלוריות', 'חלבון', 'פחמימות', 'שומן', 'סיבים', 'נתרן'];
const keys = ['kcal', 'proteinG', 'carbsG', 'fatG', 'fiberG', 'sodiumMg'];
const types = [
  ['breakfast', 'בוקר', require('./nutrition-assets/toast.jpg')],
  ['lunch', 'צהריים', require('./nutrition-assets/nutrition-hero.jpg')],
  ['dinner', 'ערב', require('./nutrition-assets/bowl.jpg')],
  ['snack', 'ביניים', require('./nutrition-assets/coffee-cookies.png')],
];
const foods = catalog.foods.map(food => ({
  ...food,
  values: keys.map(key => food.per100g[key] ?? 0),
  source: 'אומדן ל־100 גרם',
}));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const today = () => new Date().toLocaleDateString('en-CA');
const nowType = () => typeAt(new Date().getHours());
const typeAt = hour => hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : hour < 22 ? 'dinner' : 'snack';
const mealType = meal => meal.mealType || typeAt(Number(meal.time?.split(':')[0] || 12));
const mealTitle = id => 'ארוחת ' + types.find(type => type[0] === id)[1];
const totals = items => keys.map((_, index) => items.reduce((sum, item) =>
  sum + (Number(item.grams) || 0) * (Number(item.food.values[index]) || 0) / 100, 0));
const number = value => Number(String(value).trim().replace(',', '.'));
const format = value => new Intl.NumberFormat('he-IL', { maximumFractionDigits: 1 }).format(value);

function Button({ title, onPress, primary, selected, disabled }) {
  const styles = useDarkTheme() ? nutritionDark : nutritionLight;
  return <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled}
    onPress={onPress} style={({ pressed }) => [styles.button, primary && styles.primary, selected && styles.selected, (disabled || pressed) && styles.disabled]}>
    <Text style={[styles.buttonLabel, primary && styles.white]}>{title}</Text>
  </Pressable>;
}

function Glass({ children, style, dark = false }) {
  if (isLiquidGlassAvailable()) return <GlassView glassEffectStyle="regular" colorScheme={dark ? 'dark' : 'light'} style={style}>{children}</GlassView>;
  return <BlurView intensity={dark ? 95 : 92} tint={dark ? 'dark' : 'light'} style={style}>{children}</BlurView>;
}

function MealSelector({ selected, onChange }) {
  const [width, setWidth] = useState(0);
  const position = useSharedValue(types.findIndex(entry => entry[0] === selected));
  useEffect(() => {
    position.value = withTiming(types.findIndex(entry => entry[0] === selected), { duration: 520 });
  }, [selected, position]);
  const indicator = useAnimatedStyle(() => ({
    width: Math.max(0, (width - 8) / 4),
    transform: [{ translateX: 4 + (3 - position.value) * Math.max(0, (width - 8) / 4) }],
  }));
  return <View style={styles.typeFrame} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    <BlurView tint="dark" intensity={45} style={styles.typeBar}>
      <Reanimated.View pointerEvents="none" style={[styles.typeIndicator, indicator]} />
      {types.map(([id, label]) => <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: id === selected }}
        onPress={() => onChange(id)} style={styles.type}><Text style={[styles.typeLabel, id === selected && styles.activeLabel]}>{label}</Text></Pressable>)}
    </BlurView>
  </View>;
}

function TabIcon({ index, active }) {
  const paths = ['M3 10 12 3l9 7v11h-6v-7H9v7H3Z', 'M5 3v7m3-7v7m-6-7v7h6M5 10v11M17 3v18m0-18c-5 5-5 9 0 9',
    'm4 14 6-6m4 12 6-6M2 12l4 4m-2-6 4 4m8-10 4 4m-6-2 4 4M8 16l8-8', 'M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1Z'];
  return <Svg width={23} height={23} viewBox="0 0 24 24" fill="none" stroke={active ? '#08745c' : '#76847d'} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
    <Path d={paths[index]} />{index === 3 && <Circle cx="12" cy="12" r="3" />}
  </Svg>;
}

export function NativeTabBar({ selected, onTab, dark = false }) {
  const [width, setWidth] = useState(0);
  const position = useSharedValue(selected);
  useEffect(() => { position.value = withTiming(selected, { duration: 520 }); }, [selected, position]);
  const indicator = useAnimatedStyle(() => ({
    width: Math.max(0, (width - 20) / 4),
    transform: [{ translateX: 10 + (3 - position.value) * Math.max(0, (width - 20) / 4) }],
  }));
  return <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={styles.navFrame}>
    <Glass dark={dark} style={[styles.nav, dark && styles.darkNav]}><Reanimated.View pointerEvents="none" style={[styles.navIndicator, indicator, dark && styles.darkNavIndicator]} />
    {['בית', 'תזונה', 'אימונים', 'הגדרות'].map((label, index) =>
    <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: index === selected }}
      style={styles.navItem} onPress={() => onTab(index)}>
      <TabIcon index={index} active={index === selected} />
      <Text style={[styles.navLabel, index === selected && styles.activeNav]}>{label}</Text>
    </Pressable>)}</Glass></View>;
}

function Summary({ values, all = false }) {
  const styles = useDarkTheme() ? nutritionDark : nutritionLight;
  return <View style={styles.metrics}>{labels.slice(all ? 0 : 1, 4).map((label, index) => {
    const slot = index + (all ? 0 : 1);
    return <View key={label} style={styles.metric}>
      <Text style={styles.caption}>{label}</Text>
      <Text style={styles.metricNumber}>{format(values[slot])}</Text>
      <Text style={styles.caption}>{slot === 0 ? 'קק״ל' : 'גרם'}</Text>
    </View>;
  })}</View>;
}

function Field({ label, value, onChangeText, numeric, ...props }) {
  const styles = useDarkTheme() ? nutritionDark : nutritionLight;
  return <View style={styles.field}><Text style={styles.caption}>{label}</Text>
    <SheetInput accessibilityLabel={label} value={value} onChangeText={onChangeText}
      keyboardType={numeric ? 'decimal-pad' : 'default'} style={styles.input} {...props} />
  </View>;
}

function CameraModal({ open, onClose, onPhoto }) {
  const styles = useDarkTheme() ? nutritionDark : nutritionLight;
  const camera = React.useRef(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => { if (open && permission && !permission.granted) void requestPermission(); }, [open, permission, requestPermission]);
  React.useEffect(() => { if (!open) setReady(false); }, [open]);
  if (!open) return null;
  return <Modal visible transparent={false} animationType="slide" onRequestClose={onClose}>
    <View style={styles.cameraScreen}>
      {permission?.granted ? <CameraView ref={camera} facing="back" onCameraReady={() => setReady(true)} style={styles.cameraPreview} />
        : <View style={styles.cameraPermission}><Text style={styles.cameraPermissionTitle}>נדרשת גישה למצלמה</Text><Text style={styles.caption}>אפשרו גישה כדי לצלם את הארוחה ישירות באפליקציה.</Text><Button primary title="אישור גישה" onPress={() => void requestPermission()} /></View>}
      <View style={styles.cameraTop}><Pressable accessibilityRole="button" accessibilityLabel="סגירת מצלמה" onPress={onClose} style={styles.cameraClose}><Text style={styles.cameraCloseText}>×</Text></Pressable><Text style={styles.cameraTitle}>צילום ארוחה</Text></View>
      {permission?.granted && <View style={styles.cameraBottom}><Pressable accessibilityRole="button" accessibilityLabel="צילום" disabled={!ready} onPress={async () => {
        if (!camera.current || !ready) return;
        try { const photo = await camera.current.takePictureAsync({ quality: 0.85, skipProcessing: false }); if (photo?.uri) await onPhoto(photo); }
        catch { Alert.alert('צילום ארוחה', 'לא ניתן לצלם כרגע. אפשר לנסות שוב או לבחור תמונה מהגלריה.'); }
      }} style={[styles.shutter, !ready && { opacity: 0.45 }]}><View style={styles.shutterInner} /></Pressable><Pressable onPress={onClose} style={styles.cameraCancel}><Text style={styles.cameraCancelText}>ביטול</Text></Pressable></View>}
    </View>
  </Modal>;
}

export default function NutritionScreen({ data, saveData, scan, onTab, visible, shortcut, dark = false }) {
  const styles = dark ? nutritionDark : nutritionLight;
  const [type, setType] = useState(nowType);
  const [manualType, setManualType] = useState(false);
  const [date, setDate] = useState(today);
  const [draft, setDraft] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const [showAllFoods, setShowAllFoods] = useState(false);
  const [expandedDate, setExpandedDate] = useState(null);
  const [photoSize, setPhotoSize] = useState(null);
  const handledShortcut = useRef(null);
  useEffect(() => {
    if (!visible) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sheet) setSheet(null);
      else if (draft) setDraft(null);
      else onTab(0);
      return true;
    });
    return () => listener.remove();
  }, [visible, draft, sheet, onTab]);

  useEffect(() => {
    const refresh = () => {
      setDate(today());
      if (!manualType) setType(nowType());
    };
    refresh();
    const timer = setInterval(refresh, 30_000);
    const listener = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => { clearInterval(timer); listener.remove(); };
  }, [manualType, visible]);

  function selectMeal(id) { setManualType(true); setType(id); }
  function swipeMeal(direction) {
    const index = types.findIndex(entry => entry[0] === type);
    selectMeal(types[(index + direction + types.length) % types.length][0]);
  }
  const mealPan = Gesture.Pan().enabled(!draft).activeOffsetX([-24, 24]).failOffsetY([-18, 18])
    .onEnd(event => { if (Math.abs(event.translationX) > 45) runOnJS(swipeMeal)(event.translationX > 0 ? 1 : -1); });

  const routine = data.breakfast;
  useEffect(() => {
    if (!visible || routine?.mode !== 'auto' || routine.lastDate === date) return;
    const present = data.meals.some(meal => meal.routineId === routine.id && meal.date === date);
    const meals = present ? data.meals : [...data.meals, { ...routine.meal, id: uid(), date, routineId: routine.id }];
    void saveData({ ...data, meals, breakfast: { ...routine, lastDate: date } }).catch(() => {});
  }, [data, date, routine, saveData, visible]);

  const firstPhoto = types.find(entry => entry[0] === type)[2];
  const meals = data.meals.filter(meal => meal.date === date && mealType(meal) === type);
  const current = totals(meals.flatMap(meal => meal.items));
  const month = date.slice(0, 7);
  const oldMeals = data.meals.filter(meal => meal.date.slice(0, 7) < month);
  const history = data.meals.filter(meal => meal.date < date).sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
  const historyDays = [...new Set(history.map(meal => meal.date))];
  const known = [...data.foods, ...foods.filter(food => !data.foods.some(saved => saved.id === food.id))];

  function newMeal() {
    return { name: mealTitle(type), mealType: type, date, time: new Date().toTimeString().slice(0, 5), items: [], photo: '' };
  }

  function openMeal(meal) {
    setStatus('');
    setSheet(null);
    setDraft(meal);
  }

  function chooseFood(item = null, position = null) {
    setShowAllFoods(false);
    setQuery('');
    setSheet({ kind: 'picker', item, position });
  }

  useEffect(() => {
    if (!shortcut || !visible || handledShortcut.current === shortcut) return;
    handledShortcut.current = shortcut;
    if (shortcut.kind === 'meal') {
      const meal = data.meals.find(entry => entry.id === shortcut.mealId);
      if (meal) openMeal(meal);
    } else if (shortcut.kind === 'manual') {
      openMeal(newMeal());
      chooseFood();
    } else {
      setDraft(null);
      setSheet({ kind: 'capture' });
    }
  }, [shortcut, visible]);

  function editItem(item) {
    setSheet({
      kind: 'ingredient', item, amount: String(item.portion ? item.quantity ?? '' : item.grams || ''),
      values: item.food.values.map(value => String(value ?? 0)), editValues: !!item.requiresFood,
    });
  }

  async function processAsset(asset) {
      const resize = Math.max(asset.width, asset.height) > 1200
        ? [{ resize: asset.width >= asset.height ? { width: 1200 } : { height: 1200 } }]
        : [];
      const image = await manipulateAsync(asset.uri, resize, { compress: 0.74, format: SaveFormat.JPEG, base64: true });
      if (!image.base64) throw new Error('Missing image');
      const photo = 'data:image/jpeg;base64,' + image.base64;
      const meal = { ...(draft || newMeal()), photo, photoAspect: image.width > 0 && image.height > 0 ? image.width / image.height : 1.18 };
      meal.items = meal.items.filter(item => !item.suggested).map(item => ({ ...item, x: null, y: null }));
      openMeal(meal);
      setStatus('קצב מנתחת את התמונה…');
      const resultScan = await scan(photo, data.photoExamples || []);
      const merged = [...meal.items];
      for (const candidate of resultScan.items || []) {
        const food = known.find(entry => entry.id === candidate.id);
        const existing = food && merged.find(item => item.food.id === food.id);
        if (existing) {
          if (existing.x == null) Object.assign(existing, { x: candidate.x, y: candidate.y });
          continue;
        }
        if (!food && !candidate.name) continue;
        merged.push({
          id: uid(), food: food || { id: 'own-' + uid(), name: candidate.name, values: keys.map(() => 0) },
          grams: 0, x: candidate.x, y: candidate.y, suggested: true, requiresFood: !food,
        });
      }
      setDraft(value => value?.photo === photo ? { ...value, items: merged } : value);
      setStatus(merged.some(item => item.suggested) ? 'בדקו את התגיות והזינו את הכמויות.' : 'אפשר ללחוץ על התמונה כדי להוסיף רכיב.');
  }

  async function handlePhoto(asset) {
    if (busy) return;
    setBusy(true);
    try { await processAsset(asset); }
    catch (error) {
      const reasons = {
        'missing-pairing': 'להפעלת הזיהוי, שמרו את קוד החיבור בהגדרות.',
        pairing: 'קוד החיבור אינו תואם לשרת. עדכנו אותו בהגדרות.',
        'gemini-quota': 'מכסת הזיהוי כרגע מלאה.',
      };
      setStatus((reasons[error?.message] || 'לא הצלחנו לנתח את התמונה.') + ' אפשר להוסיף רכיבים ידנית.');
      Alert.alert('צילום ארוחה', 'התמונה נשמרה, אך הניתוח לא הושלם. אפשר להוסיף רכיבים ידנית.');
    } finally { setBusy(false); }
  }

  async function capture() {
    if (busy) return;
    setBusy(true);
    setSheet(null);
    try {
      await new Promise(resolve => setTimeout(resolve, 0));
      await new Promise(resolve => setTimeout(resolve, 520));
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.85, exif: false, allowsEditing: false });
      if (result.canceled) return;
      await processAsset(result.assets[0]);
    } catch (error) {
      const reasons = {
        'missing-pairing': 'להפעלת הזיהוי, שמרו את קוד החיבור בהגדרות.',
        pairing: 'קוד החיבור אינו תואם לשרת. עדכנו אותו בהגדרות.',
        'gemini-quota': 'מכסת הזיהוי כרגע מלאה.',
      };
      setStatus((reasons[error?.message] || 'לא הצלחנו לנתח את התמונה.') + ' אפשר להוסיף רכיבים ידנית.');
      Alert.alert('צילום ארוחה', 'לא הצלחנו לקרוא את התמונה. אפשר לנסות שוב.');
    } finally {
      setBusy(false);
    }
  }

  async function openNativeCamera() {
    if (busy) return;
    setSheet(null);
    await new Promise(resolve => setTimeout(resolve, 0));
    await new Promise(resolve => setTimeout(resolve, 520));
    setCameraOpen(true);
  }

  async function commitItem() {
    const { item, amount, values, editValues } = sheet;
    const portion = item.food.portions?.find(entry => entry[0] === item.portion);
    const grams = number(amount) * (portion?.[2] || 1);
    if (!Number.isFinite(grams) || grams <= 0 || grams > 10000) {
      Alert.alert('כמות לא תקינה', 'יש להזין כמות גדולה מאפס ועד 10,000 גרם.');
      return;
    }
    const parsed = values.map(number);
    if (!item.food.name.trim() || (editValues && parsed.some((value, i) => !values[i]?.trim() || !Number.isFinite(value) || value < 0 || value > [1000, 100, 100, 100, 100, 100000][i]))) {
      Alert.alert('בדקו את הערכים', 'יש להזין שם וערכים תקינים ל־100 גרם.');
      return;
    }
    const food = editValues ? { ...item.food, name: item.food.name.trim(), values: parsed, source: 'ערכים אישיים ל־100 גרם' } : item.food;
    if (editValues && !await persist({ ...data, foods: [food, ...data.foods.filter(entry => entry.id !== food.id)] })) return;
    const confirmed = { ...item, food, grams, quantity: portion ? number(amount) : undefined, suggested: false, requiresFood: false };
    setDraft(meal => ({
      ...meal, items: meal.items.some(entry => entry.id === item.id)
        ? meal.items.map(entry => entry.id === item.id ? confirmed : entry)
        : [...meal.items, confirmed],
    }));
    setSheet(null);
  }

  async function persist(value) {
    try { await saveData(value); return true; }
    catch { Alert.alert('השמירה נכשלה', 'הנתונים נשארו פתוחים. אפשר לנסות לשמור שוב.'); return false; }
  }

  async function saveMeal() {
    if (busy || !draft.name.trim() || !draft.items.length || draft.items.some(item => item.suggested || !(item.grams > 0))) {
      Alert.alert('בדקו את הארוחה', 'יש להזין שם וכמות לכל רכיב, או להסיר הצעות שלא מתאימות.');
      return;
    }
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(draft.date) && new Date(draft.date + 'T12:00:00').toLocaleDateString('en-CA') === draft.date;
    if (!validDate || !/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.time)) {
      Alert.alert('בדקו את התאריך והשעה', 'פורמט התאריך הוא YYYY-MM-DD והשעה HH:MM.');
      return;
    }
    const { routineMode, templateOnly, ...fields } = draft;
    const meal = { ...fields, name: fields.name.trim(), id: fields.id || uid() };
    let breakfast = routine;
    if (routineMode) {
      const { id, date: mealDate, routineId, ...template } = meal;
      breakfast = { id: routineId || uid(), mode: routineMode, lastDate: templateOnly ? routine?.lastDate : mealDate, meal: template };
      meal.routineId = breakfast.id;
    }
    if (!templateOnly && breakfast && meal.routineId === breakfast.id) breakfast = { ...breakfast, lastDate: meal.date };
    const savedMeals = templateOnly ? data.meals : [...data.meals.filter(entry => entry.id !== meal.id), meal];
    if (await persist({ ...data, breakfast, meals: savedMeals })) setDraft(null);
  }

  function mealRow(meal) {
    return <Pressable key={meal.id} accessibilityRole="button" style={styles.listRow} onPress={() => openMeal(meal)}>
      <Text style={styles.body}>{meal.name}</Text><Text style={styles.caption}>{meal.time} · {format(totals(meal.items)[0])} קק״ל</Text>
    </Pressable>;
  }

  const mealValues = draft ? totals(draft.items) : current;
  const photo = draft?.photo;
  const numericValues = sheet?.kind === 'ingredient' ? sheet.values.map(number) : [];
  const suggestedIds = catalog.mealSuggestions[draft?.mealType || type];
  const normalized = query.trim().toLowerCase().replace(/[׳״'"]/g, '');
  const searchResults = normalized
    ? known.filter(food => [food.name, ...(food.aliases || [])].some(name => name.toLowerCase().replace(/[׳״'"]/g, '').includes(normalized))).slice(0, 40)
    : [...data.foods, ...suggestedIds.map(id => known.find(food => food.id === id)).filter(Boolean)]
      .filter((food, index, list) => list.findIndex(entry => entry.id === food.id) === index);

  return <View style={[styles.screen, dark && styles.darkScreen]}>
    <View style={[styles.header, dark && styles.darkHeader]}>
      <Text style={[styles.headerLabel, dark && styles.darkText]}>{draft ? 'פרטי הארוחה' : 'תזונה'}</Text>
      <Text style={[styles.brand, dark && styles.darkMuted]}>קצב</Text>
      {draft && <Pressable accessibilityRole="button" accessibilityLabel="חזרה לתזונה" disabled={busy}
        onPress={() => setDraft(null)}><Text style={[styles.body, dark && styles.darkText]}>חזרה ›</Text></Pressable>}
    </View>
    <ScrollView key={draft ? 'meal' : 'journal'} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
      {(!draft || !!photo) && <GestureDetector gesture={mealPan}><View onLayout={event => setPhotoSize(event.nativeEvent.layout)}
        style={[styles.hero, draft?.photoAspect && { height: undefined, aspectRatio: draft.photoAspect }]}>
        <Reanimated.View key={photo || type} entering={reduceMotion ? undefined : FadeIn.duration(380)} style={StyleSheet.absoluteFill}>
          <Image style={styles.heroImage} source={photo ? { uri: photo } : firstPhoto} resizeMode="cover" accessibilityLabel={draft ? 'צילום הארוחה' : 'תמונת הארוחה'} />
        </Reanimated.View>
        {!draft && <LinearGradient colors={['transparent', '#131e14a6']} style={styles.gradient} />}
        {!draft && <><View style={styles.heroCopy}><Text style={styles.heroEyebrow}>הארוחה שלך</Text><Text style={styles.heroTitle}>{mealTitle(type)}</Text></View>
          <MealSelector selected={type} onChange={selectMeal} /></>}
        {draft && <Pressable disabled={busy} style={StyleSheet.absoluteFill} accessibilityLabel="הוספת רכיב לתמונה"
          onPress={event => {
            const { locationX, locationY } = event.nativeEvent;
            chooseFood(null, photoSize?.width && photoSize?.height ? {
              x: 100 * locationX / photoSize.width, y: 100 * locationY / photoSize.height,
            } : null);
          }} />}
        {draft?.items.filter(item => item.x != null && item.y != null).map(item => <Pressable key={item.id} disabled={busy}
          accessibilityRole="button" accessibilityLabel={'עריכת ' + item.food.name} onPress={() => editItem(item)}
          style={[styles.pin, { left: Math.min(75, Math.max(2, item.x - 8)) + '%', top: Math.min(85, Math.max(3, item.y - 12)) + '%' }]}>
          <Text numberOfLines={1} style={styles.pinText}>{item.food.name}</Text><View style={styles.pinLine} /><View style={styles.pinDot} />
        </Pressable>)}
        {draft?.photo && !draft.items.some(item => item.x != null && item.y != null) && <Pressable accessibilityRole="button" onPress={() => chooseFood(null, { x: 50, y: 50 })} style={styles.photoAddChip}><Text style={styles.photoAddText}>+ סימון רכיב בתמונה</Text></Pressable>}
      </View></GestureDetector>}
      <View style={[styles.card, dark && styles.darkCard, draft && !photo && styles.noPhoto]}>
        <Text accessibilityRole="header" style={[styles.title, dark && styles.darkMuted]}>{draft ? draft.name || 'הארוחה שלי' : mealTitle(type)}</Text>
        <Text style={[styles.energy, dark && styles.darkText]}>{format(mealValues[0])} קק״ל</Text>
        <Summary values={mealValues} />
        {draft ? <>
          {status ? <Text accessibilityLiveRegion="polite" style={[styles.caption, dark && styles.darkMuted]}>{status}</Text> : null}
          <View style={styles.actions}>
            <Button primary disabled={busy} title="הוספת רכיב" onPress={() => chooseFood()} />
            <Button disabled={busy} title={photo ? 'החלפת תמונה' : 'הוספת תמונה'} onPress={() => setSheet({ kind: 'capture' })} />
          </View>
          {draft.items.map(item => <Pressable key={item.id} disabled={busy} onPress={() => editItem(item)} style={styles.listRow} accessibilityRole="button">
            <Text style={[styles.body, dark && styles.darkText]}>{item.food.name}</Text>
            <Text style={[styles.caption, dark && styles.darkMuted]}>{item.suggested ? 'הזנת כמות ואישור' : format(item.grams) + ' גרם'}</Text>
          </Pressable>)}
          <Button title="שם, תאריך וארוחה קבועה" disabled={busy} onPress={() => setSheet({ kind: 'details' })} />
          <Button title="שמירה ביומן" primary disabled={busy} onPress={saveMeal} />
          {draft.id && <Button title="מחיקת הארוחה" onPress={() => Alert.alert('למחוק את הארוחה?', '', [
            { text: 'ביטול', style: 'cancel' },
            { text: 'מחיקה', style: 'destructive', onPress: async () => {
              if (await persist({ ...data, meals: data.meals.filter(meal => meal.id !== draft.id) })) setDraft(null);
            } },
          ])} />}
        </> : <>
          <View style={styles.actions}>
            <Button primary title="צילום ארוחה" disabled={busy} onPress={() => setSheet({ kind: 'capture' })} />
            <Button title="הוספה ידנית" onPress={() => { openMeal(newMeal()); chooseFood(); }} />
          </View>
          <Text style={styles.section}>ארוחות קבועות</Text>
          {routine ? <Pressable style={styles.listRow} accessibilityRole="button" onPress={() => setSheet({ kind: 'routine' })}>
            <Text style={styles.body}>{routine.meal.name}</Text><Text style={styles.caption}>‹</Text>
          </Pressable> : <Text style={styles.caption}>אפשר לשמור ארוחה קבועה מתוך פרטי הארוחה.</Text>}
          <Text style={styles.section}>ביומן היום</Text>
          {meals.length ? meals.map(mealRow) : <Text style={styles.caption}>עוד לא נרשמה ארוחה מסוג זה היום.</Text>}
          <Text style={styles.section}>היסטוריית ארוחות</Text>
          {oldMeals.length > 0 && data.monthDecision !== month && <>
            <Text style={styles.body}>חודש חדש · {oldMeals.length} ארוחות קודמות</Text>
            <View style={styles.actions}>
              <Button title="שמירת ההיסטוריה" onPress={() => persist({ ...data, monthDecision: month })} />
              <Button title="מחיקת חודשים קודמים" onPress={() => Alert.alert('למחוק את הארוחות הקודמות?', 'המחיקה סופית.', [
                { text: 'ביטול', style: 'cancel' },
                { text: 'מחיקה', style: 'destructive', onPress: () => persist({
                  ...data, monthDecision: month, meals: data.meals.filter(meal => meal.date.slice(0, 7) >= month),
                }) },
              ])} />
            </View>
          </>}
          {historyDays.map(day => <View key={day}>
            <Button title={new Date(day + 'T12:00:00').toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' })}
              onPress={() => setExpandedDate(expandedDate === day ? null : day)} />
            {expandedDate === day && history.filter(meal => meal.date === day).map(mealRow)}
          </View>)}
          {!historyDays.length && <Text style={styles.caption}>הארוחות מימים קודמים יופיעו כאן.</Text>}
        </>}
      </View>
    </ScrollView>
    {!draft && <NativeTabBar dark={dark} selected={1} onTab={onTab} />}
    <MotionSheet dark={dark} open={!!sheet && visible} onClose={() => setSheet(null)}
      height={sheet?.kind === 'capture' ? 38 : sheet?.kind === 'routine' ? 55 : 84}>
          <Pressable accessibilityRole="button" accessibilityLabel="סגירת חלונית" style={styles.sheetClose} onPress={() => setSheet(null)}>
            <Text style={styles.body}>סיום</Text>
          </Pressable>
            {sheet?.kind === 'capture' && <>
              <Text style={styles.section}>תמונת הארוחה</Text>
              <Button primary title="פתיחת מצלמה" onPress={openNativeCamera} />
              <Button title="בחירה מהגלריה" onPress={capture} />
            </>}
            {sheet?.kind === 'picker' && <>
              <Text style={styles.section}>{sheet.item ? 'החלפת רכיב' : 'בחירת רכיב'}</Text>
              <Field label="חיפוש במאגר" value={query} onChangeText={setQuery} placeholder="למשל אורז או חזה עוף" />
              <Button primary title={normalized && !searchResults.length ? 'הוספת ״' + query.trim() + '״ כמזון אישי' : 'הוספת מזון אישי'} onPress={() => editItem({
                ...sheet.position, ...sheet.item, id: sheet.item?.id || uid(), grams: sheet.item?.grams || 0,
                portion: undefined, requiresFood: true,
                food: { id: 'own-' + uid(), name: query.trim(), values: keys.map(() => 0) },
              })} />
              {(normalized || showAllFoods ? searchResults : searchResults.slice(0, 3)).map(food => <Pressable key={food.id} accessibilityRole="button" style={styles.listRow}
                onPress={() => editItem({
                  ...sheet.position, ...sheet.item, id: sheet.item?.id || uid(), grams: sheet.item?.grams || 0,
                  food, portion: undefined, requiresFood: false,
                })}><Text style={styles.body}>{food.name}</Text><Text style={styles.caption}>{format(food.values[0])} קק״ל / 100 גרם</Text></Pressable>)}
              {!normalized && searchResults.length > 3 && <Button title={showAllFoods ? 'פחות הצעות' : 'כל ההצעות'} onPress={() => setShowAllFoods(value => !value)} />}
              {!searchResults.length && <Text style={styles.caption}>אין תוצאות לחיפוש.</Text>}
            </>}
            {sheet?.kind === 'ingredient' && <>
              <Text style={styles.section}>{sheet.item.food.name || 'מזון אישי'}</Text>
              <Field label={sheet.item.portion ? 'מספר יחידות' : 'כמות בגרמים'} numeric
                value={sheet.amount} onChangeText={amount => setSheet({ ...sheet, amount })} />
              {!!sheet.item.food.portions?.length && <ScrollView horizontal keyboardShouldPersistTaps="handled" contentContainerStyle={styles.actions}>
                {[['', 'גרמים', 1], ...sheet.item.food.portions].map(([id, label, grams]) =>
                  <Button key={id} title={label} selected={(sheet.item.portion || '') === id}
                    onPress={() => setSheet({ ...sheet, item: { ...sheet.item, portion: id }, amount: String(sheet.item.grams ? Math.round(sheet.item.grams / grams * 100) / 100 : '') })} />)}
              </ScrollView>}
              <Summary all values={numericValues.map(value => (value || 0) * (number(sheet.amount) || 0) *
                (sheet.item.food.portions?.find(entry => entry[0] === sheet.item.portion)?.[2] || 1) / 100)} />
              <View style={styles.actions}>
                <Button title="החלפה" onPress={() => chooseFood(sheet.item)} />
                <Button title="עריכת ערכים" onPress={() => setSheet({ ...sheet, editValues: !sheet.editValues || sheet.item.requiresFood })} />
              </View>
              {sheet.editValues && <>
                <Text style={styles.caption}>ערכים תזונתיים ל־100 גרם · נשמרים במאגר האישי</Text>
                <Field label="שם המזון" value={sheet.item.food.name} onChangeText={name =>
                  setSheet({ ...sheet, item: { ...sheet.item, food: { ...sheet.item.food, name } } })} />
                <View style={styles.valueFields}>{labels.map((label, index) => <Field key={label} label={label} numeric
                  value={sheet.values[index]} onChangeText={value => setSheet({ ...sheet, values: sheet.values.map((entry, i) => i === index ? value : entry) })} />)}</View>
              </>}
              <Button primary title="שמירת רכיב" onPress={commitItem} />
              {draft?.items.some(item => item.id === sheet.item.id) && <Button title="הסרת רכיב" onPress={() => {
                setDraft({ ...draft, items: draft.items.filter(item => item.id !== sheet.item.id) }); setSheet(null);
              }} />}
            </>}
            {sheet?.kind === 'details' && draft && <>
              <Text style={styles.section}>פרטי הארוחה</Text>
              <Field label="שם הארוחה" value={draft.name} onChangeText={name => setDraft({ ...draft, name })} maxLength={70} />
              <View style={styles.actions}>
                <Field label="תאריך" value={draft.date} onChangeText={value => setDraft({ ...draft, date: value })} />
                <Field label="שעה" value={draft.time} onChangeText={time => setDraft({ ...draft, time })} />
              </View>
              <View style={styles.actions}>{types.map(([id, label]) =>
                <Button key={id} title={label} selected={draft.mealType === id} onPress={() => setDraft({ ...draft, mealType: id })} />)}</View>
              <Text style={styles.section}>שמירה כארוחה קבועה</Text>
              {[['', 'ללא שמירה כתבנית'], ['confirm', 'הצעה יומית באישור'], ['auto', 'הוספה יומית אוטומטית']].map(([id, label]) =>
                <Button key={id} title={label} selected={(draft.routineMode || '') === id} onPress={() => setDraft({ ...draft, routineMode: id })} />)}
              <Button primary title="סיום" onPress={() => setSheet(null)} />
            </>}
            {sheet?.kind === 'routine' && routine && <>
              <Text style={styles.section}>{routine.meal.name}</Text>
              <Button primary title="שימוש בארוחה להיום" onPress={() => openMeal({
                ...routine.meal, date, id: undefined, routineId: routine.id,
              })} />
              <Button title="עריכת הארוחה הקבועה" onPress={() => openMeal({
                ...routine.meal, date, id: undefined, routineId: routine.id, routineMode: routine.mode, templateOnly: true,
              })} />
              {routine.mode === 'confirm' && routine.lastDate !== date && <Button title="דלג היום"
                onPress={async () => { if (await persist({ ...data, breakfast: { ...routine, lastDate: date } })) setSheet(null); }} />}
              <Button title="ביטול החזרה הקבועה" onPress={async () => { if (await persist({ ...data, breakfast: undefined })) setSheet(null); }} />
            </>}
    </MotionSheet>
    <CameraModal open={cameraOpen} onClose={() => setCameraOpen(false)} onPhoto={async asset => {
      setCameraOpen(false);
      await handlePhoto(asset);
    }} />
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: cream }, darkScreen: { backgroundColor: '#101c19' }, darkHeader: { backgroundColor: '#101c19' }, darkCard: { backgroundColor: '#1a2a25', borderColor: '#31453d' }, darkText: { color: '#f0f6f0' }, darkMuted: { color: '#b8c9bf' }, darkNav: { borderColor: '#ffffff55', shadowColor: '#000', shadowOpacity: 0.35 }, darkNavIndicator: { backgroundColor: '#d9e7de' },
  cameraScreen: { flex: 1, backgroundColor: '#07130e' }, cameraPreview: { flex: 1 },
  cameraTop: { position: 'absolute', top: 58, left: 20, right: 20, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' },
  cameraTitle: { color: '#fff', fontSize: 20, fontWeight: '700' }, cameraClose: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#ffffff30', alignItems: 'center', justifyContent: 'center' }, cameraCloseText: { color: '#fff', fontSize: 31, lineHeight: 35, fontWeight: '300' },
  cameraBottom: { position: 'absolute', left: 0, right: 0, bottom: 52, alignItems: 'center', gap: 18 }, shutter: { width: 78, height: 78, borderRadius: 39, backgroundColor: '#fff', borderWidth: 5, borderColor: '#ffffff99', alignItems: 'center', justifyContent: 'center' }, shutterInner: { width: 62, height: 62, borderRadius: 31, borderWidth: 2, borderColor: '#17392b' }, cameraCancel: { paddingHorizontal: 18, paddingVertical: 8 }, cameraCancelText: { color: '#fff', fontSize: 16 }, cameraPermission: { flex: 1, padding: 28, alignItems: 'center', justifyContent: 'center', gap: 18, backgroundColor: cream }, cameraPermissionTitle: { color: green, fontSize: 24, fontWeight: '700', textAlign: 'center' },
  header: { backgroundColor: cream, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 10, paddingBottom: 16 },
  brand: { color: '#81938a', fontSize: 16, fontWeight: '600' },
  headerLabel: { color: green, fontSize: 30, fontWeight: '700' },
  back: { position: 'absolute', right: 14, top: 13, padding: 10 },
  scroll: { paddingBottom: 190 },
  hero: { height: 280, marginHorizontal: 18, borderRadius: 28, backgroundColor: '#dde6dc', overflow: 'hidden' },
  heroImage: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  gradient: { position: 'absolute', bottom: 0, width: '100%', height: 140 },
  typeFrame: { position: 'absolute', left: 14, right: 14, bottom: 28 },
  typeBar: { flexDirection: 'row-reverse', padding: 4, overflow: 'hidden', borderRadius: 25, borderWidth: 1, borderColor: '#ffffff69' },
  typeIndicator: { position: 'absolute', left: 0, top: 4, bottom: 4, borderRadius: 22, backgroundColor: '#f4f7ef' },
  heroCopy: { position: 'absolute', right: 22, left: 20, bottom: 94, gap: 6 },
  heroEyebrow: { fontSize: 12, color: '#f3f6ed', textAlign: 'right' },
  heroTitle: { fontSize: 27, color: '#fff', textAlign: 'right', fontWeight: '600' },
  type: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderRadius: 21 },
  activeType: { backgroundColor: cream },
  typeLabel: { color: cream, fontSize: 15, fontWeight: '700' },
  activeLabel: { color: green },
  card: { marginTop: -12, marginHorizontal: 18, backgroundColor: '#ffffff', borderRadius: 26, padding: 20, gap: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: '#e4ece0' },
  noPhoto: { marginTop: 0 },
  title: { textAlign: 'right', color: '#718577', fontSize: 14, fontWeight: '500' },
  energy: { textAlign: 'right', color: '#171e19', fontSize: 30, fontWeight: '600' },
  metrics: { flexDirection: 'row-reverse', backgroundColor: '#edf2e9', borderRadius: 18, paddingVertical: 14 },
  metric: { flex: 1, alignItems: 'center', gap: 5 },
  metricNumber: { color: '#1e402e', fontSize: 20, fontWeight: '600' },
  caption: { textAlign: 'right', color: '#514f43', fontSize: 13, writingDirection: 'rtl' },
  body: { textAlign: 'right', color: '#171e19', fontSize: 15, fontWeight: '600', writingDirection: 'rtl' },
  button: { borderWidth: 1, borderColor: '#d5ded7', borderRadius: 22, alignItems: 'center', justifyContent: 'center', minHeight: 48, paddingVertical: 9, paddingHorizontal: 16, flexShrink: 1, flexGrow: 1 },
  buttonLabel: { color: green, fontSize: 15, fontWeight: '750', textAlign: 'center' },
  selected: { backgroundColor: '#dbe8dc' },
  primary: { backgroundColor: green, borderColor: green },
  white: { color: cream, fontWeight: '700' },
  disabled: { opacity: 0.45 },
  actions: { flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  section: { textAlign: 'right', color: '#171e19', fontWeight: '600', fontSize: 18, writingDirection: 'rtl', marginTop: 6 },
  listRow: { flexDirection: 'row-reverse', gap: 8, justifyContent: 'space-between', alignItems: 'center', minHeight: 49, paddingHorizontal: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#aba390' },
  navFrame: { position: 'absolute', left: 14, right: 14, bottom: 22 },
  photoAddChip: { position: 'absolute', alignSelf: 'center', bottom: 18, backgroundColor: '#fffffff0', paddingHorizontal: 17, paddingVertical: 10, borderRadius: 24 }, photoAddText: { color: '#17392b', fontSize: 14, fontWeight: '700' },
  nav: { borderRadius: 38, overflow: 'hidden', flexDirection: 'row-reverse', paddingHorizontal: 10, borderWidth: 1, borderColor: '#ffffffee', shadowColor: '#102e20', shadowOpacity: 0.2, shadowRadius: 22, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
  navIndicator: { position: 'absolute', left: 0, top: 4, bottom: 4, borderRadius: 30, backgroundColor: '#ffffffad' },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 62, gap: 5, borderRadius: 30, marginVertical: 4 },
  navSelected: { backgroundColor: '#ffffffad' },
  navLabel: { fontSize: 11, color: '#76847d', fontWeight: '600' },
  activeNav: { color: green, fontWeight: '900' },
  pin: { position: 'absolute', maxWidth: '41%', alignItems: 'center', minHeight: 44 },
  pinText: { color: green, fontSize: 14, fontWeight: '800', backgroundColor: cream, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, overflow: 'hidden' },
  pinLine: { width: 2, height: 15, backgroundColor: cream },
  pinDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: cream },
  scrim: { flex: 1, backgroundColor: '#101b1280', justifyContent: 'flex-end' },
  sheet: { height: '84%', width: '100%', backgroundColor: cream, borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: 'hidden' },
  sheetClose: { alignSelf: 'flex-start', marginLeft: 20, padding: 10, minHeight: 44 },
  handle: { width: 38, height: 4, backgroundColor: '#a39e8c', borderRadius: 2, alignSelf: 'center', marginTop: 9 },
  sheetContent: { padding: 18, paddingBottom: 33, gap: 10 },
  field: { gap: 5, minWidth: '43%', flexGrow: 1 },
  input: { color: green, textAlign: 'right', fontSize: 16, minHeight: 44, borderRadius: 13, borderWidth: 1, borderColor: '#899284', paddingHorizontal: 12 },
  valueFields: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
});
const nutritionLight = styles;
const nutritionDark = darkStyles(styles, {
  body: {color: night.text}, section: {color: night.text}, caption: {color: night.muted},
  metrics: {backgroundColor: night.raised}, metricNumber: {color: night.text},
  input: {color: night.text, borderColor: night.line}, listRow: {borderColor: night.line},
  button: {borderColor: night.line}, buttonLabel: {color: night.accent},
  selected: {backgroundColor: night.raised}, primary: {backgroundColor: '#18634b'},
  cameraPermission: {backgroundColor: night.surface}, cameraPermissionTitle: {color: night.text},
});
