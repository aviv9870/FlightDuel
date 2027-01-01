import React from 'react';
import type { Character } from './duels/guessWho';

const HAIR = { black: '#27272a', brown: '#7c4a21', blonde: '#f5c542', ginger: '#e2621b', white: '#eef2f7', bald: '' };
const SHIRT = { white: '#f8fafc', blue: '#2563eb', red: '#dc2626', green: '#16a34a', yellow: '#facc15', purple: '#9333ea', black: '#18181b' };
const SKIN = ['#f6c9a0', '#e5a873', '#c98752', '#8d5a34'];
const INK = '#3b2412';

const HATS: Record<Exclude<Character['hat'], ''>, React.ReactNode> = {
  pilot: <><path d="M25 27c2-13 48-13 50 0l-4 6H29Z" fill="#1e3a8a" /><path d="M29 32h42l5 6H24Z" fill="#0f172a" /><path d="M42 24h16l-8 5Z" fill="#facc15" /></>,
  police: <><path d="M24 24c4-12 48-12 52 0l-6 8H30Z" fill="#1d4ed8" /><path d="M29 31h42l4 6H25Z" fill="#111827" /><circle cx="50" cy="23" r="4.500" fill="#e2e8f0" /></>,
  beret: <><path d="M22 31c-2-15 46-22 56-4 2 6-50 12-56 4Z" fill="#be123c" /><path d="M52 15v-5" stroke="#be123c" strokeWidth="3" /></>,
  chef: <path d="M30 34V24c-10-3-5-16 6-13 5-8 23-8 28 0 11-3 16 10 6 13v10Z" fill="#fff" stroke="#cbd5e1" />,
  nurse: <><path d="M31 32l3-15h32l3 15Z" fill="#fff" stroke="#cbd5e1" /><path d="M50 19v9M45.500 23.500h9" stroke="#dc2626" strokeWidth="3" /></>,
  cap: <><path d="M27 33c0-22 46-22 46 0Z" fill="#0ea5e9" /><path d="M60 30c12-1 24 2 27 7H62Z" fill="#0369a1" /></>,
  detective: <><path d="M20 34c5-4 8-6 10-14 5-8 35-8 40 0 2 8 5 10 10 14Z" fill="#a16207" /><path d="M30 24h40M44 12v20M57 12v20" stroke="#713f12" strokeWidth="1.500" /></>,
  straw: <><ellipse cx="50" cy="32" rx="37" ry="6" fill="#eab308" /><path d="M32 31c0-19 36-19 36 0Z" fill="#fde047" /><path d="M32 28h36" stroke="#16a34a" strokeWidth="3.500" /></>
};

/** A wooden marionette hanging from its control bar, drawn only from the character's traits */
export const Puppet: React.FC<{ c: Character; index: number }> = ({ c, index }) => {
  const hair = HAIR[c.hair], skin = SKIN[(index * 3 + (index >> 2)) % 4], woman = c.sex === 'f';
  return (
    <svg viewBox="0 0 100 112" className="w-full block" aria-hidden="true">
      <path d="M50 4 30 30M50 4l20 26M50 4 14 92M50 4l36 88" stroke="#e2e8f0" strokeOpacity=".55" strokeWidth=".8" />
      <path d="M30 4h40" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" />
      {woman && hair && <path d="M24 46c0-36 52-36 52 0l4 36c-8 6-52 6-60 0Z" fill={hair} />}
      <path d="M14 112c0-22 12-30 36-30s36 8 36 30Z" fill={SHIRT[c.shirt]} stroke="#0f172a" strokeOpacity=".35" />
      <path d="M43 74h14v10c-4 4-10 4-14 0Z" fill={skin} />
      <circle cx="24" cy="53" r="5" fill={skin} /><circle cx="76" cy="53" r="5" fill={skin} />
      <path d="M26 46c0-28 48-28 48 0v10c0 30-48 30-48 0Z" fill={skin} stroke={INK} strokeOpacity=".3" />
      {hair && (woman
        ? <path d="M25 50c-1-32 51-32 50 0-5-3-9-9-11-14-10 6-24 7-32 5-2 4-4 7-7 9Z" fill={hair} />
        : <path d="M25 47c-3-31 53-31 50 0l-5-10c-12 3-28 3-40 0Z" fill={hair} />)}
      {c.face === 'beard' && <path d="M26 54c2 8 8 9 14 8h20c6 1 12 0 14-8 2 32-50 32-48 0Z" fill={hair || INK} />}
      <circle cx="33" cy="62" r="4.500" fill="#f43f5e" fillOpacity=".4" /><circle cx="67" cy="62" r="4.500" fill="#f43f5e" fillOpacity=".4" />
      <circle cx="40" cy="51" r="5" fill="#fff" /><circle cx="60" cy="51" r="5" fill="#fff" />
      <circle cx="40.500" cy="51.500" r="2.700" fill="#0f172a" /><circle cx="59.500" cy="51.500" r="2.700" fill="#0f172a" />
      {woman && <path d="m34 47-3-3M66 47l3-3M37 45l-1-3M63 45l1-3" stroke="#0f172a" strokeWidth="1.600" strokeLinecap="round" />}
      <circle cx="50" cy="58" r="3" fill={INK} fillOpacity=".45" />
      {/* hinged marionette jaw */}
      <path d="M42 64v12M58 64v12" stroke={INK} strokeWidth="1.200" strokeOpacity=".7" />
      <path d="M43 66h14c0 7-14 7-14 0Z" fill={woman ? '#e11d48' : '#7f1d1d'} />
      {c.face === 'mustache' && <path d="M50 61c-5-3-14-1-16 5 6 1 12 0 16-3 4 3 10 4 16 3-2-6-11-8-16-5Z" fill={hair || INK} stroke={INK} strokeOpacity=".35" strokeWidth=".7" />}
      {c.glasses && <g fill="#38bdf8" fillOpacity=".28" stroke="#0f172a" strokeWidth="2.400"><rect x="31" y="44" width="17" height="14" rx="5" /><rect x="52" y="44" width="17" height="14" rx="5" /><path d="M48 49h4" /></g>}
      {c.hat && HATS[c.hat]}
      {c.acc === 'earrings' && <g fill="#fbbf24" stroke="#b45309"><circle cx="23" cy="62" r="4" /><circle cx="77" cy="62" r="4" /></g>}
      {c.acc === 'tie' && <path d="M46 86h8l-2 5 4 14-6 6-6-6 4-14Z" fill="#0f172a" stroke="#f8fafc" strokeWidth=".8" />}
      {c.acc === 'chain' && <><path d="M35 84c2 20 28 20 30 0" fill="none" stroke="#fbbf24" strokeWidth="3" strokeDasharray="4 1.500" /><circle cx="50" cy="101" r="4.500" fill="#fde047" stroke="#b45309" /></>}
      {c.acc === 'scarf' && <><path d="M32 81c8 7 28 7 36 0l2 8c-10 7-30 7-40 0Z" fill="#f97316" /><path d="m58 90 8-1 3 17-9 2Z" fill="#ea580c" /></>}
      {c.acc === 'headset' && <><path d="M23 50c-2-40 56-40 54 0" fill="none" stroke="#0f172a" strokeWidth="4" /><rect x="18" y="46" width="9" height="15" rx="4" fill="#ef4444" /><rect x="73" y="46" width="9" height="15" rx="4" fill="#ef4444" /><path d="M23 61c2 9 9 12 17 11" fill="none" stroke="#0f172a" strokeWidth="2" /></>}
    </svg>
  );
};
