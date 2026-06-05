import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import SignOutButton from '@/components/SignOutButton';
import Dashboard from './Dashboard';

function isComplete(p) {
  return Boolean(p && p.jobs_comfortable_with && (p.city || p.remote_ok));
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  const { data: applied } = await supabase
    .from('applied_jobs')
    .select('*')
    .eq('user_id', user.id)
    .order('applied_at', { ascending: false });

  return (
    <div className="shell">
      <header className="topbar">
        <Link href="/dashboard" className="brand">
          Job<b>Finder</b>
        </Link>
        <nav className="navlinks">
          <Link href="/profile">Profile</Link>
          <SignOutButton />
        </nav>
      </header>

      <h1 style={{ marginBottom: '0.3rem' }}>
        {profile?.first_name ? `Hi, ${profile.first_name}.` : 'Your dashboard'}
      </h1>
      <p className="muted" style={{ marginTop: 0 }}>
        Aggregate fresh listings matched to your profile, then track what you&rsquo;ve applied to.
      </p>

      <div style={{ marginTop: '2rem' }}>
        <Dashboard profileComplete={isComplete(profile)} initialApplied={applied ?? []} />
      </div>
    </div>
  );
}
