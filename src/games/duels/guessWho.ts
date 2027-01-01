import { between, pick } from '../../shared/bot';
import { parseQuestion } from './guessWhoParser';
import { isIdx, other, type Base, type Engine, type Msg, type Player, type Result } from '../../shared/session';

export interface Character {
  name: string;
  job: string;
  sex: 'm' | 'f';
  hair: 'black' | 'brown' | 'blonde' | 'ginger' | 'white' | 'bald';
  glasses: boolean;
  hat: '' | 'pilot' | 'beret' | 'chef' | 'nurse' | 'cap' | 'police' | 'detective' | 'straw';
  face: '' | 'beard' | 'mustache';
  acc: '' | 'earrings' | 'tie' | 'chain' | 'scarf' | 'headset';
  field: 'air' | 'food' | 'health' | 'stage' | 'sport' | 'law' | 'craft' | 'tech';
  shirt: 'white' | 'blue' | 'red' | 'green' | 'yellow' | 'purple' | 'black';
}
const row = (name: string, job: string, sex: any, hair: any, glasses: number, hat: any, face: any, acc: any, field: any, shirt: any): Character =>
  ({ name, job, sex, hair, glasses: !!glasses, hat, face, acc, field, shirt });
export const PEOPLE: Character[] = [
  row('אמיר', 'טייס', 'm', 'black', 0, 'pilot', '', 'tie', 'air', 'white'),
  row('רוני', 'דיילת', 'f', 'blonde', 0, 'beret', '', 'scarf', 'air', 'blue'),
  row('נגה', 'אסטרונאוטית', 'f', 'brown', 0, '', '', 'headset', 'air', 'white'),
  row('גורדי', 'שף צעקן', 'm', 'blonde', 0, 'chef', '', '', 'food', 'white'),
  row('פאולה', 'אופה', 'f', 'ginger', 0, 'chef', '', 'earrings', 'food', 'yellow'),
  row('ג׳ינו', 'פיצריונר', 'm', 'black', 0, '', 'mustache', 'scarf', 'food', 'red'),
  row('מאיה', 'רופאה', 'f', 'black', 1, '', '', 'chain', 'health', 'white'),
  row('ד״ר לב', 'רופא שיניים', 'm', 'white', 1, '', 'mustache', '', 'health', 'green'),
  row('שושנה', 'אחות', 'f', 'white', 0, 'nurse', '', '', 'health', 'blue'),
  row('דיווה', 'כוכבת פופ', 'f', 'blonde', 1, '', '', 'earrings', 'stage', 'purple'),
  row('רוקי', 'רוקר', 'm', 'black', 1, '', 'beard', 'chain', 'stage', 'black'),
  row('אם-סי', 'ראפר', 'm', 'bald', 1, 'cap', '', 'chain', 'stage', 'red'),
  row('אלווין', 'מלך הרוקנרול', 'm', 'black', 0, '', '', 'scarf', 'stage', 'yellow'),
  row('ליאו', 'כדורגלן', 'm', 'brown', 0, '', 'beard', '', 'sport', 'blue'),
  row('טלי', 'טניסאית', 'f', 'brown', 0, 'cap', '', '', 'sport', 'green'),
  row('בוץ׳', 'מתאגרף', 'm', 'bald', 0, '', '', '', 'sport', 'red'),
  row('יוסי', 'שוטר', 'm', 'brown', 0, 'police', 'mustache', '', 'law', 'blue'),
  row('דנה', 'עורכת דין', 'f', 'brown', 1, '', '', 'chain', 'law', 'black'),
  row('אגתה', 'בלשית', 'f', 'ginger', 1, 'detective', '', 'scarf', 'law', 'green'),
  row('אדי', 'ספר', 'm', 'ginger', 0, '', 'beard', 'tie', 'craft', 'purple'),
  row('גילה', 'גננת', 'f', 'ginger', 0, 'straw', '', 'earrings', 'craft', 'green'),
  row('פבלו', 'צייר', 'm', 'white', 0, 'beret', 'beard', '', 'craft', 'yellow'),
  row('פרופ׳ שטוק', 'מדען', 'm', 'white', 1, '', 'mustache', 'tie', 'tech', 'purple'),
  row('ליה', 'מתכנתת', 'f', 'black', 1, '', '', 'headset', 'tech', 'purple')
];

