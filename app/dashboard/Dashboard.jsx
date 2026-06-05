'use client';

import { useState } from 'react';
import Link from 'next/link';

function fmtWhen(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) +
    ' · ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export default function Dashboard({ profileComplete, initialApplied }) {
  const [jobs, setJobs] = useState([]);
  const [applied, setApplied] = useState(initialApplied);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [note, setNote] = useState(null);
  const [ran, setRan] = useState(false);

  const appliedUrls = new Set(applied.map((a) => a.apply_url));

  async function aggregate() {
    setBusy(true);
    setErr(null);
    setNote(null);
    try {
      const res = await fetch('/api/aggregate-jobs', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to aggregate.');
      setJobs(data.jobs || []);
      setNote(data.note || null);
      setRan(true);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function recordAndOpen(job, url) {
    // open immediately so the click isn't blocked by the browser popup blocker
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
    try {
      const res = await fetch('/api/applied-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(job),
      });
      const data = await res.json();
      if (res.ok && data.job) {
        setApplied((prev) => [data.job, ...prev]);
      }
    } catch {
      // non-fatal: the link already opened
    }
  }

  if (!profileComplete) {
    return (
      <div className="card card-pad-lg">
        <h2 style={{ marginBottom: '0.5rem' }}>Finish your profile first</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          The search needs at least your &ldquo;jobs comfortable with&rdquo; field and a location
          (or the remote toggle).
        </p>
        <Link href="/profile" className="btn btn-primary" style={{ marginTop: '0.5rem' }}>
          Go to profile
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="card card-pad-lg" style={{ marginBottom: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ marginBottom: '0.3rem' }}>Find jobs</h2>
            <p className="muted" style={{ margin: 0, fontSize: '0.92rem' }}>
              Claude reads your profile, searches recent listings, and ranks them by fit.
            </p>
          </div>
          <button className="btn btn-primary" onClick={aggregate} disabled={busy}>
            {busy ? <span className="spin" /> : null}
            {busy ? 'Searching…' : 'Aggregate listings'}
          </button>
        </div>

        {err && <div className="error-box" style={{ marginTop: '1.25rem' }}>{err}</div>}
        {note && <p className="note" style={{ marginTop: '1.25rem' }}>{note}</p>}

        {jobs.length > 0 && (
          <div style={{ marginTop: '1.5rem' }}>
            {jobs.map((job, i) => {
              const already = appliedUrls.has(job.apply_url);
              return (
                <div className="job" key={i}>
                  <div style={{ flex: 1 }}>
                    {typeof job.match_score === 'number' && (
                      <span className="score">{job.match_score}% match</span>
                    )}
                    <div className="job-title">{job.title}</div>
                    <div className="job-meta">
                      {job.company}{job.location ? ` · ${job.location}` : ''}{job.source ? ` · ${job.source}` : ''}
                    </div>
                    {job.reasoning && <div className="job-why">{job.reasoning}</div>}
                  </div>
                  <div className="job-actions">
                    {job.linkedin_url && (
                      <button
                        className="btn btn-ghost"
                        onClick={() => recordAndOpen(job, job.linkedin_url)}
                      >
                        View on LinkedIn
                      </button>
                    )}
                    {job.apply_url && (
                      <button
                        className="btn btn-primary"
                        onClick={() => recordAndOpen(job, job.apply_url)}
                      >
                        {already ? 'Apply again' : 'Apply'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {ran && jobs.length === 0 && !note && !err && (
          <div className="empty">No strong matches this run. Try widening your profile preferences.</div>
        )}
      </div>

      <div className="card card-pad-lg">
        <h2 style={{ marginBottom: '0.3rem' }}>Jobs applied to</h2>
        <p className="muted" style={{ marginTop: 0, fontSize: '0.92rem' }}>Most recent first.</p>

        {applied.length === 0 ? (
          <div className="empty">Nothing yet. Clicking Apply or View on LinkedIn adds it here.</div>
        ) : (
          <div style={{ marginTop: '0.5rem' }}>
            {applied.map((a) => (
              <div className="applied-row" key={a.id}>
                <div>
                  <a
                    href={a.apply_url || a.linkedin_url || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: 'var(--ink)' }}
                  >
                    {a.title || 'Untitled role'}
                  </a>
                  <span className="faint">{a.company ? ` — ${a.company}` : ''}</span>
                </div>
                <span className="applied-when">{fmtWhen(a.applied_at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
