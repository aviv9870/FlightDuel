import type { Engine } from './session';
import { ultimateTtt } from '../games/duels/ultimateTtt';
import { dotsBoxes } from '../games/duels/dotsBoxes';
import { memoryDuel } from '../games/duels/memoryDuel';
import { blackjackDuel } from '../games/duels/blackjackDuel';
import { reflexDuel } from '../games/duels/reflexDuel';
import { riddleRush } from '../games/duels/riddleRush';
import { mastermind } from '../games/duels/mastermind';

interface Entry { id: string; icon: string; name: string; sub: string; tag?: string }

/** Engines drawn by DuelGame. The other games have their own component. */
export const ENGINES: Record<string, Engine> = Object.fromEntries(
  [ultimateTtt, dotsBoxes, memoryDuel, blackjackDuel, reflexDuel, riddleRush, mastermind].map((e) => [e.id, e as Engine])
);
export const CATALOG: { title: string; games: Entry[] }[] = [
  {
    title: 'זוגות',
    games: [{ id: 'couples_quiz', icon: '💞', name: 'זוג מנצח?', sub: 'ענו על 10 שאלות ונחשו מה השני ענה', tag: 'זוגות' }]
  },
  {
    title: 'לוח ואסטרטגיה',
    games: [
      { id: 'chess', icon: '👑', name: 'שחמט', sub: 'כל החוקים, עם או בלי שעון' },
      { id: 'checkers', icon: '🟢', name: 'דמקה', sub: 'חובת אכילה, שרשראות ומלכות' },
      { id: 'tictactoe', icon: '⭕', name: 'איקס-עיגול', sub: 'קלאסי או מצב נעלם בלי תיקו' },
      { id: 'ultimate_ttt', icon: '❌', name: 'איקס-עיגול משודרג', sub: '9 לוחות בתוך לוח אחד גדול' },
      { id: 'connect4', icon: '🟡', name: 'ארבע בשורה', sub: 'לוח 7×6 קלאסי עם ניקוד' },
      { id: 'battleship', icon: '🚢', name: 'צוללות', sub: 'לוח סודי 8×8 — הטבע את צי היריב' },
      { id: 'dots_boxes', icon: '🔲', name: 'קווים וריבועים', sub: 'סגור ריבוע וקבל תור נוסף' }
    ]
  },
  {
    title: 'קלפים ודמויות',
    games: [
      { id: 'taki', icon: '🌈', name: 'טאקי', sub: 'רצפים, +2, סופר טאקי ומלך' },
      { id: 'poker', icon: '🪙', name: 'פוקר טקסס הולדם', sub: '1,000 צ׳יפים וירטואליים לכל אחד' },
      { id: 'guess_who', icon: '🎭', name: 'נחש מי', sub: '24 בובות — מי הדמות הסודית?' },
      { id: 'blackjack_duel', icon: '🃏', name: 'דו-קרב 21', sub: 'משוך או עצור — הטוב מ-5' },
      { id: 'memory_duel', icon: '🧳', name: 'דו-קרב זיכרון', sub: 'מי ימצא יותר זוגות?' }
    ]
  },
  {
    title: 'חידות, מילים וזריזות',
    games: [
      { id: 'riddle_rush', icon: '💡', name: 'חידות היגיון וטריוויה', sub: '7 חידות — הראשון שעונה נכון זוכה' },
      { id: 'wordduel', icon: '🔤', name: 'דואל מילים', sub: 'פצח מילה סודית בעברית' },
      { id: 'mastermind', icon: '🎯', name: 'בול פגיעה', sub: 'פצח את קוד 4 הצבעים של היריב' },
      { id: 'reflex_duel', icon: '⚡', name: 'תגובה מהירה', sub: 'לחץ כשהמסך ירוק — הטוב מ-5' }
    ]
  }
];
export const GAME_IDS = CATALOG.flatMap((c) => c.games.map((g) => g.id)).concat('diag');
