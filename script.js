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

document.getElementById('loginForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const user = document.getElementById('loginUsername').value.trim();
  showToast(`Demo only: no server connected, so ${user} was not verified.`);
  e.target.reset();
});

document.getElementById('registerForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const user = document.getElementById('regUsername').value.trim();
  showToast(`Demo only: no account was saved for ${user}.`);
  e.target.reset();
  setTimeout(() => setAuthMode(false), 700);
});

// The ID label follows the selected role
const regIdLabel = document.getElementById('regIdLabel');
const registerForm = document.getElementById('registerForm');
registerForm.addEventListener('change', (e) => {
  if (e.target.name === 'role') {
    regIdLabel.textContent = e.target.value === 'faculty' ? 'Faculty ID' : 'PRN';
  }
});
registerForm.addEventListener('reset', () => { regIdLabel.textContent = 'PRN'; });
