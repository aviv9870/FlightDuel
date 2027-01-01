import { COUPLES_QUESTIONS } from '../../shared/couplesQuestions';
import { isIdx, shuffle, type Base, type Engine, type Msg, type Result } from '../../shared/session';

export const COUNT = 10;
const ALL = COUPLES_QUESTIONS.map((_, i) => i);
let used: number[] = []; // questions of earlier rounds, so that a rematch brings new ones
function drawQuestions(): number[] {
  let fresh = ALL.filter((i) => !used.includes(i));
  if (fresh.length < COUNT) {
    used = used.slice(-COUNT); // all were asked: start over, without the last round's questions
    fresh = ALL.filter((i) => !used.includes(i));
  }
  const list = shuffle(fresh).slice(0, COUNT);
  used = [...used, ...list];
  return list;
}

export interface CouplesState extends Base {
  q: number[]; // question ids, drawn by the host
  mine: number[]; // my answers about myself
  theirs: number[] | null; // arrives when the partner has answered everything; shown only in the results
  guess: number[]; // what I think the partner answered
  theirGuess: number[] | null;
}
type S = CouplesState;
export type Phase = 'loading' | 'setup_quiz' | 'waiting_partner' | 'guessing' | 'waiting_guesses' | 'results';
export const phase = (s: S): Phase =>
  !s.q.length ? 'loading' : s.mine.length < COUNT ? 'setup_quiz' : !s.theirs ? 'waiting_partner' : s.guess.length < COUNT ? 'guessing' : !s.theirGuess ? 'waiting_guesses' : 'results';
const hits = (a: number[], b: number[]) => a.filter((x, i) => x === b[i]).length;
/** Percent of right guesses: [mine about the partner, the partner's about me] */
export const scores = (s: S): [number, number] => [(hits(s.guess, s.theirs || []) * 100) / COUNT, (hits(s.theirGuess || [], s.mine) * 100) / COUNT];
const isSheet = (v: any): v is number[] => Array.isArray(v) && v.length === COUNT && v.every((o) => isIdx(o, 4));

export const couplesQuiz: Engine<S> = {
  id: 'couples_quiz',
  title: 'זוג מנצח?',
  init: (b) => ({ ...b, q: [], mine: [], theirs: null, guess: [], theirGuess: null }),
  start(s) {
    if (s.me !== 1) return [];
    if (!s.q.length) s.q = drawQuestions();
    return [{ kind: 'QUIZ', ids: s.q }];
  },
  act(s, a): Msg[] | void {
    const now = phase(s), sheet = now === 'setup_quiz' ? s.mine : now === 'guessing' ? s.guess : null;
    if (!sheet) return;
    if (a.k === 'BACK') sheet.pop();
    else if (a.k === 'PICK' && isIdx(a.o, 4)) {
      sheet.push(a.o);
      if (sheet.length === COUNT) return [{ kind: now === 'setup_quiz' ? 'ANSWERS' : 'GUESSES', answers: sheet }];
    }
  },
  recv(s, p) {
    if (p.kind === 'QUIZ' && s.me === 2 && !s.q.length && Array.isArray(p.ids) && p.ids.length === COUNT && p.ids.every((i: any) => isIdx(i, ALL.length))) s.q = p.ids;
    else if (p.kind === 'ANSWERS' && !s.theirs && isSheet(p.answers)) s.theirs = p.answers;
    else if (p.kind === 'GUESSES' && !s.theirGuess && isSheet(p.answers)) s.theirGuess = p.answers;
  },
  result(s): Result {
    if (phase(s) !== 'results') return 0;
    const [a, b] = scores(s);
    return a === b ? 3 : a > b ? s.me : s.opp;
  },
  // The bot fills both sheets at random, right after the player finished answering
  botDelay: (s) => (s.theirs && ['setup_quiz', 'guessing'].includes(phase(s)) ? 30 : null),
  bot: () => ({ k: 'PICK', o: Math.floor(Math.random() * 4) })
};
