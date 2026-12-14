import { useState } from 'react';
import type { StudyState } from '../lib/study';
import { levelLabel, parseStudyBackup } from '../lib/study';
export function StudyBackup({ knownIds, onImport }: { knownIds: Set<string>; onImport: (backup: StudyState, usePlan: boolean) => void }) {
    const [pending, setPending] = useState<StudyState | null>(null);
    const [usePlan, setUsePlan] = useState(false);
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    return <details className="study-backup"><summary>Restore or merge a study backup</summary>
        <p>Import a JSON export from another device or an earlier session. Newer reviews win; practice logs are combined. Your current goal stays in place unless you choose to restore it too.</p>
        <label>Study backup file<input type="file" accept=".json,application/json" disabled={busy} onChange={async e => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            setBusy(true); setPending(null); setMessage(''); setUsePlan(false);
            try {
                if (file.size > 10 * 1024 * 1024) throw new Error('Choose a backup smaller than 10 MB.');
                const backup = parseStudyBackup(await file.text());
                if (Object.keys(backup.reviews).some(id => !knownIds.has(id))) throw new Error('This backup refers to a different syllabus. Your progress has not changed.');
                setPending(backup);
            } catch (error) { setMessage(error instanceof Error ? error.message : 'The file could not be read.'); }
            finally { setBusy(false); }
        }} /></label>
        {pending && <div className="study-feedback"><strong>Ready to merge {Object.keys(pending.reviews).length.toLocaleString()} reviewed items and {Object.keys(pending.activities).length} practice days</strong><p>Backup goal: {levelLabel(pending.plan.level)} · {pending.plan.exam}</p>
            <label className="study-check"><input type="checkbox" checked={usePlan} onChange={e => setUsePlan(e.target.checked)} /> Also restore the exam date and study settings</label>
            <div className="study-actions"><button onClick={() => { onImport(pending, usePlan); setPending(null); setMessage('Backup merged. Your study progress is ready.'); }}>Merge progress</button><button onClick={() => setPending(null)}>Cancel import</button></div>
        </div>}
        <p role="status">{busy ? 'Reading backup…' : message}</p>
    </details>;
}
