'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

const BLANK = {
  first_name: '', last_name: '', email: '', phone: '',
  linkedin_url: '', github_url: '',
  jobs_comfortable_with: '',
  remote_ok: false, willing_to_relocate: false, local_only: false, local_radius_miles: 30,
  address: '', city: '', state: '', zip: '', country: 'us',
  salary_expectation: '', resume_path: '',
  gender: '', race: '', us_citizen: false,
};

export default function ProfileForm({ initial, email }) {
  const router = useRouter();
  const supabase = createClient();

  const clean = Object.fromEntries(Object.entries(initial).filter(([, v]) => v !== null));
  const [form, setForm] = useState({ ...BLANK, ...clean, email: clean.email || email || '' });
  const [resumeFile, setResumeFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [saved, setSaved] = useState(false);

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
    setSaved(false);
  }

  function normalizeUrl(key) {
    setForm((f) => {
      const v = f[key].trim();
      if (v && !/^https?:\/\//i.test(v)) return { ...f, [key]: 'https://' + v };
      return f;
    });
  }

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setSaved(false);

    try {
      let resume_path = form.resume_path;

      if (resumeFile) {
        const ext = resumeFile.name.split('.').pop();
        const path = `${form.id}/resume.${ext}`;
        const { error: upErr } = await supabase.storage
          .from('resumes')
          .upload(path, resumeFile, { upsert: true });
        if (upErr) throw upErr;
        resume_path = path;
      }

      const payload = {
        ...form,
        resume_path,
        local_radius_miles: Number(form.local_radius_miles) || 30,
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase.from('profiles').upsert(payload);
      if (error) throw error;

      setForm((f) => ({ ...f, resume_path }));
      setSaved(true);
      router.refresh();
    } catch (e2) {
      setErr(e2.message || 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card card-pad-lg" onSubmit={save}>
      {err && <div className="error-box">{err}</div>}

      <div className="section-label">Job preferences</div>
      <div className="field">
        <label htmlFor="jobs">What kind of jobs are you comfortable with?</label>
        <textarea
          id="jobs"
          value={form.jobs_comfortable_with}
          onChange={(e) => set('jobs_comfortable_with', e.target.value)}
          placeholder="I am comfortable with software engineering jobs, software automation, full stack developer jobs and front end work."
        />
      </div>

      <div className="checks">
        <label className="check">
          <input type="checkbox" checked={form.remote_ok} onChange={(e) => set('remote_ok', e.target.checked)} />
          <span>Open to remote jobs</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={form.willing_to_relocate} onChange={(e) => set('willing_to_relocate', e.target.checked)} />
          <span>Willing to relocate</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={form.local_only} onChange={(e) => set('local_only', e.target.checked)} />
          <span>
            Local jobs within&nbsp;
            <input
              type="number" min="1" max="500"
              value={form.local_radius_miles}
              onChange={(e) => set('local_radius_miles', e.target.value)}
              style={{ width: 64, display: 'inline-block', padding: '0.2rem 0.4rem' }}
              onClick={(e) => e.preventDefault()}
            />
            &nbsp;miles of my address
          </span>
        </label>
      </div>

      <div className="field">
        <label htmlFor="address">Address (used for local radius search)</label>
        <input id="address" type="text" value={form.address} onChange={(e) => set('address', e.target.value)} placeholder="123 Main St" />
      </div>

      <div className="grid-3">
        <div className="field">
          <label htmlFor="city">City</label>
          <input id="city" type="text" value={form.city} onChange={(e) => set('city', e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="state">State</label>
          <input id="state" type="text" value={form.state} onChange={(e) => set('state', e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="zip">ZIP code</label>
          <input id="zip" type="text" value={form.zip} onChange={(e) => set('zip', e.target.value)} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="country">Country</label>
        <select id="country" value={form.country} onChange={(e) => set('country', e.target.value)}>
          <option value="us">United States</option>
          <option value="gb">United Kingdom</option>
          <option value="ca">Canada</option>
          <option value="au">Australia</option>
          <option value="de">Germany</option>
          <option value="in">India</option>
        </select>
      </div>

      <div className="section-label">Contact</div>
      <div className="grid-2">
        <div className="field">
          <label htmlFor="first">First name</label>
          <input id="first" type="text" value={form.first_name} onChange={(e) => set('first_name', e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="last">Last name</label>
          <input id="last" type="text" value={form.last_name} onChange={(e) => set('last_name', e.target.value)} />
        </div>
      </div>
      <div className="grid-2">
        <div className="field">
          <label htmlFor="emailf">Email</label>
          <input id="emailf" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="phone">Phone</label>
          <input id="phone" type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} />
        </div>
      </div>
      <div className="grid-2">
        <div className="field">
          <label htmlFor="li">LinkedIn URL</label>
          <input id="li" type="url" value={form.linkedin_url} onChange={(e) => set('linkedin_url', e.target.value)} onBlur={() => normalizeUrl('linkedin_url')} placeholder="https://linkedin.com/in/you" />
        </div>
        <div className="field">
          <label htmlFor="gh">GitHub URL</label>
          <input id="gh" type="url" value={form.github_url} onChange={(e) => set('github_url', e.target.value)} onBlur={() => normalizeUrl('github_url')} placeholder="https://github.com/you" />
        </div>
      </div>

      <div className="section-label">Compensation &amp; resume</div>
      <div className="field">
        <label htmlFor="salary">Salary expectation</label>
        <input id="salary" type="text" value={form.salary_expectation} onChange={(e) => set('salary_expectation', e.target.value)} placeholder="$120,000 / year" />
      </div>
      <div className="field">
        <label htmlFor="resume">Resume (PDF / DOCX)</label>
        <input id="resume" type="file" accept=".pdf,.doc,.docx" onChange={(e) => setResumeFile(e.target.files?.[0] ?? null)} />
        {form.resume_path && !resumeFile && (
          <span className="faint" style={{ fontSize: '0.8rem', marginTop: '0.3rem' }}>
            On file: {form.resume_path.split('/').pop()}
          </span>
        )}
      </div>

      <div className="section-label">EEO (optional)</div>
      <div className="grid-2">
        <div className="field">
          <label htmlFor="gender">Gender</label>
          <select id="gender" value={form.gender} onChange={(e) => set('gender', e.target.value)}>
            <option value="">Prefer not to say</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
            <option value="nonbinary">Non-binary</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="race">Race / ethnicity</label>
          <input id="race" type="text" value={form.race} onChange={(e) => set('race', e.target.value)} placeholder="Prefer not to say" />
        </div>
      </div>
      <label className="check" style={{ marginTop: '0.3rem', marginBottom: '1.5rem' }}>
        <input type="checkbox" checked={form.us_citizen} onChange={(e) => set('us_citizen', e.target.checked)} />
        <span>I am a U.S. citizen</span>
      </label>

      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
        <button className="btn btn-primary" disabled={busy}>
          {busy ? <span className="spin" /> : null}
          Save profile
        </button>
        {saved && <span style={{ color: 'var(--ok)', fontSize: '0.9rem' }}>Saved ✓</span>}
      </div>
    </form>
  );
}
