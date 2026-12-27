const $ = (id) => document.getElementById(id);
const say = (text) => { $('msg').textContent = text; };
// Read the link details before the Supabase client clears them from the address bar
const link = new URLSearchParams(location.hash.slice(1));
const fromEmail = link.get('type') === 'recovery';
const linkError = link.get('error_description');
let sb = null;
let domain = '@mitaoe.ac.in';

function showNewPassword() {
  $('title').textContent = 'Choose a new password';
  $('request').hidden = true;
  $('update').hidden = false;
}

const ready = (async () => {
  const cfg = await (await fetch('./config.json', { cache: 'no-store' })).json();
  domain = cfg.allowedEmailDomain || domain;
  sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
  if (linkError) return say(linkError + '. Request a new link.');
  if (new URLSearchParams(location.search).has('first')) {
    const { data } = await sb.auth.getUser();
    if (!data.user) return say('Sign in first with the password given by the college.');
    showNewPassword();
    say('Replace the default password before you continue.');
  } else if (fromEmail) {
    const { data } = await sb.auth.getSession();
    if (data.session) showNewPassword();
    else say('This link is no longer valid. Request a new one.');
  }
})();
ready.catch(() => say('Could not reach the sign-in service. Please refresh.'));

function run(form, task) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    say('Please wait...');
    try {
      await ready;
      await task();
    } catch (err) {
      say(err.message || 'Something went wrong. Please try again.');
    } finally {
      button.disabled = false;
    }
  });
}

run($('request'), async () => {
  const prn = $('prn').value.trim();
  if (!/^\d{12}$/.test(prn)) throw new Error('PRN must be exactly 12 digits.');
  const check = await sb.rpc('check_prn_mobile', { p_prn: prn, p_mobile: $('mobile').value });
  if (check.error) throw check.error;
  if (!check.data) throw new Error('PRN and mobile number do not match our records.');
  const { error } = await sb.auth.resetPasswordForEmail(prn + domain, { redirectTo: new URL('reset.html', location.href).href.split('#')[0] });
  if (error) throw error;
  say('If an account exists for this PRN, a reset link has been sent to ' + prn + domain + '.');
});

run($('update'), async () => {
  const pw = $('pw').value;
  if (pw.length < 8 || ![/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].every((r) => r.test(pw))) throw new Error('The password does not meet the rules above.');
  if (pw !== $('pw2').value) throw new Error('Passwords do not match.');
  const { error } = await sb.auth.updateUser({ password: pw });
  if (error) throw error;
  await sb.auth.signOut();
  $('update').hidden = true;
  say('Password saved. Sign in with your new password.');
});
