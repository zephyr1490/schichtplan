// Kalender-Export als .ics (Google Kalender, Apple, Outlook). Jeder Dienst ist ein durchgehender Termin,
// Nachtdienste enden am Folgetag. Die UID hängt nur am Datum: wer neu importiert, ändert die Termine statt sie zu verdoppeln.
import { addTage } from './zeit.js';
import { anzeigeName } from './zeit.js';

const CRLF = '\r\n';
const esc = (t) => String(t).replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function falten(zeile) { // max. 75 Zeichen je Zeile, Fortsetzung beginnt mit Leerzeichen
  const teile = []; let rest = zeile;
  while (rest.length > 70) { teile.push(rest.slice(0, 70)); rest = ' ' + rest.slice(70); }
  teile.push(rest);
  return teile.join(CRLF);
}
const dt = (datum, zeit) => `${datum.replaceAll('-', '')}T${zeit.replace(':', '')}00`;
const utcStempel = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

const ZEITZONE = [
  'BEGIN:VTIMEZONE', 'TZID:Europe/Vienna',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
  'END:VTIMEZONE',
];

// opt: {von, bis ('JJJJ-MM-TT'), mitWr (bool), jetzt (ms)}
export function icsErzeugen(eintraege, wochenruhen, opt = {}) {
  const jetzt = opt.jetzt ?? Date.now();
  const stempel = utcStempel(jetzt), seq = Math.floor(jetzt / 1000);
  const z = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dienstplan//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Dienstplan', 'X-WR-TIMEZONE:Europe/Vienna', ...ZEITZONE];
  let anzahl = 0;
  const termin = (uid, titel, start, ende, beschreibung) => {
    z.push('BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${stempel}`, `LAST-MODIFIED:${stempel}`, `SEQUENCE:${seq}`,
      `DTSTART;TZID=Europe/Vienna:${start}`, `DTEND;TZID=Europe/Vienna:${ende}`, `SUMMARY:${esc(titel)}`);
    if (beschreibung) z.push(`DESCRIPTION:${esc(beschreibung)}`);
    z.push('TRANSP:OPAQUE', 'END:VEVENT'); anzahl++;
  };
  for (const e of [...eintraege].sort((a, b) => a.datum.localeCompare(b.datum))) {
    if (e.ruhe || !e.beginn || !e.ende) continue;
    if ((opt.von && e.datum < opt.von) || (opt.bis && e.datum > opt.bis)) continue;
    const endTag = e.endeFolgetag ? addTage(e.datum, 1) : e.datum;
    const zeilen = [`${e.code}${e.baz ? ` · bAZ ${e.baz}` : ''}`];
    if (e.nrv) zeilen.push('NRV');
    if (e.kategorie && e.kategorie !== 'geplant') zeilen.push(e.kategorie === 'zusatzschicht' ? 'Zusatzschicht' : 'Änderung');
    termin(`dienst-${e.datum}@dienstplan`, anzeigeName(e.code) + (e.nrv ? ' NRV' : ''), dt(e.datum, e.beginn), dt(endTag, e.ende), zeilen.join('\n'));
  }
  if (opt.mitWr) {
    for (const w of wochenruhen) {
      const [sd, sz] = w.start.split(' '), [ed, ez] = w.ende.split(' ');
      if ((opt.von && ed < opt.von) || (opt.bis && sd > opt.bis)) continue;
      termin(`wr-${w.start.replace(/[ :]/g, '')}@dienstplan`, 'WR', dt(sd, sz), dt(ed, ez), 'Wochenruhe');
    }
  }
  z.push('END:VCALENDAR');
  return { text: z.map(falten).join(CRLF) + CRLF, anzahl };
}
