import data from './logo.json';

const art = data.shapes
  .map((s) => `<path d="${s.d}" fill="${s.fill || 'none'}"${s.stroke ? ` stroke="${s.stroke}" stroke-width="${s.width}" stroke-linecap="round"` : ''}/>`)
  .join('');

/** Marionette control lifting an airliner. Generated from logo.json, like the Android launcher icon. */
export const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${data.crop.join(' ')}" role="img" aria-label="FlightDuel"><defs><linearGradient id="fdbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${data.top}"/><stop offset="1" stop-color="${data.bottom}"/></linearGradient></defs><rect x="${data.crop[0]}" y="${data.crop[1]}" width="${data.crop[2]}" height="${data.crop[3]}" rx="16" fill="url(#fdbg)"/>${art}</svg>`;
