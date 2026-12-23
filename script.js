const card = document.getElementById('authCard');
const loginBox = card.querySelector('.form-box.login');
const registerBox = card.querySelector('.form-box.register');
const loginInfo = card.querySelector('.info-content.login');
const registerInfo = card.querySelector('.info-content.register');
const toast = document.getElementById('toast');
const toastText = document.getElementById('toastText');
let toastTimer;

const EYE_OPEN_ICON = `
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>`;

const EYE_OFF_ICON = `
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
    <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
    <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
    <line x1="2" x2="22" y1="2" y2="22" />
  </svg>`;

// Syncs inert and aria-hidden so off-screen panels are skipped by keyboard & screen readers
function setAuthMode(isRegister) {
  card.classList.toggle('active', isRegister);
  loginBox.inert = isRegister;
  registerBox.inert = !isRegister;
  loginInfo.setAttribute('aria-hidden', String(isRegister));
  registerInfo.setAttribute('aria-hidden', String(!isRegister));
}

document.getElementById('toRegister').addEventListener('click', () => setAuthMode(true));
document.getElementById('toLogin').addEventListener('click', () => setAuthMode(false));

document.querySelectorAll('.toggle-pw').forEach((btn) => {
  btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.target);
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.setAttribute('aria-pressed', String(show));
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    btn.innerHTML = show ? EYE_OFF_ICON : EYE_OPEN_ICON;
    input.focus();
  });
});

function showToast(message) {
  toastText.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
}

// ---------- Supabase authentication ----------
let portalUrl = '../Registration-Portal/';
let studentUrl = '../Student-Dashboard/';
let facultyUrl = '../Faculty-Dasboard/';
// The role is set by an admin in app_metadata, which users cannot edit
const openDashboard = (user) => location.replace(user.app_metadata.role === 'faculty' ? facultyUrl : studentUrl);
const here = () => new URL('index.html', location.href).href;
// Read any error Google/Supabase sent back before the client clears the address bar
const urlError = new URLSearchParams(location.hash.slice(1) || location.search).get('error_description');
let domain = '@mitaoe.ac.in';
let sb = null;

const ready = (async () => {
  const cfg = await (await fetch('./config.json', { cache: 'no-store' })).json();
  domain = cfg.allowedEmailDomain || domain;
  portalUrl = cfg.portalUrl || portalUrl;
  studentUrl = cfg.studentDashboardUrl || studentUrl;
  facultyUrl = cfg.facultyDashboardUrl || facultyUrl;
  // The login is stored per web address, so a portal elsewhere would bounce back forever
  if (new URL(portalUrl, location.href).origin !== location.origin) {
    showToast('Setup problem: the portal must be on the same domain as this page.');
    throw new Error('portalUrl is on a different origin');
  }
  sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
  const { data } = await sb.auth.getSession();
  if (!data.session) {
    if (urlError) showToast(urlError);
    return;
  }
  // A stored login for a deleted account would bounce between the two pages
  // index.html?signout clears the stored login (useful until the dashboards have a button)
  if (new URLSearchParams(location.search).has('signout')) return sb.auth.signOut({ scope: 'local' });
  const { data: account, error } = await sb.auth.getUser();
  if (error) return sb.auth.signOut({ scope: 'local' });

  openDashboard(account.user);
})();
ready.catch(() => showToast('Could not reach the sign-in service. Please refresh.'));

const val = (id) => document.getElementById(id).value.trim();
const isFaculty = () => registerForm.elements.role.value === 'faculty';

async function run(button, task) {
  button.disabled = true;
  try {
    await ready;
    await task();
  } catch (err) {
    showToast(err.message || 'Something went wrong. Please try again.');
  } finally {
    button.disabled = false;
  }
}

document.getElementById('loginForm').addEventListener('submit', (e) => {
  e.preventDefault();
  run(e.submitter, async () => {
    const id = val('loginUsername').toLowerCase();
    if (!id.includes('@') && !/^\d{12}$/.test(id)) throw new Error('Enter your 12-digit PRN or college email.');
    const { data, error } = await sb.auth.signInWithPassword({
      email: id.includes('@') ? id : id + domain,
      password: document.getElementById('loginPassword').value,
    });
    if (error) throw error;
    openDashboard(data.user);
  });
});

document.getElementById('googleSignIn').addEventListener('click', (e) => {
  run(e.currentTarget, async () => {
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: here(), queryParams: { hd: domain.slice(1), prompt: 'select_account' } },
    });
    if (error) throw error;
  });
});

const registerForm = document.getElementById('registerForm');
const regIdLabel = document.getElementById('regIdLabel');
const regEmail = document.getElementById('regEmail');
const regUsername = document.getElementById('regUsername');

// Students: the email is always PRN + college domain
function syncEmail() {
  regEmail.readOnly = !isFaculty();
  if (isFaculty()) return;
  regUsername.value = regUsername.value.replace(/\D/g, '').slice(0, 12);
  regEmail.value = regUsername.value ? regUsername.value + domain : '';
}
regUsername.addEventListener('input', syncEmail);
registerForm.addEventListener('change', (e) => {
  if (e.target.name !== 'role') return;
  regIdLabel.textContent = isFaculty() ? 'Faculty ID' : 'PRN';
  regUsername.value = '';
  regEmail.value = '';
  syncEmail();
});
registerForm.addEventListener('reset', () => {
  regIdLabel.textContent = 'PRN';
  regEmail.readOnly = true;
});
regEmail.readOnly = true;

registerForm.addEventListener('submit', (e) => {
  e.preventDefault();
  run(e.submitter, async () => {
    if (isFaculty()) throw new Error('The faculty portal is not built yet.');
    const prn = val('regUsername');
    if (!/^\d{12}$/.test(prn)) throw new Error('PRN must be exactly 12 digits.');
    const { data, error } = await sb.auth.signUp({
      email: prn + domain,
      password: document.getElementById('regPassword').value,
      // "student_name" is our own key, so Google sign-in does not overwrite it
      options: { data: { student_name: val('regName') }, emailRedirectTo: here() },
    });
    if (error) throw error;
    if (data.session) {
      const { error: mailError } = await sb.auth.signInWithOtp({
        email: prn + domain,
        options: { shouldCreateUser: false, emailRedirectTo: new URL('verify.html', new URL(portalUrl, location.href)).href },
      });
      // The portal shows this message
      sessionStorage.setItem('va-mail', mailError
        ? 'Could not send the verification link. Tap Verify to try again.'
        : 'Verification link sent to ' + prn + domain);
      return location.replace(portalUrl);
    }
    if (data.user && data.user.identities && !data.user.identities.length) {
      throw new Error('An account already exists for this PRN. Please sign in.');
    }
    registerForm.reset();
    setAuthMode(false);
    showToast('Account created. Please sign in.');
  });
});
