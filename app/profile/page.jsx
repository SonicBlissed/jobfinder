import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import SignOutButton from '@/components/SignOutButton';
import ProfileForm from './ProfileForm';

export default async function ProfilePage() {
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

  return (
    <div className="shell">
      <header className="topbar">
        <Link href="/dashboard" className="brand">
          Job<b>Finder</b>
        </Link>
        <nav className="navlinks">
          <Link href="/dashboard">Dashboard</Link>
          <SignOutButton />
        </nav>
      </header>

      <h1 style={{ marginBottom: '0.4rem' }}>Your profile</h1>
      <p className="muted" style={{ marginTop: 0, maxWidth: 560 }}>
        Everything here feeds the job search. The more honest the &ldquo;jobs you&rsquo;re comfortable
        with&rdquo; field is, the better Claude can reason about fit.
      </p>

      <div style={{ marginTop: '2rem' }}>
        <ProfileForm initial={profile ?? { id: user.id }} email={user.email} />
      </div>
    </div>
  );
}
