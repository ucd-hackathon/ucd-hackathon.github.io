const params = new URLSearchParams(location.search);
history.replaceState(null, '', location.pathname);
const code = params.get('oobCode');
const mode = params.get('mode');
const key = 'AIzaSyAWEAyoFhf-77yrNgto8vF_wJ0U_E1FBLE';
function show(title, message, label, href) {
  document.title = title + ' · UCD Hackathon';
  document.getElementById('title').textContent = title;
  document.getElementById('message').textContent = message;
  const action = document.getElementById('action');
  action.hidden = !label;
  if (label) { action.textContent = label; action.href = href; }
}

async function confirmEmail() {
  // A separate in-memory Auth instance leaves any active profile untouched.
  const {initializeApp} = await import('https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js');
  const {initializeAuth,inMemoryPersistence,checkActionCode,applyActionCode} =
    await import('https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js');
  const auth = initializeAuth(initializeApp({projectId:'ucd-hackathon',apiKey:key,
    appId:'1:824368815041:web:476872fc9812fbfb086d40'},'confirmation'),{persistence:inMemoryPersistence});
  const info = await checkActionCode(auth,code);
  if (info.operation !== 'VERIFY_EMAIL') throw new Error('Wrong action');
  await applyActionCode(auth,code);
  const target = params.get('continueUrl');
  if (target === 'https://ucd-hackathon.github.io/account.html#submitted') {
    show('Registration confirmed','Your email is verified and your registration is complete. You can close this page.');
  } else if (target === 'https://ucd-hackathon.github.io/account.html#incomplete') {
    show('Email verified','Your answers were not saved. Log in to complete your form.','Finish registration','account.html#login');
  } else {
    show('Email verified','Your submitted registration is now confirmed. If you have not submitted a form, log in to complete it.','Log in','account.html#login');
  }
}

if (mode && mode !== 'verifyEmail') {
  // Firebase shares one callback across templates. Keep recovery on its hosted page.
  const hosted = new URL('https://ucd-hackathon.firebaseapp.com/__/auth/action');
  for (const field of ['mode','oobCode','lang','tenantId']) {
    if (params.has(field)) hosted.searchParams.set(field,params.get(field));
  }
  hosted.searchParams.set('apiKey',key);
  hosted.searchParams.set('continueUrl','https://ucd-hackathon.github.io/account.html#login');
  location.replace(hosted.href);
} else if (!code || !mode) {
  show('Open your email link','Use the full link from your latest email. If you already verified your email, you can close this page.','Log in','account.html#login');
} else {
  confirmEmail().catch(error=>{
    if (['auth/invalid-action-code','auth/expired-action-code','auth/user-not-found'].includes(error.code)) {
      show('This link is no longer valid','It may have expired or already been used. If you have already verified your email, no further action is needed.','Request a new link','account.html#resend');
    } else {
      show('Couldn’t verify your email','Check your connection and reopen the link in your email.','Request a new link','account.html#resend');
    }
  });
}
