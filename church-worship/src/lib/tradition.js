/**
 * Which church Ambo is serving. Catholic parishes use the Lectionary for Mass
 * (built in). Methodist, Presbyterian and other Protestant congregations read
 * from their church's almanac, which the congregation enters itself — the
 * almanac is the church's own publication, so it is typed or pasted once and
 * kept on this computer, never bundled.
 */

import { useContent } from '../store/useContent'
import { uid } from './id'
import { fetchPassage, preferredBible, BIBLES } from './bible'
import { textToScreens } from './massBuilder'

export const TRADITIONS = {
  catholic: { label: 'Catholic', blurb: 'The Mass, with the Lectionary built in', service: 'Mass' },
  methodist: { label: 'Methodist', blurb: 'Readings from the Methodist almanac', service: 'Service' },
  presbyterian: { label: 'Presbyterian', blurb: 'Readings from the Presbyterian almanac', service: 'Service' },
  protestant: { label: 'Other Protestant', blurb: 'Readings you enter, in your own order', service: 'Service' },
}

export const useTradition = () => useContent((s) => s.tradition) ?? 'catholic'
export const isCatholic = (t) => (t ?? 'catholic') === 'catholic'
export const almanacName = (t) =>
  t === 'methodist' ? 'Methodist almanac' : t === 'presbyterian' ? 'Presbyterian almanac' : 'Almanac'

/** "Isaiah 9:2-7; Luke 2:1-14" or one per line → [{ label, citation }]. Lines may be "First Lesson: Isaiah 9:2-7". */
export function parseReadings(text) {
  return String(text ?? '')
    .split(/\n|;/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^([A-Za-z ]{3,24}):\s*(.+)$/)
      return m ? { label: m[1].trim(), citation: m[2].trim() } : { label: '', citation: l }
    })
}

export const readingsToText = (rs) => (rs ?? []).map((r) => (r.label ? `${r.label}: ${r.citation}` : r.citation)).join('\n')

/**
 * Whole-year paste: one line per day, `YYYY-MM-DD | Day name | reading; reading`.
 * Returns { days, skipped } — skipped are the lines that couldn't be read.
 */
export function parseAlmanac(text) {
  const days = {}
  const skipped = []
  for (const line of String(text ?? '').split(/\r?\n/)) {
    if (!line.trim()) continue
    const parts = line.split(/\s*[|\t]\s*/)
    const date = parts[0]?.match(/^\d{4}-\d{2}-\d{2}$/)?.[0]
    if (!date || parts.length < 3) {
      skipped.push(line.trim())
      continue
    }
    days[date] = { name: parts[1], colour: '', readings: parseReadings(parts.slice(2).join(';')) }
  }
  return { days, skipped }
}

/** Build the day's readings from the almanac into the open service. */
export async function buildAlmanacService(date, { onProgress } = {}) {
  const st = useContent.getState()
  const day = st.almanac[date]
  if (!day?.readings?.length) throw new Error('No readings are entered for this date yet.')
  const bible = preferredBible()
  const group = `almanac-${date}`
  const items = []
  for (const [i, r] of day.readings.entries()) {
    onProgress?.(i, r.citation)
    const passage = await fetchPassage(r.citation, { bible })
    const text = passage.verses.map((v) => v.text).join(' ')
    const title = r.label || passage.book
    items.push({
      id: uid('it'),
      type: 'scripture',
      title: `${title} · ${r.citation}`,
      subtitle: '',
      themeId: 'theme_scripture',
      background: null,
      notes: '',
      autoAdvance: 0,
      lectionary: { group },
      slides: textToScreens(text, 60, title, `${r.citation} · ${BIBLES[bible].source}`),
    })
  }
  st.insertLectionary(group, items)
  st.setAutoTitle(day.name || 'Sunday service')
  return { items, day }
}