export interface Question { group: string; label: string; ask: string; test: (c: Character) => boolean }
const q = (group: string, label: string, ask: string, test: (c: Character) => boolean): Question => ({ group, label, ask, test });
const many = <K extends keyof Character>(group: string, key: K, ask: (l: string) => string, list: [Character[K], string][]) =>
  list.map(([v, l]) => q(group, l, ask(l), (c) => c[key] === v));
/** Sent by index, so the order must be the same on both phones */
export const QUESTIONS: Question[] = [
  q('מין', 'גבר', 'זה גבר?', (c) => c.sex === 'm'),
  q('מין', 'אישה', 'זו אישה?', (c) => c.sex === 'f'),
  ...many('שיער', 'hair', (l) => `השיער ${l}?`, [['black', 'שחור'], ['brown', 'חום'], ['blonde', 'בלונדיני'], ['ginger', 'ג׳ינג׳י'], ['white', 'לבן']]),
  q('שיער', 'קירח', 'הדמות קירחת?', (c) => c.hair === 'bald'),
  q('פנים', 'משקפיים', 'יש משקפיים?', (c) => c.glasses),
  q('פנים', 'זקן', 'יש זקן?', (c) => c.face === 'beard'),
  q('פנים', 'שפם', 'יש שפם?', (c) => c.face === 'mustache'),
  q('פנים', 'כובע', 'יש כובע?', (c) => !!c.hat),
  ...many('אביזר', 'acc', (l) => `יש ${l}?`, [['earrings', 'עגילים'], ['tie', 'עניבה'], ['chain', 'שרשרת'], ['scarf', 'צעיף'], ['headset', 'אוזניות']]),
  ...many('מקצוע', 'field', (l) => `המקצוע מתחום ${l}?`, [['air', 'תעופה וחלל'], ['food', 'אוכל'], ['health', 'בריאות'], ['stage', 'מוזיקה'], ['sport', 'ספורט'], ['law', 'חוק וסדר'], ['craft', 'אומנות ומלאכה'], ['tech', 'מדע וטכנולוגיה']]),
  ...many('חולצה', 'shirt', (l) => `החולצה ${l}?`, [['white', 'לבנה'], ['blue', 'כחולה'], ['red', 'אדומה'], ['green', 'ירוקה'], ['yellow', 'צהובה'], ['purple', 'סגולה'], ['black', 'שחורה']])
];
const VOICE = -1, GUESS = -2, FREE = -3; // asked: out loud, final guess, typed question
export const FREE_MAX = 80;
const clean = (t: any) => (typeof t === 'string' ? Array.from(t.replace(/\s+/g, ' ').trim()).slice(0, FREE_MAX).join('') : '');

export interface GuessWhoState extends Base {
  secret: number;
  down: number[]; // my lowered characters
  turn: Player;
  asked: number | null; // question waiting for an answer
  review: boolean; // I got my answer and may still lower characters before ending the turn
  voice: boolean; // the opponent asked out loud and waits for my yes / no
  free: string; // my typed question
  incoming: string; // typed question of the opponent, waiting for my yes / no
  unclear: boolean; // the bot did not understand my typed question
  facts: [number, boolean][]; // answers I got
  log: { mine: boolean; text: string; yes: boolean }[];
  oppDown: number;
  guess: number; // final guess of the last guesser
  oppSecret: number;
  won: Result;
}
type S = GuessWhoState;
const all = PEOPLE.map((_, i) => i);
/** Characters that still fit every answer */
export const candidates = (s: S) => all.filter((i) => s.facts.every(([k, yes]) => QUESTIONS[k].test(PEOPLE[i]) === yes));
const label = (k: number) => (k === VOICE ? 'שאלה בקול' : QUESTIONS[k].ask);
/** The turn itself passes only when the player who asked ends it */
const answer = (s: S, k: number, yes: boolean): Msg[] => {
  s.log.push({ mine: false, text: label(k), yes });
  return [{ k: 'ANS', q: k, y: yes ? 1 : 0, d: s.down.length }];
};

