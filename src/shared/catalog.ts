import type { Engine } from './session';
import { ultimateTtt } from '../games/duels/ultimateTtt';
import { dotsBoxes } from '../games/duels/dotsBoxes';
import { memoryDuel } from '../games/duels/memoryDuel';
import { blackjackDuel } from '../games/duels/blackjackDuel';
import { reflexDuel } from '../games/duels/reflexDuel';
import { riddleRush } from '../games/duels/riddleRush';
import { mastermind } from '../games/duels/mastermind';

export const ENGINES: Record<string, Engine> = Object.fromEntries(
  [ultimateTtt, dotsBoxes, memoryDuel, blackjackDuel, reflexDuel, riddleRush, mastermind].map((e) => [e.id, e as Engine])
);
/** Lobby content, identical on both phones */
export const CATALOG = [
  {
    title: 'משחקי דו-קרב',
    games: [
      { id: 'battleship', icon: '🚢', name: 'צוללות', sub: 'לוח סודי 8×8 — הטבע את צי היריב' },
      { id: 'connect4', icon: '🟡', name: 'ארבע בשורה', sub: 'לוח 7×6 קלאסי עם ניקוד' },
      { id: 'ultimate_ttt', icon: '❌', name: 'איקס-עיגול משודרג', sub: '9 לוחות בתוך לוח אחד גדול' },
      { id: 'dots_boxes', icon: '🔲', name: 'קווים וריבועים', sub: 'סגור ריבוע וקבל תור נוסף' },
      { id: 'memory_duel', icon: '🧳', name: 'דו-קרב זיכרון', sub: 'מי ימצא יותר זוגות?' },
      { id: 'blackjack_duel', icon: '🃏', name: 'דו-קרב 21', sub: 'משוך או עצור — הטוב מ-5' },
      { id: 'reflex_duel', icon: '⚡', name: 'תגובה מהירה', sub: 'לחץ כשהמסך ירוק — הטוב מ-5' }
    ]
  },
  {
    title: 'משחקי חידות',
    games: [
      { id: 'wordduel', icon: '🔤', name: 'דואל מילים', sub: 'מרוץ לפיצוח מילה סודית בעברית' },
      { id: 'riddle_rush', icon: '💡', name: 'חידות היגיון וטריוויה', sub: '7 חידות — הראשון שעונה נכון זוכה' },
      { id: 'mastermind', icon: '🎯', name: 'בול פגיעה', sub: 'פצח את קוד 4 הצבעים של היריב' }
    ]
  }
];
export const GAME_IDS = CATALOG.flatMap((c) => c.games.map((g) => g.id)).concat('diag');
