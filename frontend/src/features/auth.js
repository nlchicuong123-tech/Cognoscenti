import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { loadAppState, syncCloudLearnerData } from '../lib/store.js';

const workerUrl = (import.meta.env.VITE_AI_WORKER_URL || 'http://localhost:3001').replace(/\/$/, '');

export function startGuestDemo(name = 'Alex Student') {
  localStorage.setItem('cognoscenti-local-profile', name);
  return { user: { displayName: name }, guest: true };
}

export function initAuth() {
  const form = document.getElementById('login-form');
  const status = document.getElementById('auth-status');
  if (!form) return () => {};
  let unsubscribe = () => {};

  document.querySelectorAll('[data-auth-target]').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.authTarget;
      const accessPanel = document.getElementById('access-code-form');
      const emailPanel = document.getElementById('email-auth-panel');
      const accessActive = target === 'code';
      if (accessPanel) accessPanel.hidden = !accessActive;
      if (emailPanel) emailPanel.hidden = accessActive;
      document.querySelectorAll('[data-auth-target]').forEach((item) => {
        const active = item === tab;
        item.classList.toggle('active', active);
        item.setAttribute('aria-selected', String(active));
      });
      document.getElementById('login-heading').innerHTML = accessActive
        ? 'Vào học cùng <span>Cognoscenti</span>'
        : 'Welcome to <span>Cognoscenti</span>';
      document.getElementById('login-subtitle').textContent = accessActive
        ? 'Nhập mã lớp được cấp để mở khóa khóa học của bạn.'
        : 'Sign in or create an account to sync your learning progress.';
    });
  });

  const codeForm = document.getElementById('access-code-form');
  const codeStatus = document.getElementById('code-auth-status');
  const codeInput = document.getElementById('access-code');
  codeInput?.addEventListener('input', () => { codeInput.value = codeInput.value.toUpperCase(); });
  codeForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (codeStatus) codeStatus.textContent = '';
    const submit = document.getElementById('redeem-code-submit');
    const code = codeInput?.value.trim().toUpperCase() || '';
    const displayName = document.getElementById('access-display-name')?.value.trim() || '';
    if (!isSupabaseConfigured) {
      if (codeStatus) codeStatus.textContent = 'Supabase login is not configured. Use Guest Demo or ask your administrator.';
      return;
    }
    submit.disabled = true;
    if (codeStatus) codeStatus.textContent = 'Checking access code…';
    try {
      const response = await fetch(`${workerUrl}/api/auth/redeem-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, displayName })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Could not redeem this code.');
      const { data, error } = await supabase.auth.setSession(payload.session);
      if (error) throw error;
      loadAppState();
      if (codeStatus) codeStatus.textContent = `Welcome${displayName ? `, ${displayName}` : ''}. Opening your course…`;
      if (data.user?.id) {
        void syncCloudLearnerData(data.user)
          .then((snapshot) => window.dispatchEvent(new CustomEvent('cognoscenti:cloud-data', { detail: snapshot })))
          .catch((error) => console.warn('Could not restore cloud learning data:', error.message));
      }
      window.switchView?.('subjects');
    } catch (error) {
      if (codeStatus) codeStatus.textContent = error.message || 'Access-code sign-in failed. Try again.';
    } finally {
      submit.disabled = false;
    }
  });

  if (isSupabaseConfigured) {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      document.body.classList.toggle('is-authenticated', Boolean(session));
      if (!session) return;
      localStorage.removeItem('cognoscenti-local-profile');
      const name = session.user.user_metadata?.display_name || session.user.user_metadata?.name || session.user.email?.split('@')[0] || 'Learner';
      const label = document.getElementById('logged-user-name');
      if (label) label.textContent = name;
      window.dispatchEvent(new CustomEvent('cognoscenti:auth', { detail: session }));
      window.switchView?.('subjects');
      void syncCloudLearnerData(session.user)
        .then((snapshot) => window.dispatchEvent(new CustomEvent('cognoscenti:cloud-data', { detail: snapshot })))
        .catch((error) => console.warn('Could not restore cloud learning data:', error.message));
    });
    unsubscribe = () => data.subscription.unsubscribe();

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (status) status.textContent = '';
      const email = document.getElementById('login-email').value.trim();
      const password = document.getElementById('login-password').value;
      const registering = document.querySelector('[data-login-mode].active')?.dataset.loginMode === 'register';
      try {
        const result = registering
          ? await supabase.auth.signUp({ email, password, options: { data: { name: document.getElementById('login-name').value.trim() } } })
          : await supabase.auth.signInWithPassword({ email, password });
        if (result.error) throw result.error;
        if (registering && !result.data.session && status) status.textContent = 'Check your email to confirm your account.';
      } catch (error) {
        if (status) status.textContent = error.message || 'Sign-in failed. Please try again.';
      }
    }, { capture: true });

    document.getElementById('forgot-password')?.addEventListener('click', async () => {
      const email = document.getElementById('login-email').value.trim();
      if (!email) {
        if (status) status.textContent = 'Enter your account email first, then request a password reset.';
        document.getElementById('login-email')?.focus();
        return;
      }
      if (status) status.textContent = 'Sending password reset email…';
      try {
        const redirectTo = `${window.location.origin}${window.location.pathname}`;
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        if (error) throw error;
        if (status) status.textContent = 'If an account exists for this email, a password reset link is on its way.';
      } catch (error) {
        if (status) status.textContent = error.message || 'Could not send the reset email. Please try again.';
      }
    });

    const legacySignOut = window.signOut;
    window.signOut = async () => {
      const { error } = await supabase.auth.signOut();
      if (error) console.warn('Sign-out failed:', error.message);
      localStorage.removeItem('cognoscenti-local-profile');
      legacySignOut?.();
    };
  } else {
    if (status) status.textContent = 'Supabase keys absent. Use Continue as Guest (Local Demo).';
    if (codeStatus) codeStatus.textContent = 'Access-code sign-in requires Supabase configuration.';
    document.querySelectorAll('#use-demo,#demo-login-top').forEach((button) => button.setAttribute('aria-label', 'Continue as Guest (Local Demo)'));
  }
  return unsubscribe;
}
