import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

// Records a job the user clicked "Apply" on. Called right before opening the link.
export async function POST(request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

  const body = await request.json();

  const { data, error } = await supabase
    .from('applied_jobs')
    .insert({
      user_id: user.id,
      title: body.title,
      company: body.company,
      location: body.location,
      apply_url: body.apply_url,
      linkedin_url: body.linkedin_url,
      source: body.source,
      match_score: body.match_score ?? null,
      reasoning: body.reasoning ?? null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ job: data });
}
