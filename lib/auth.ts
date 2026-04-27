// Auth with Supabase (Google OAuth) + localStorage guest fallback.
// Fires: CustomEvent('userSignedIn', { detail: user })

const GUEST_KEY = 'quoridor_guest';

export interface AppUser {
  uid: string;
  displayName: string;
  photoURL: string;
  isAnonymous: boolean;
  elo: number;
  wins: number;
  losses: number;
  streak: number;
}

function _guestLoad(): AppUser | null {
  try { return JSON.parse(localStorage.getItem(GUEST_KEY) || 'null'); } catch { return null; }
}
function _guestSave(u: AppUser) { localStorage.setItem(GUEST_KEY, JSON.stringify(u)); }

function _fire(user: AppUser) {
  window._currentUser = user;
  window.dispatchEvent(new CustomEvent('userSignedIn', { detail: user }));
}

export function getCurrentUser(): AppUser | null {
  return (window as any)._currentUser || null;
}

async function _getClient() {
  const { createClient } = await import('./supabase');
  return createClient();
}

async function _fetchOrCreateProfile(sbUser: any): Promise<any> {
  const sb = await _getClient();
  const { data } = await sb.from('profiles').select('*').eq('id', sbUser.id).single();
  if (data) return data;
  const meta = sbUser.user_metadata || {};
  const fresh = {
    id: sbUser.id,
    display_name: meta.full_name || meta.name || sbUser.email?.split('@')[0] || 'Player',
    elo: 1200, wins: 0, losses: 0, streak: 0,
  };
  await sb.from('profiles').insert(fresh);
  return fresh;
}

function _toUser(sbUser: any, profile: any): AppUser {
  const meta = sbUser.user_metadata || {};
  return {
    uid:         sbUser.id,
    displayName: profile.display_name || meta.full_name || 'Player',
    photoURL:    meta.avatar_url || meta.picture || '',
    isAnonymous: false,
    elo:         profile.elo    || 1200,
    wins:        profile.wins   || 0,
    losses:      profile.losses || 0,
    streak:      profile.streak || 0,
  };
}

export async function signInWithGoogle() {
  const sb = await _getClient();
  await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin + window.location.pathname },
  });
}

export async function signOut() {
  const sb = await _getClient();
  await sb.auth.signOut();
  localStorage.removeItem(GUEST_KEY);
  (window as any)._currentUser = null;
  location.reload();
}

export async function recordGameResult(won: boolean) {
  const user = (window as any)._currentUser as AppUser | null;
  if (!user || user.isAnonymous) return;

  const delta = won ? 20 : -15;
  user.wins   = (user.wins   || 0) + (won ? 1 : 0);
  user.losses = (user.losses || 0) + (won ? 0 : 1);
  user.elo    = Math.max(800, (user.elo || 1200) + delta);
  user.streak = won
    ? (user.streak > 0 ? user.streak + 1 : 1)
    : (user.streak < 0 ? user.streak - 1 : -1);
  (window as any)._currentUser = { ...user };

  if (user.uid !== 'guest' && !user.uid.startsWith('local_')) {
    const sb = await _getClient();
    await sb.from('profiles').upsert({
      id: user.uid, display_name: user.displayName,
      elo: user.elo, wins: user.wins, losses: user.losses,
      streak: user.streak, updated_at: new Date().toISOString(),
    });
  } else {
    const g = _guestLoad();
    if (g) _guestSave({ ...g, ...user });
  }
}

export async function initAuthUI() {
  const sb = await _getClient();

  const { data: { session } } = await sb.auth.getSession();
  if (session?.user) {
    const profile = await _fetchOrCreateProfile(session.user);
    _fire(_toUser(session.user, profile));
    return;
  }

  sb.auth.onAuthStateChange(async (event: string, session: any) => {
    if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session?.user) {
      const profile = await _fetchOrCreateProfile(session.user);
      const user = _toUser(session.user, profile);
      (window as any)._currentUser = user;
      if ((window as any).renderMenuProfile) (window as any).renderMenuProfile(user);
      const ov = document.getElementById('auth-overlay');
      if (ov) { ov.remove(); _fire(user); }
    }
  });

  const stored = _guestLoad();
  if (stored?.uid) { _fire(stored); return; }
  _showAuthModal();
}

function _showAuthModal() {
  const overlay = document.createElement('div');
  overlay.id = 'auth-overlay';
  overlay.innerHTML = `
    <div class="auth-card">
      <div class="auth-title">QUORIDOR</div>
      <div class="auth-sub">Sign in to track your ELO across devices</div>
      <button class="auth-google-btn" id="auth-google-btn">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
        </svg>
        Continue with Google
      </button>
      <div class="auth-divider"><span>or</span></div>
      <input class="auth-input" id="auth-name-input" type="text" placeholder="Play with a name" maxlength="20" autocomplete="off" />
      <button class="auth-btn" id="auth-submit-btn">START PLAYING</button>
      <button class="auth-guest-btn" id="auth-guest-btn">Continue as Guest</button>
    </div>
  `;
  document.body.appendChild(overlay);

  document.getElementById('auth-google-btn')!.addEventListener('click', signInWithGoogle);

  const input = document.getElementById('auth-name-input') as HTMLInputElement;
  input.focus();

  function submitName() {
    const name = input.value.trim();
    if (!name) { input.classList.add('shake'); setTimeout(() => input.classList.remove('shake'), 400); return; }
    const user: AppUser = { uid: 'local_' + Math.random().toString(36).slice(2, 10), displayName: name, photoURL: '', isAnonymous: false, elo: 1200, wins: 0, losses: 0, streak: 0 };
    _guestSave(user);
    overlay.remove();
    _fire(user);
  }

  document.getElementById('auth-submit-btn')!.addEventListener('click', submitName);
  input.addEventListener('keydown', (e: KeyboardEvent) => { if (e.key === 'Enter') submitName(); });
  document.getElementById('auth-guest-btn')!.addEventListener('click', () => {
    overlay.remove();
    _fire({ uid: 'guest', displayName: 'Guest', photoURL: '', isAnonymous: true, elo: 1200, wins: 0, losses: 0, streak: 0 });
  });
}
