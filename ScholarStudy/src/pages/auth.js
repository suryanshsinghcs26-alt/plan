import { navigate } from '../lib/router.js';
import {
  loginDemoUser,
  loginLocalUser,
  registerLocalUser,
  setAuthSession,
  store,
} from '../lib/storage.js';
import { isSupabaseConfigured, supabaseSignIn, supabaseSignUp } from '../lib/supabase.js';
import { esc, showToast } from '../lib/utils.js';
import { openSettingsModal } from '../components/shell.js';

let authMode = 'signin';

export function renderAuthPage() {
  const sbReady = isSupabaseConfigured();
  return `
    <div class="auth-screen">
      <div class="auth-card animate-in">
        <div class="row" style="margin-bottom:18px">
          <div class="brand-mark">S</div>
          <div>
            <h1 class="serif" style="margin:0;font-size:24px;line-height:1.1">ScholarStudy</h1>
            <div style="font-size:13px;color:var(--ink-muted)">Your personal study, attendance & coding desk</div>
          </div>
        </div>

        <div class="pill-group" style="margin-bottom:18px;width:100%">
          <button class="pill-btn ${authMode === 'signin' ? 'active' : ''}" data-auth-tab="signin" style="flex:1">Sign In</button>
          <button class="pill-btn ${authMode === 'signup' ? 'active' : ''}" data-auth-tab="signup" style="flex:1">Create Account</button>
        </div>

        <form id="auth-form" class="stack" style="gap:13px">
          ${
            authMode === 'signup'
              ? `<div>
                  <label class="label">Your Name</label>
                  <input class="input" id="auth-name" type="text" placeholder="e.g. Suryansh" required />
                </div>`
              : ''
          }
          <div>
            <label class="label">Email</label>
            <input class="input" id="auth-email" type="email" placeholder="you@university.edu" required />
          </div>
          <div>
            <label class="label">Password</label>
            <input class="input" id="auth-password" type="password" minlength="6" placeholder="At least 6 characters" required />
          </div>
          <div id="auth-error" style="color:var(--coral);font-size:13px;display:none"></div>
          <button class="btn btn-primary" type="submit" style="width:100%;padding:11px">
            ${authMode === 'signin' ? 'Sign In' : 'Create Private Workspace'}
          </button>
        </form>

        <div style="margin:16px 0;text-align:center;font-size:12px;color:var(--ink-faint)">— or explore immediately —</div>

        <button class="btn" id="btn-demo-login" style="width:100%;padding:10px">
          🎓 Open Preloaded Demo Workspace
        </button>

        <div class="row" style="justify-content:space-between;margin-top:16px;font-size:12px;color:var(--ink-muted)">
          <span>${sbReady ? '☁️ Cloud sync enabled' : '💾 Local-first workspace'}</span>
          <button type="button" class="btn btn-ghost btn-sm" id="auth-open-settings">Configure Cloud / AI</button>
        </div>
      </div>
    </div>
  `;
}

export function bindAuthEvents(root) {
  root.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      authMode = btn.dataset.authTab;
      store.notify();
    });
  });

  root.querySelector('#auth-open-settings')?.addEventListener('click', openSettingsModal);

  root.querySelector('#btn-demo-login')?.addEventListener('click', () => {
    loginDemoUser();
    store.refreshSession();
    showToast('Welcome to the Demo Workspace!', '🎓');
    navigate('/');
  });

  root.querySelector('#auth-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = root.querySelector('#auth-error');
    errEl.style.display = 'none';
    const email = root.querySelector('#auth-email').value;
    const password = root.querySelector('#auth-password').value;
    const name = root.querySelector('#auth-name')?.value || '';

    try {
      if (isSupabaseConfigured()) {
        if (authMode === 'signup') {
          const data = await supabaseSignUp(email, password);
          const userId = data.user?.id || email;
          setAuthSession({
            userId,
            email,
            name: name || email.split('@')[0],
            mode: 'supabase',
            accessToken: data.access_token || null,
          });
        } else {
          const data = await supabaseSignIn(email, password);
          setAuthSession({
            userId: data.user?.id || email,
            email,
            name: email.split('@')[0],
            mode: 'supabase',
            accessToken: data.access_token || null,
          });
        }
      } else {
        if (authMode === 'signup') registerLocalUser({ email, password, name });
        else loginLocalUser({ email, password });
      }
      store.refreshSession();
      showToast(authMode === 'signup' ? 'Workspace created!' : 'Welcome back!', '✨');
      navigate('/');
    } catch (err) {
      errEl.textContent = err.message;
      errEl.style.display = 'block';
    }
  });
}
