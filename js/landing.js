(function () {
  const A = WL.auth, $ = (s) => document.querySelector(s);
  let mode = 'login';
  const goApp = () => (location.href = 'app.html');
  function paintNav() {
    const u = A.current();
    if (u) {
      $('#navAuth').innerHTML = '<span style="color:var(--mut);margin-right:12px">Hi, ' + u.name.replace(/</g, '&lt;') + '</span><a class="btn primary" href="app.html">Open workspace →</a>';
      document.querySelectorAll('[data-auth]').forEach((b) => { b.textContent = 'Open workspace →'; b.onclick = goApp; });
    }
  }
  function setMode(m) {
    mode = m; const su = m === 'signup';
    document.querySelectorAll('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.m === m));
    $('#fName').hidden = !su; $('#fPass2').hidden = !su; $('#aErr').textContent = '';
    $('#aTitle').textContent = su ? 'Create your account' : 'Welcome back';
    $('#aHint').textContent = su ? 'Free forever. Takes ten seconds.' : 'Log in to open your projects.';
    $('#aGo').textContent = su ? 'Create account' : 'Log in';
    $('#aPass').autocomplete = su ? 'new-password' : 'current-password';
    $('#aFoot').innerHTML = su ? 'Already registered? <a data-m="login">Log in</a>' : 'New here? <a data-m="signup">Create an account</a>';
    $('#aFoot a').onclick = () => setMode($('#aFoot a').dataset.m);
  }
  function open(m) { setMode(m); $('#authOv').hidden = false; setTimeout(() => (m === 'signup' ? $('#aName') : $('#aEmail')).focus(), 30); }
  document.querySelectorAll('[data-auth]').forEach((b) => (b.onclick = () => open(b.dataset.auth)));
  document.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => setMode(b.dataset.m)));
  $('#authX').onclick = () => ($('#authOv').hidden = true);
  $('#authOv').addEventListener('mousedown', (e) => { if (e.target.id === 'authOv') $('#authOv').hidden = true; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('#authOv').hidden = true; });
  $('#aShow').onclick = () => { const p = $('#aPass'); p.type = p.type === 'password' ? 'text' : 'password'; $('#aShow').textContent = p.type === 'password' ? 'Show' : 'Hide'; };
  $('#authForm').onsubmit = async (e) => {
    e.preventDefault(); const err = $('#aErr'); err.textContent = ''; const go = $('#aGo'); go.disabled = true;
    try {
      if (mode === 'signup') {
        if ($('#aPass').value !== $('#aPass2').value) throw new Error('Passwords do not match.');
        await A.register($('#aName').value, $('#aEmail').value, $('#aPass').value);
      } else await A.login($('#aEmail').value, $('#aPass').value);
      goApp();
    } catch (ex) { err.textContent = ex.message; go.disabled = false; }
  };
  paintNav();
  if (location.hash === '#login') open('login'); else if (location.hash === '#signup') open('signup');
})();
