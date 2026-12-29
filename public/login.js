// The sign-in page (login.html). A separate file so the site can forbid inline scripts.
const f = document.getElementById('f'), go = document.getElementById('go'), err = document.getElementById('err')
const $ = id => document.getElementById(id)
// mode: 'in' sign in · 'new' create an account · 'forgot' ask for a reset email · 'reset' choose a new password
// (arrived from the emailed link, which carries #reset=<token>).
const resetToken = (location.hash.match(/^#reset=([\w-]+)/) || [])[1]
let mode = resetToken ? 'reset' : 'in', cfg = { signup: 'closed', google: null, reset: false }
const LABEL = { in: 'Sign in', new: 'Create account', forgot: 'Email me a link', reset: 'Save new password' }
const SUB = { in: '欢迎回来 · Welcome back', new: '开始吧 · Create your account', forgot: 'We will email you a link to choose a new password.', reset: 'Choose a new password.' }
function show(msg = '') {
  $('sub').textContent = SUB[mode]
  go.textContent = LABEL[mode]; go.disabled = false
  // An owner who signs in with a username (LANTERN_USER, no Google) can still type it here.
  $('who').textContent = cfg.google ? 'Email' : 'Email or username'
  f.username.type = mode === 'in' ? 'text' : 'email'
  $('userRow').hidden = mode === 'reset'; f.username.required = mode !== 'reset'
  $('passRow').hidden = mode === 'forgot'; f.password.required = mode !== 'forgot'
  $('passLabel').textContent = mode === 'reset' ? 'New password' : 'Password'
  f.password.autocomplete = mode === 'in' ? 'current-password' : 'new-password'
  f.password.minLength = mode === 'in' ? 0 : 8
  $('codeRow').hidden = !(mode === 'new' && cfg.signup === 'code')
  $('gwrap').hidden = !(cfg.google && (mode === 'in' || mode === 'new'))
  $('forgotRow').hidden = !(cfg.reset && mode === 'in')
  $('alt').hidden = mode === 'in' ? cfg.signup === 'closed' : false
  $('altText').textContent = mode === 'in' ? 'New here?' : mode === 'new' ? 'Already have an account?' : ''
  $('swap').textContent = mode === 'in' ? 'Create an account' : mode === 'new' ? 'Sign in' : 'Back to sign in'
  err.textContent = msg; err.classList.remove('ok')
}
// Where to go after signing in: only a page of this site. (The browser decides what the address means, so tricks like
// "/\\other.site" are read the same way here as when it is opened.)
const ownPage = next => {
  try { const u = new URL(next || '/', location.origin); return u.origin === location.origin ? u.href : '/' } catch { return '/' }
}
const enter = () => {
  location.replace(ownPage(new URLSearchParams(location.search).get('next')))
}
const post = body => fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
const problem = async res => res.status === 429 ? 'Too many tries. Wait a few minutes.' : (await res.json().catch(() => ({}))).error || 'Something went wrong. Try again.'

$('swap').addEventListener('click', e => { e.preventDefault(); mode = mode === 'in' ? 'new' : 'in'; if (resetToken) history.replaceState(null, '', location.pathname + location.search); show(); f.username.focus() })
$('forgot').addEventListener('click', e => { e.preventDefault(); mode = 'forgot'; show(); f.username.focus() })

// "Continue with Google" sends the whole page to Google and back (no pop-up and no Google script, so ad blockers
// and pop-up blockers cannot get in the way). Google returns to this page with a token in the address, after the #;
// the server then asks Google whose token it is.
const GOOGLE_STATE = 'lantern-google-state'
const back = new URLSearchParams(location.hash.slice(1))
const fromGoogle = back.get('access_token') || back.get('error') ? { token: back.get('access_token'), state: back.get('state'), error: back.get('error') } : null
if (fromGoogle) history.replaceState(null, '', location.pathname + location.search) // keep the token out of the address bar and history
$('gbtn').addEventListener('click', () => {
  const state = crypto.randomUUID()
  sessionStorage.setItem(GOOGLE_STATE, JSON.stringify({ state, code: f.code.value, next: new URLSearchParams(location.search).get('next') }))
  $('gbtn').disabled = true
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: cfg.google, redirect_uri: location.origin + '/login.html', response_type: 'token', scope: 'openid email', prompt: 'select_account', state,
  }))
})
async function finishGoogle() {
  let saved = {}
  try { saved = JSON.parse(sessionStorage.getItem(GOOGLE_STATE)) || {} } catch {}
  sessionStorage.removeItem(GOOGLE_STATE)
  if (fromGoogle.error || !fromGoogle.token) return show(fromGoogle.error === 'access_denied' ? '' : 'Google sign-in did not finish. Try again.')
  if (!saved.state || saved.state !== fromGoogle.state) return show('Google sign-in did not finish. Try again.')
  $('gbtn').disabled = true; err.textContent = 'Signing in with Google…'; err.classList.add('ok')
  try {
    const res = await post({ action: 'google', access_token: fromGoogle.token, code: saved.code || '' })
    if (res.ok) return location.replace(ownPage(saved.next))
    const body = await res.clone().json().catch(() => ({}))
    $('gbtn').disabled = false
    if (body.needCode) { mode = 'new'; show(body.error); f.code.focus(); return }
    show(await problem(res))
  } catch { $('gbtn').disabled = false; show('No connection. Try again when you are online.') }
}
fetch('/api/login').then(r => r.json()).then(j => {
  cfg = j
  if (mode === 'in' && cfg.signup !== 'closed' && location.hash === '#new') mode = 'new'
  show()
  if (fromGoogle) finishGoogle()
}).catch(() => {})
show(); (mode === 'reset' ? f.password : f.username).focus()

f.addEventListener('submit', async e => {
  e.preventDefault()
  go.disabled = true; go.textContent = 'One moment…'; err.textContent = ''
  try {
    const res = await post(
      mode === 'new' ? { action: 'signup', email: f.username.value, password: f.password.value, code: f.code.value }
        : mode === 'forgot' ? { action: 'forgot', email: f.username.value }
          : mode === 'reset' ? { action: 'reset', token: resetToken, password: f.password.value }
            : { username: f.username.value, password: f.password.value })
    if (res.ok && mode === 'forgot') { mode = 'in'; show('If that address has an account, a link is on its way.'); err.classList.add('ok'); return }
    if (res.ok) return enter()
    show(res.status === 401 ? 'Wrong email or password.' : await problem(res))
  } catch { show('No connection. Try again when you are online.') }
})