export const guessWho: Engine<S> = {
  id: 'guess_who',
  title: 'נחש מי',
  init: (b) => ({ ...b, secret: pick(all), down: [], turn: b.starter, asked: null, review: false, voice: false, free: '', incoming: '', unclear: false, facts: [], log: [], oppDown: 0, guess: -1, oppSecret: -1, won: 0 }),
  act(s, a) {
    if (s.won) return;
    if (a.k === 'FLIP' && isIdx(a.c, all.length)) s.down = s.down.includes(a.c) ? s.down.filter((x) => x !== a.c) : [...s.down, a.c];
    else if (a.k === 'AUTO') {
      const keep = candidates(s);
      s.down = [...new Set([...s.down, ...all.filter((i) => !keep.includes(i))])];
    } else if (a.k === 'REPLY' && s.voice) {
      s.voice = false;
      return answer(s, VOICE, !!a.y);
    } else if (a.k === 'FREE_A' && s.incoming) {
      const text = s.incoming, yes = !!a.y;
      s.incoming = '';
      s.log.push({ mine: false, text, yes });
      return [{ kind: 'FREE_A', answer: yes, text, d: s.down.length }];
    } else if (a.k === 'FREE_X' && s.incoming) {
      s.incoming = '';
      return [{ kind: 'FREE_X' }];
    } else if (a.k === 'DONE' && s.turn === s.me && s.review) {
      s.review = false;
      s.turn = s.opp;
      return [{ k: 'DONE', d: s.down.length }];
    } else if (s.turn !== s.me || s.asked !== null || s.review) return;
    else if (a.k === 'FREE' && clean(a.text)) {
      s.free = clean(a.text);
      s.asked = FREE;
      s.unclear = false;
      return [{ kind: 'FREE_Q', text: s.free, d: s.down.length }];
    } else if (a.k === 'ASK' && (a.q === VOICE || isIdx(a.q, QUESTIONS.length))) {
      s.asked = a.q;
      s.unclear = false;
      return [{ k: 'ASK', q: a.q, d: s.down.length }];
    } else if (a.k === 'GUESS' && isIdx(a.c, all.length)) {
      s.guess = a.c;
      s.asked = GUESS;
      return [{ k: 'GUESS', c: a.c, s: s.secret }];
    }
  },
  recv(s, p) {
    if (isIdx(p.d, 25)) s.oppDown = p.d;
    if (s.won) return;
    if (p.k === 'ASK' && s.turn === s.opp) {
      if (p.q === VOICE) s.voice = true;
      else if (isIdx(p.q, QUESTIONS.length)) return answer(s, p.q, QUESTIONS[p.q].test(PEOPLE[s.secret]));
    } else if (p.k === 'ANS' && s.turn === s.me && p.q === s.asked) {
      s.log.push({ mine: true, text: label(p.q), yes: !!p.y });
      if (p.q !== VOICE) s.facts.push([p.q, !!p.y]);
      s.asked = null;
      s.review = true;
    } else if (p.kind === 'FREE_Q' && s.turn === s.opp && clean(p.text)) s.incoming = clean(p.text);
    else if (p.kind === 'FREE_A' && s.asked === FREE) {
      s.log.push({ mine: true, text: s.free, yes: !!p.answer });
      s.asked = null;
      s.review = true;
    } else if (p.kind === 'FREE_X' && s.asked === FREE) {
      s.asked = null; // the turn stays mine
      s.unclear = true;
    } else if (p.k === 'DONE' && s.turn === s.opp) {
      s.turn = s.me;
    } else if (p.k === 'GUESS' && s.turn === s.opp && isIdx(p.c, all.length) && isIdx(p.s, all.length)) {
      s.guess = p.c;
      s.oppSecret = p.s;
      s.won = p.c === s.secret ? s.opp : s.me; // a wrong final guess loses
      return [{ k: 'END', s: s.secret }];
    } else if (p.k === 'END' && s.asked === GUESS && isIdx(p.s, all.length)) {
      s.oppSecret = p.s;
      s.won = p.s === s.guess ? s.me : other(s.me);
    }
  },
  result: (s) => s.won,
  botDelay: (s) => (s.incoming ? between(600, 1100) : s.turn === s.me && s.asked === null ? (s.review ? 700 : between(1400, 2400)) : null),
  bot(s) {
    if (s.incoming) {
      const test = parseQuestion(s.incoming);
      return test ? { k: 'FREE_A', y: test(PEOPLE[s.secret]) ? 1 : 0 } : { k: 'FREE_X' };
    }
    if (s.review) return { k: 'DONE' };
    const left = candidates(s);
    s.down = all.filter((i) => !left.includes(i));
    if (left.length === 1) return { k: 'GUESS', c: left[0] };
    // The question that splits the remaining characters most evenly
    const rated = QUESTIONS.map((x, i) => ({ i, off: Math.abs(left.filter((c) => x.test(PEOPLE[c])).length - left.length / 2) }));
    const best = Math.min(...rated.map((r) => r.off));
    return { k: 'ASK', q: pick(rated.filter((r) => r.off <= best + (left.length > 8 ? 1 : 0))).i };
  }
};
