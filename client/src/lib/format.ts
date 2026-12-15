const pad = (n: number) => String(n).padStart(2, '0');

export function dayParts(iso: string) {
  const d = new Date(iso);
  return {
    weekday: d.toLocaleDateString('en-GB', { weekday: 'short' }),
    day: String(d.getDate()),
    month: d.toLocaleDateString('en-GB', { month: 'short' }),
  };
}
export const timeOf = (iso: string) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const timeRange = (a: string, b: string) => `${timeOf(a)} to ${timeOf(b)}`;
export const dateOf = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const dateTimeOf = (iso: string) => `${dateOf(iso)}, ${timeOf(iso)}`;
/** Local calendar day as YYYY-MM-DD (matches `<input type="date">`). */
export const dayKey = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const timeInputOf = timeOf;
/** Combine a local date (YYYY-MM-DD) and time (HH:mm) into an ISO instant. */
export const toIso = (date: string, time: string) => new Date(`${date}T${time}`).toISOString();
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const roleLabel = (r: string) => (r === 'professor' ? 'Professor' : r === 'ta' ? 'TA' : 'Student');
export const wordCount = (s: string) => { const t = s.trim(); return t ? t.split(/\s+/).length : 0; };
