import type { Character } from './guessWho';

/**
 * Understands a free yes / no question in Hebrew, for the local bot.
 * Every word has to be known: a question that is only partly understood could get a wrong answer, so it returns null instead.
 */
type Test = (c: Character) => boolean;
type Topic = 'hair' | 'shirt' | 'face' | 'hat' | 'item';
interface Word { kind: 'skip' | 'not' | 'or' | 'and' | 'hair' | 'shirt' | 'is' | 'color' | 'trait' | 'sex' | 'old'; test?: Test; face?: boolean; verb?: boolean; color?: string }

const FINAL: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
const norm = (t: string) =>
  t.replace(/[\u0591-\u05C7]/g, '').replace(/['"׳״`´’‘”“]/g, '').replace(/[^א-ת]+/g, ' ').replace(/[ךםןףץ]/g, (c) => FINAL[c]).trim();

const WORDS = new Map<string, Word>();
const add = (words: string, w: Word) => words.split(' ').forEach((x) => WORDS.set(norm(x), w));
const trait = (words: string, test: Test, face = false) => add(words, { kind: 'trait', test, face });

add('האם יש לו לה לך שלו שלה שלך דמות עם בעל בעלת של את על ראש פנים צבע בצבע מקצוע עבודה עובד עובדת תחום עוסק עוסקת חובש חובשת מרכיב מרכיבה עונד עונדת אולי בכלל גם הסודי הסודית סודית', { kind: 'skip' });
add('הוא היא זה זו זאת', { kind: 'is' });
add('אין בלי ללא לא', { kind: 'not' });
add('או', { kind: 'or' });
add('וגם', { kind: 'and' });
add('שיער שער שערות שיערו שיערה', { kind: 'hair' });
add('חולצה חולצת חולצתו חולצתה בגד בגדים', { kind: 'shirt' });
add('לובש לובשת לבוש לבושה', { kind: 'shirt', verb: true });
add('גבר איש בן זכר בחור', { kind: 'sex', test: (c) => c.sex === 'm' });
add('אישה אשה בת נקבה בחורה', { kind: 'sex', test: (c) => c.sex === 'f' });
for (const [color, words] of Object.entries({
  black: 'שחור שחורה שחורים שחורות', white: 'לבן לבנה לבנים לבנות', brown: 'חום חומה חומים חומות', blonde: 'בלונדיני בלונדינית בלונד בלונדי',
  ginger: 'ג׳ינג׳י ג׳ינג׳ית ג׳ינג׳ים כתום כתומה כתומות', gray: 'אפור אפורה אפורות', blue: 'כחול כחולה כחולים כחולות', red: 'אדום אדומה אדומים אדומות',
  green: 'ירוק ירוקה ירוקים ירוקות', yellow: 'צהוב צהובה צהובים צהובות', purple: 'סגול סגולה סגולים סגולות'
})) add(words, { kind: 'color', color });

trait('קירח קירחת קרח קרחת', (c) => c.hair === 'bald');
trait('משקפיים משקפים משקפי משקפיו', (c) => c.glasses);
trait('כובע', (c) => !!c.hat);
trait('שפם', (c) => c.face === 'mustache', true);
trait('זקן', (c) => c.face === 'beard', true);
add('זקנה מבוגר מבוגרת', { kind: 'old' });
trait('עגיל עגילים', (c) => c.acc === 'earrings');
trait('עניבה', (c) => c.acc === 'tie');
trait('שרשרת', (c) => c.acc === 'chain');
trait('צעיף', (c) => c.acc === 'scarf');
trait('אוזניות אזניות', (c) => c.acc === 'headset');

const fields: [Character['field'], string][] = [
  ['air', 'תעופה חלל מטוס מטוסים טיסה'], ['food', 'אוכל מזון מטבח בישול'], ['health', 'בריאות רפואה רפואי רפואית'],
  ['stage', 'מוזיקה מוסיקה מוזיקאי מוזיקאית מוסיקאי מוסיקאית זמר זמרת שר שרה'], ['sport', 'ספורט ספורטאי ספורטאית'], ['law', 'חוק סדר'],
  ['craft', 'אומנות אמנות מלאכה'], ['tech', 'מדע טכנולוגיה הייטק מחשב מחשבים']
];
for (const [field, words] of fields) trait(words, (c) => c.field === field);
// Words for a single job, by the character who has it
const jobs: [string, string][] = [
  ['טייס טייסת', 'אמיר'], ['דייל דיילת', 'רוני'], ['אסטרונאוט אסטרונאוטית', 'נגה'], ['שף שפית טבח טבחית צעקן', 'גורדי'], ['אופה קונדיטור קונדיטורית', 'פאולה'],
  ['פיצריונר פיצה', 'ג׳ינו'], ['רופא רופאה', 'מאיה,ד״ר לב'], ['שיניים', 'ד״ר לב'], ['אח אחות', 'שושנה'], ['כוכב כוכבת פופ', 'דיווה'], ['רוקר רוקרית', 'רוקי'],
  ['ראפר ראפרית', 'אם-סי'], ['רוקנרול', 'אלווין'], ['כדורגלן כדורגלנית כדורגל', 'ליאו'], ['טניסאי טניסאית טניס', 'טלי'], ['מתאגרף מתאגרפת אגרוף', 'בוץ׳'],
  ['שוטר שוטרת משטרה', 'יוסי'], ['עורךדין', 'דנה'], ['בלש בלשית', 'אגתה'], ['ספר ספרית', 'אדי'], ['גנן גננת', 'גילה'], ['צייר ציירת', 'פבלו'],
  ['מדען מדענית פרופסור', 'פרופ׳ שטוק'], ['מתכנת מתכנתת', 'ליה']
];
for (const [words, names] of jobs) {
  const who = names.split(',');
  trait(words, (c) => who.includes(c.name));
}
const PHRASES: [RegExp, string][] = [[/ עורכ[ת]? דינ /g, ' עורכדינ '], [/ ב?בית[ ]?ה?חולימ /g, ' בריאות '], [/ בנ אדמ /g, ' דמות '], [/ מלכ הרוקנרול /g, ' רוקנרול ']];

/** Exact word first, then without the prefixes ה ו ב כ ל מ ש */
function lookup(token: string): { w: Word; and: boolean; the: boolean } | null {
  let and = false, the = false;
  for (let t = token, i = 0; i < 4 && t.length > 1; i++, t = t.slice(1)) {
    const w = WORDS.get(t);
    if (w) return { w, and, the };
    if (!'הובכלמש'.includes(t[0])) return null;
    if (t[0] === 'ו') and = true;
    if (t[0] === 'ה') the = true;
  }
  return null;
}
const hairIs = (color: string): Test => {
  const hair = color === 'gray' ? 'white' : color === 'red' ? 'ginger' : color === 'yellow' ? 'blonde' : color;
  return (c) => c.hair === hair;
};

export function parseQuestion(text: string): Test | null {
  let line = ` ${norm(text)} `;
  for (const [from, to] of PHRASES) line = line.replace(from, to);
  const found: { test: Test; sex?: boolean; the?: boolean }[] = [];
  let topic: Topic | '' = '', needsColor = false, nots = 0, or = false, and = false, was = '';
  for (const token of line.split(' ').filter(Boolean)) {
    const hit = lookup(token);
    if (!hit) return null;
    const { w } = hit, before = was;
    was = w.kind;
    if (hit.and) and = true;
    if (w.kind === 'not') nots++;
    else if (w.kind === 'or') or = true;
    else if (w.kind === 'and') and = true;
    else if (w.kind === 'old') return null;
    else if (w.kind === 'hair' || w.kind === 'shirt') {
      if (needsColor && topic !== w.kind) return null;
      needsColor = !w.verb; // "wears" may be followed by a hat; "a shirt" has to get a colour
      topic = w.kind;
    } else if (w.kind === 'color') {
      const color = w.color!;
      if (topic === 'hair') found.push({ test: hairIs(color) });
      else if (topic === 'shirt') found.push({ test: (c) => c.shirt === color });
      else if (topic === 'face') {
        const last = found[found.length - 1], face = last.test, hair = hairIs(color);
        last.test = (c) => face(c) && hair(c);
      } else if (topic === '' && ['brown', 'blonde', 'ginger'].includes(color)) found.push({ test: hairIs(color) });
      else return null; // a white hat, brown glasses, or no hint what is coloured
      needsColor = false;
    } else if (w.kind === 'trait') {
      if (needsColor && topic === 'shirt') return null;
      if (w.face && before === 'is') return null; // "is he old?", not "does he have a beard?"
      if (topic === 'hat' && !hit.and && !or && !and) return null; // "a chef's hat" is not the same as a chef with a hat
      if (needsColor && topic === 'hair') return null;
      found.push({ test: w.test! });
      topic = w.face ? 'face' : w.test === WORDS.get('כובע')!.test ? 'hat' : 'item';
    } else if (w.kind === 'sex') {
      if (before === 'sex') return null;
      found.push({ test: w.test!, sex: true, the: hit.the });
    }
  }
  if (needsColor) {
    if (topic !== 'hair' || found.length) return null;
    found.push({ test: (c) => c.hair !== 'bald' }); // "does he have hair?"
  }
  // "Does the woman wear glasses?" asks about the glasses
  const tests = (found.length > 1 ? found.filter((f) => !(f.sex && f.the)) : found).map((f) => f.test);
  if (!tests.length || (or && and) || nots > 1 || (nots && tests.length > 1)) return null;
  const test: Test = (c) => (or ? tests.some((t) => t(c)) : tests.every((t) => t(c)));
  return nots ? (c) => !test(c) : test;
}
