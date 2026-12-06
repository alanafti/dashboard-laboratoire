if (API.token() && API.user()) location.replace(API.home());

const $ = s => document.querySelector(s);
const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const err = m => { $('#msg').textContent = m; };

function showTab(tab) {
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
  $('#loginForm').hidden = tab !== 'login';
  $('#signupForm').hidden = tab !== 'signup';
  err('');
}
document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => showTab(t.dataset.tab)));
if (location.hash === '#signup') showTab('signup');

async function submit(url, body) {
  try {
    const d = await API.post(url, body);
    API.setSession(d.token, d.user);
    location.href = API.home();
  } catch (e) { err(e.message); }
}

$('#loginForm').addEventListener('submit', e => {
  e.preventDefault();
  const email = $('#loginEmail').value.trim().toLowerCase(), password = $('#loginPass').value;
  if (!emailOk(email)) return err('Saisissez une adresse e-mail valide.');
  submit('/auth/login', { email, password });
});

$('#signupForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('#signName').value.trim(), email = $('#signEmail').value.trim().toLowerCase();
  const password = $('#signPass').value;
  if (name.length < 2) return err('Saisissez votre nom complet.');
  if (!emailOk(email)) return err('Saisissez une adresse e-mail valide.');
  if (password.length < 6) return err('Le mot de passe doit contenir au moins 6 caractères.');
  if (password !== $('#signPass2').value) return err('Les mots de passe ne correspondent pas.');
  submit('/auth/register', { name, email, password });
});
