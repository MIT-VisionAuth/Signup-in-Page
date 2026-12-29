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
let facultyUrl = '../Faculty-Dashboard/';
// The role is set by an admin in app_metadata, which users cannot edit
const facultyFormUrl = () => new URL('faculty.html', new URL(portalUrl, location.href)).href;
const openDashboard = (user) => {
  if (user.app_metadata.role === 'faculty') return location.replace(facultyUrl);
  // Faculty not yet approved by an admin (non-PRN email) go to their registration form
  location.replace(/^\d+@/.test(user.email) ? studentUrl : facultyFormUrl());
};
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

  // A saved login alone must not pull the user away from this page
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
    const email = id.includes('@') ? id : id + domain;
    const { data, error } = await sb.auth.signInWithPassword({
      email,
      password: document.getElementById('loginPassword').value,
    });
    if (error) {
      if (/banned/i.test(error.message)) throw new Error('Account locked. Try again after 1 hour.');
      if (!/invalid login credentials/i.test(error.message)) throw error;
      // 3 wrong passwords lock the account (see account-security.sql)
      const { data: left, error: countError } = await sb.rpc('record_failed_login', { p_email: email });
      if (countError) throw error;
      throw new Error(left ? `Wrong password. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Account locked. Try again after 1 hour.');
    }
    await sb.rpc('clear_failed_logins');
    // Accounts made by the college must replace the default password first
    if (data.user.app_metadata?.must_change_password) return location.assign('reset.html?first=1');
    openDashboard(data.user);
  });
});


const registerForm = document.getElementById('registerForm');
const regIdLabel = document.getElementById('regIdLabel');
const regUsername = document.getElementById('regUsername');
const regPassword = document.getElementById('regPassword');
const pwRules = document.querySelectorAll('#pwRules li');

// Same rules and order as the Supabase setting and the checklist in index.html
const PASSWORD_RULES = [
  [(pw) => pw.length >= 8, '8 characters'],
  [(pw) => /[a-z]/.test(pw), 'a lowercase letter'],
  [(pw) => /[A-Z]/.test(pw), 'an uppercase letter'],
  [(pw) => /[0-9]/.test(pw), 'a digit'],
  [(pw) => /[!@#$%^&*()_+\-=\[\]{};'\\:"|<>?,./`~]/.test(pw), 'a symbol'],
];
const missingFromPassword = (pw) => PASSWORD_RULES.filter(([ok]) => !ok(pw)).map(([, label]) => label);
const paintRules = (pw) => pwRules.forEach((li, i) => li.classList.toggle('met', PASSWORD_RULES[i][0](pw)));
regPassword.addEventListener('input', () => paintRules(regPassword.value));
regUsername.addEventListener('input', () => {
  if (!isFaculty()) regUsername.value = regUsername.value.replace(/\D/g, '').slice(0, 12);
});
registerForm.addEventListener('change', (e) => {
  if (e.target.name !== 'role') return;
  regIdLabel.textContent = isFaculty() ? 'College email' : 'PRN';
  regUsername.value = '';
});
registerForm.addEventListener('reset', () => {
  regIdLabel.textContent = 'PRN';
  paintRules('');
});

registerForm.addEventListener('submit', (e) => {
  e.preventDefault();
  run(e.submitter, async () => {
    const faculty = isFaculty();
    const id = val('regUsername').toLowerCase();
    if (faculty) {
      if (!id.endsWith(domain) || /^\d+@/.test(id)) throw new Error('Enter your faculty email ending in ' + domain);
    } else if (!/^\d{12}$/.test(id)) throw new Error('PRN must be exactly 12 digits.');
    const email = faculty ? id : id + domain;
    const nextUrl = faculty ? facultyFormUrl() : portalUrl;
    const missing = missingFromPassword(regPassword.value);
    if (missing.length) throw new Error('Password needs ' + missing.join(', ') + '.');
    if (regPassword.value !== document.getElementById('regConfirm').value) {
      throw new Error('Passwords do not match.');
    }
    const { data, error } = await sb.auth.signUp({
      email,
      password: document.getElementById('regPassword').value,
      // "student_name" is our own key, so Google sign-in does not overwrite it
      options: { data: { student_name: val('regName') }, emailRedirectTo: here() },
    });
    if (error) throw error;
    if (data.session) {
      const { error: mailError } = await sb.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false, emailRedirectTo: new URL('verify.html', new URL(portalUrl, location.href)).href },
      });
      // The portal shows this message
      sessionStorage.setItem('va-mail', mailError
        ? 'Could not send the verification link. Tap Verify to try again.'
        : 'Verification link sent to ' + email);
      return location.replace(nextUrl);
    }
    if (data.user && data.user.identities && !data.user.identities.length) {
      throw new Error('An account already exists for this ID. Please sign in.');
    }
    // No session means Supabase is still set to confirm emails before login
    showToast('Setup needed: turn off "Confirm email" in Supabase, delete this user and try again.');
  });
});
