import { useEffect, useState } from 'react';
import type { StudyItem, StudyState } from '../lib/study';
import { levelLabel } from '../lib/study';
import { createPartnerProfile, decodePartner, loadPartnerSnapshots, makePartnerSnapshot, PARTNER_PROFILE_KEY, PARTNER_SNAPSHOTS_KEY, partnerUrl, savePartnerSnapshot } from '../lib/partners';
import type { PartnerSnapshot } from '../lib/partners';
import { readStorage, writeStorage } from '../lib/storage';

const percent = (s: PartnerSnapshot) => Math.round(s.retained / s.total * 100);
const stamp = (s: PartnerSnapshot) => new Date(s.created).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const skills = ['listening', 'speaking', 'reading', 'writing'] as const;
const challenges = {
    listening: 'Swap a 45-second voice note about your week. Each partner recalls two details before listening again.',
    speaking: 'Have a five-minute conversation about a shared topic. Each partner asks two follow-up questions and gives one helpful correction.',
    reading: 'Choose a short passage at the lower of your two target levels. Read separately, close it, then compare your summaries.',
    writing: 'Exchange three sentences using this week’s grammar. Give one correction and one follow-up question, then rewrite from memory.',
};
function SnapshotCard({ snapshot, label }: { snapshot: PartnerSnapshot; label: string }) {
    return <article className="partner-card"><span className="study-eyebrow">{label}</span><h3>{snapshot.name || 'Study partner'}</h3><p>{levelLabel(snapshot.level)} · goal {snapshot.exam}</p>
        <strong className="partner-retention">{percent(snapshot)}% retained</strong><progress aria-label={`${snapshot.name || label} retained syllabus items`} max={snapshot.total} value={snapshot.retained} />
        <p>{snapshot.introduced.toLocaleString()} / {snapshot.total.toLocaleString()} introduced · {snapshot.activeDays} recorded study days in the last 7 days</p>
        <dl className="partner-skills">{skills.map(skill => <div key={skill}><dt>{skill}</dt><dd>{snapshot.skills[skill]} / 7 days</dd></div>)}</dl>
        <small>As of {stamp(snapshot)} · self-reported snapshot</small>
    </article>;
}
export function PartnerExchange({ state, items }: { state: StudyState; items: StudyItem[] }) {
    const [profile, setProfile] = useState(() => createPartnerProfile(readStorage(PARTNER_PROFILE_KEY)));
    const [partners, setPartners] = useState(() => loadPartnerSnapshots(readStorage(PARTNER_SNAPSHOTS_KEY)));
    const [incoming, setIncoming] = useState<PartnerSnapshot | null>(null);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [expanded, setExpanded] = useState(false);
    const [shared, setShared] = useState<{ snapshot: PartnerSnapshot; url: string } | null>(null);
    useEffect(() => {
        if (!writeStorage(PARTNER_PROFILE_KEY, JSON.stringify(profile))) setNotice('Browser storage is unavailable. Keep exported links to retain your check-ins.');
    }, [profile]);
    useEffect(() => {
        const readLink = () => {
            if (!new URLSearchParams(location.hash.slice(1)).has('checkin')) return;
            setExpanded(true);
            try { setIncoming(decodePartner(location.hash)); setError(''); }
            catch (reason) { setError(reason instanceof Error ? reason.message : 'The link could not be read.'); setIncoming(null); }
        };
        readLink(); window.addEventListener('hashchange', readLink);
        return () => window.removeEventListener('hashchange', readLink);
    }, []);
    function clearLink() {
        const url = new URL(location.href); url.hash = '';
        history.replaceState(null, '', url);
        setIncoming(null); setError('');
    }
    function persist(next: PartnerSnapshot[]) {
        setPartners(next);
        if (!writeStorage(PARTNER_SNAPSHOTS_KEY, JSON.stringify(next))) setNotice('This check-in is only available until you close the page because browser storage is unavailable.');
    }
    const mine = makePartnerSnapshot({ ...profile, name: profile.name || 'You' }, state, items);
    const oldest = incoming && partners.find(p => p.id === incoming.id);
    const olderLink = !!(oldest && incoming && Date.parse(oldest.created) >= Date.parse(incoming.created));
    return <details className="study-panel partner-panel" open={expanded} onToggle={event => setExpanded(event.currentTarget.open)}>
        <summary><span>Study together</span><small>{partners.length ? `${partners.length} saved partner check-in${partners.length === 1 ? '' : 's'}` : 'Exchange progress · no accounts needed'}</small></summary>
        <p>Create a weekly check-in link, send it to a partner, and ask for theirs. Each link carries a snapshot inside its URL fragment. No login, database or upload is needed.</p>
        {error && <div className="study-notice" role="alert">{error}<p><button onClick={clearLink}>Dismiss invalid link</button></p></div>}
        {incoming && <div className="partner-incoming"><h2>{incoming.id === profile.id ? 'Preview of your shared check-in' : `A check-in from ${incoming.name || 'your study partner'}`}</h2><SnapshotCard snapshot={incoming} label="Shared with you" />
            <p>This is a snapshot from {stamp(incoming)}, not a live connection. Saving it never changes your own study progress.</p>
            {olderLink && <p>You already have this check-in or a newer one saved.</p>}
            <div className="study-actions"><button disabled={incoming.id === profile.id || olderLink} onClick={() => { persist(savePartnerSnapshot(partners, incoming)); setNotice('Partner check-in saved on this device.'); clearLink(); }}>Save partner check-in</button><button onClick={clearLink}>Dismiss check-in</button></div>
        </div>}
        <div className="partner-create"><h3>Share your week</h3><label>Nickname (optional)<input maxLength={40} value={profile.name} onChange={e => setProfile({ ...profile, name: e.target.value })} placeholder="How your partner knows you" /></label>
            <p className="study-muted">Includes your nickname, target, goal date, cumulative item counts and recorded activity over seven days. It leaves out individual words, answers and full review history. Anyone with the link can read it; the URL fragment is not sent to GitHub Pages. It is readable data, not encryption.</p>
            <button onClick={() => { const snapshot = makePartnerSnapshot(profile, state, items); setShared({ snapshot, url: partnerUrl(snapshot, location.href) }); setNotice('Check-in created. Review it below, then copy or share the link.'); }}>Create my check-in</button>
            {shared && <div className="study-feedback"><SnapshotCard snapshot={shared.snapshot} label="Your link contains this snapshot" /><label>Your check-in link<textarea readOnly value={shared.url} onFocus={e => e.target.select()} /></label>
                <div className="study-actions"><button onClick={async () => { try { await navigator.clipboard.writeText(shared.url); setNotice('Link copied. Send it to your study partner.'); } catch { setNotice('Select and copy the link above; this browser could not access the clipboard.'); } }}>Copy check-in link</button>
                    {typeof navigator.share === 'function' && <button onClick={async () => { try { await navigator.share({ title: 'My HSK study check-in', url: shared.url }); } catch (e) { if (!(e instanceof Error && e.name === 'AbortError')) setNotice('Sharing was unavailable. You can copy the link instead.'); } }}>Share…</button>}
                </div><p className="study-muted">This link stays unchanged as you study. Create a fresh check-in whenever you want to share an update.</p>
            </div>}
        </div>
        {partners.map(partner => {
            const focus = [...skills].sort((a, b) => (mine.skills[a] + partner.skills[a]) - (mine.skills[b] + partner.skills[b]))[0];
            const stale = Date.now() - Date.parse(partner.created) > 7 * 86400000;
            return <section className="partner-comparison" key={partner.id}><h3>You & {partner.name || 'your partner'}</h3>{stale && <p className="study-notice">This check-in is over a week old. Ask your partner for a fresh link before comparing activity.</p>}
                <div className="partner-pair"><SnapshotCard snapshot={mine} label="Your current progress" /><SnapshotCard snapshot={partner} label="Saved partner snapshot" /></div>
                <p className="study-muted">Percentages reflect each person’s own target, not equal workloads or exam scores. Review-only days from older app versions may be undercounted. Your saved partner’s figures change only when you open and save a newer link.</p>
                <div className="study-feedback"><strong>Try this together · {focus}</strong><p>{challenges[focus]}</p></div>
                <button onClick={() => persist(partners.filter(p => p.id !== partner.id))}>Remove {partner.name || 'partner'} from this device</button>
            </section>;
        })}
        <p role="status">{notice}</p>
    </details>;
}
