import { NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@/lib/supabase/server';

const MODEL = 'claude-sonnet-4-6'; // balanced reasoning/cost. Use 'claude-opus-4-8' for deeper reasoning.

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export async function POST() {
  // ---- 1. Auth + profile ----
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (!profile || !profile.jobs_comfortable_with) {
    return NextResponse.json(
      { error: 'Fill out your profile (at least the "jobs comfortable with" field) first.' },
      { status: 400 },
    );
  }

  try {
    // ---- 2. Claude pass A: turn the profile into a search plan ----
    const plan = await buildSearchPlan(profile);

    // ---- 3. Pull candidate listings from the licensed source (Adzuna) ----
    const candidates = await fetchListings(profile, plan);
    if (candidates.length === 0) {
      return NextResponse.json({
        jobs: [],
        note: 'No listings came back for these searches. Try broadening your profile.',
        debug: { queries: plan.queries, location: plan.location, remote: plan.remote },
      });
    }

    // ---- 4. Claude pass B: rank + reason about fit using the full profile ----
    const ranked = await rankListings(profile, candidates);

    // ---- 5. Attach a compliant LinkedIn deep-link to each ----
    const jobs = ranked.map((j) => ({
      ...j,
      linkedin_url: linkedinSearchUrl(j.title, j.location, profile),
    }));

    return NextResponse.json({ jobs });
  } catch (e) {
    console.error('aggregate-jobs error:', e);
    return NextResponse.json({ error: e.message || 'Aggregation failed.' }, { status: 500 });
  }
}

// ---------------------------------------------------------------------------

async function buildSearchPlan(profile) {
  const msg = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 600,
    system:
      'You convert a job-seeker profile into a concrete job-search plan. ' +
      'Respond with ONLY a JSON object, no prose, no markdown fences.',
    messages: [
      {
        role: 'user',
        content:
          `Profile:\n${JSON.stringify(profileForLLM(profile), null, 2)}\n\n` +
          `Return JSON of this exact shape:\n` +
          `{"queries": ["short job-title or keyword string", ...up to 4],` +
          ` "location": "city, state or empty if remote-only",` +
          ` "remote": true|false}`,
      },
    ],
  });
  const plan = safeJson(textOf(msg), { queries: [], location: '', remote: false });
  if (!Array.isArray(plan.queries) || plan.queries.length === 0) {
    plan.queries = [profile.jobs_comfortable_with.slice(0, 60)];
  }
  return plan;
}

async function fetchListings(profile, plan) {
  const appId = process.env.ADZUNA_APP_ID;
  const appKey = process.env.ADZUNA_APP_KEY;
  if (!appId || !appKey) {
    throw new Error('ADZUNA_APP_ID / ADZUNA_APP_KEY are not set. Add them to .env.local.');
  }

  const country = (profile.country || 'us').toLowerCase();
  const where =
    plan.remote && !profile.local_only
      ? ''
      : plan.location || [profile.city, profile.state].filter(Boolean).join(', ');

  const seen = new Set();
  const all = [];

  for (const what of plan.queries.slice(0, 4)) {
    const params = new URLSearchParams({
      app_id: appId,
      app_key: appKey,
      results_per_page: '10',
      what,
      max_days_old: '14',
    });
    if (where) params.set('where', where);
    if (profile.local_only) params.set('distance', String(profile.local_radius_miles || 30));

    const url = `https://api.adzuna.com/v1/api/jobs/${country}/search/1?${params}`;
    const res = await fetch(url);
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      console.error(`Adzuna ${res.status} for query "${what}":`, body);
      continue;
    }
    const data = await res.json();

    for (const r of data.results || []) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      all.push({
        id: String(r.id),
        title: r.title,
        company: r.company?.display_name || 'Unknown',
        location: r.location?.display_name || '',
        apply_url: r.redirect_url,
        source: 'Adzuna',
        salary_min: r.salary_min || null,
        salary_max: r.salary_max || null,
        created: r.created || null,
        description: (r.description || '').slice(0, 600),
      });
    }
  }
  return all.slice(0, 30);
}

async function rankListings(profile, candidates) {
  const slim = candidates.map((c) => ({
    id: c.id,
    title: c.title,
    company: c.company,
    location: c.location,
    salary_min: c.salary_min,
    salary_max: c.salary_max,
    created: c.created,
    description: c.description,
  }));

  const msg = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 1800,
    system:
      'You are a career-matching assistant. Given a profile and candidate job listings, ' +
      'score each listing 0-100 for fit, considering the role description vs the candidate ' +
      'preferences, location/remote/relocation constraints, salary expectation, and recency. ' +
      'Drop listings that are clearly irrelevant. Return ONLY a JSON array, no prose.',
    messages: [
      {
        role: 'user',
        content:
          `Profile:\n${JSON.stringify(profileForLLM(profile), null, 2)}\n\n` +
          `Candidate listings:\n${JSON.stringify(slim)}\n\n` +
          `Return JSON array, best first, of shape:\n` +
          `[{"id":"<id>","match_score":0-100,"reasoning":"one sentence on why it fits"}]\n` +
          `Include only listings scoring 45 or above. Max 12 items.`,
      },
    ],
  });

  const scores = safeJson(textOf(msg), []);
  const byId = new Map(candidates.map((c) => [c.id, c]));

  return scores
    .filter((s) => byId.has(String(s.id)))
    .map((s) => {
      const base = byId.get(String(s.id));
      return {
        title: base.title,
        company: base.company,
        location: base.location,
        apply_url: base.apply_url,
        source: base.source,
        match_score: clampScore(s.match_score),
        reasoning: s.reasoning || '',
      };
    });
}

// ---------------------------------------------------------------------------
// LinkedIn deep-link: a normal hyperlink the USER clicks and opens in their own
// logged-in browser. No automated request is ever made to LinkedIn from here,
// which keeps the app within LinkedIn's User Agreement.
function linkedinSearchUrl(title, location, profile) {
  const params = new URLSearchParams();
  params.set('keywords', title || profile.jobs_comfortable_with?.slice(0, 50) || '');
  if (location) params.set('location', location);
  params.set('f_TPR', 'r1209600'); // posted in the last ~14 days
  return `https://www.linkedin.com/jobs/search/?${params.toString()}`;
}

function profileForLLM(p) {
  return {
    jobs_comfortable_with: p.jobs_comfortable_with,
    remote_ok: p.remote_ok,
    willing_to_relocate: p.willing_to_relocate,
    local_only: p.local_only,
    local_radius_miles: p.local_radius_miles,
    city: p.city,
    state: p.state,
    country: p.country,
    salary_expectation: p.salary_expectation,
  };
}

function textOf(msg) {
  return (msg.content || [])
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('\n');
}

function safeJson(raw, fallback) {
  try {
    const cleaned = raw.replace(/```json/gi, '').replace(/```/g, '').trim();
    return JSON.parse(cleaned);
  } catch {
    return fallback;
  }
}

function clampScore(n) {
  const x = Number(n);
  if (Number.isNaN(x)) return 50;
  return Math.max(0, Math.min(100, Math.round(x)));
}
