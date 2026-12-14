import type { StudyState, StudyItem } from './study.ts';
import { dateKey, dayNumber, isRetained, validDate } from './study.ts';

export const PARTNER_PROFILE_KEY = 'hsk3.partner.profile';
export const PARTNER_SNAPSHOTS_KEY = 'hsk3.partner.snapshots';
export type PartnerProfile = { id: string; name: string };
export type PartnerSnapshot = {
    version: 1; id: string; name: string; created: string; level: number; exam: string;
    total: number; introduced: number; retained: number; activeDays: number;
    skills: { listening: number; speaking: number; reading: number; writing: number };
};
const MAX_PAYLOAD = 2000;
export function createPartnerProfile(raw: string | null): PartnerProfile {
    try {
        const parsed = JSON.parse(raw || 'null');
        if (parsed && /^[a-f0-9]{16}$/.test(parsed.id) && typeof parsed.name === 'string') return { id: parsed.id, name: parsed.name.slice(0, 40) };
    } catch { /* Start a new local sharing identity when the saved profile is invalid. */ }
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    return { id: Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''), name: '' };
}
export function makePartnerSnapshot(profile: PartnerProfile, state: StudyState, items: StudyItem[], now = new Date()): PartnerSnapshot {
    const today = dateKey(now);
    const startDay = dayNumber(today) - 6;
    const core = items.filter(i => i.level <= state.plan.level);
    const active = new Set<string>();
    const skills = { listening: 0, speaking: 0, reading: 0, writing: 0 };
    for (const [day, ids] of Object.entries(state.activities)) {
        if (dayNumber(day) < startDay || dayNumber(day) > dayNumber(today)) continue;
        if (ids.length) active.add(day);
        for (const skill of Object.keys(skills) as (keyof typeof skills)[]) {
            if (ids.some(id => /^\d+-/.test(id) && id.endsWith(`-${skill}`))) skills[skill]++;
        }
    }
    for (const recall of Object.values(state.reviews)) {
        if (dayNumber(recall.lastDay) >= startDay && dayNumber(recall.lastDay) <= dayNumber(today)) active.add(recall.lastDay);
    }
    return { version: 1, id: profile.id, name: profile.name.trim().slice(0, 40), created: now.toISOString(), level: state.plan.level, exam: state.plan.exam,
        total: core.length, introduced: core.filter(i => !!state.reviews[i.id]).length,
        retained: core.filter(i => isRetained(state.reviews[i.id])).length, activeDays: active.size, skills };
}
export function validatePartnerSnapshot(value: unknown): PartnerSnapshot {
    const s = value as PartnerSnapshot;
    const integer = (n: unknown, max: number) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max;
    if (!s || s.version !== 1 || typeof s.id !== 'string' || !/^[a-f0-9]{16}$/.test(s.id) || typeof s.name !== 'string' || s.name.length > 40 || typeof s.created !== 'string' || s.created.length > 30 || !Number.isFinite(Date.parse(s.created)) || ![1, 2, 3, 4, 5, 6, 7].includes(s.level) || !validDate(s.exam) || !integer(s.total, 20000) || s.total === 0 || !integer(s.introduced, s.total) || !integer(s.retained, s.introduced) || !integer(s.activeDays, 7) || !s.skills || !['listening', 'speaking', 'reading', 'writing'].every(k => integer(s.skills[k as keyof typeof s.skills], 7))) throw new Error('This check-in link is invalid or uses an unsupported version. Ask your partner for a fresh link.');
    // Copy only the schema, dropping any extra properties supplied by a URL.
    return { version: 1, id: s.id, name: s.name, created: s.created, level: s.level, exam: s.exam, total: s.total, introduced: s.introduced, retained: s.retained, activeDays: s.activeDays, skills: { listening: s.skills.listening, speaking: s.skills.speaking, reading: s.skills.reading, writing: s.skills.writing } };
}
export function encodePartner(snapshot: PartnerSnapshot): string {
    const bytes = new TextEncoder().encode(JSON.stringify(validatePartnerSnapshot(snapshot)));
    return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decodePartner(fragment: string): PartnerSnapshot {
    const payload = new URLSearchParams(fragment.replace(/^#/, '')).get('checkin');
    if (!payload || payload.length > MAX_PAYLOAD || !/^[A-Za-z0-9_-]+$/.test(payload)) throw new Error('This check-in link is incomplete or too large. Ask your partner to copy the full link.');
    try {
        const bytes = Uint8Array.from(atob(payload.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
        return validatePartnerSnapshot(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
    } catch { throw new Error('This check-in could not be read. Ask your partner for a fresh link.'); }
}
export function partnerUrl(snapshot: PartnerSnapshot, currentUrl: string): string {
    const url = new URL(currentUrl);
    url.search = ''; // Do not include development flags or unrelated query data.
    url.hash = `checkin=${encodePartner(snapshot)}`;
    return url.toString();
}
export function savePartnerSnapshot(existing: PartnerSnapshot[], incoming: PartnerSnapshot): PartnerSnapshot[] {
    const previous = existing.find(s => s.id === incoming.id);
    if (previous && Date.parse(previous.created) >= Date.parse(incoming.created)) return existing;
    return [incoming, ...existing.filter(s => s.id !== incoming.id)].slice(0, 6);
}
export function loadPartnerSnapshots(raw: string | null): PartnerSnapshot[] {
    try {
        const parsed: unknown = JSON.parse(raw || '[]');
        if (!Array.isArray(parsed)) return [];
        return parsed.slice(0, 6).flatMap(value => { try { return [validatePartnerSnapshot(value)]; } catch { return []; } });
    } catch { return []; }
}
