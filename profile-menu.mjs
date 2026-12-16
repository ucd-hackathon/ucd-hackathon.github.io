const nav = document.getElementById('nav');
const guestActions = nav.querySelector('.account-actions');
const onAccountPage = !!document.getElementById('account');
const menu = document.createElement('details');
menu.className = 'profile-menu';
menu.innerHTML = `
  <summary class="btn btn-primary btn-sm">My Profile</summary>
  <div class="profile-dropdown">
    <div class="profile-identity">Logged in as<strong></strong></div>
    <a href="${onAccountPage ? '' : 'account.html'}#edit">Edit</a>
    <a id="feedback" href="${onAccountPage ? '' : 'account.html'}#feedback-form">Feedback to Hackathon organizers</a>
    <button type="button" id="profile-logout">Log out</button>
  </div>`;
const summary = menu.querySelector('summary');
const adminLink = document.createElement('a');
adminLink.href = (onAccountPage ? '' : 'account.html') + '#admin';
adminLink.textContent = 'Admin';
const edit = menu.querySelector('a');
const feedback = menu.querySelector('#feedback');
const logout = menu.querySelector('button');
function close() { menu.open = false; }
document.addEventListener('click', event => {
  if (!menu.contains(event.target) || event.target.closest('a,button')) close();
});
menu.addEventListener('focusout', event => {
  if (event.relatedTarget && !menu.contains(event.relatedTarget)) close();
});
menu.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.open) {
    event.stopPropagation();
    close();
    summary.focus();
  }
});

export function showProfile(user, logOut, registered = true, admin = false) {
  close();
  adminLink.remove();
  edit.remove();
  feedback.remove();
  if (admin) logout.before(adminLink);
  else {
    logout.before(edit);
    if (registered) logout.before(feedback);
  }
  guestActions.hidden = !!user;
  menu.querySelector('strong').textContent = admin ? 'admin@admin.com' : user?.email || '';
  logout.onclick = logOut;
  if (user) guestActions.after(menu);
  else menu.remove();
}

if (!onAccountPage) {
  // Use Firebase's session on the public page without reading any registrations.
  const firebase = await import('./firebase.mjs?v=registrations1');
  let generation = 0;
  firebase.onUserChange(async user => {
    const current = ++generation;
    const admin = await firebase.isAdmin(user).catch(() => false);
    if (generation !== current) return;
    const active = admin || (user?.emailVerified && /^[^\s@]+@ucd(?:connect)?\.ie$/i.test(user.email));
    showProfile(active ? user : null, async () => {
      try {
        await firebase.logout();
      } catch {
        window.alert('Couldn’t log out. Check your connection and try again.');
      }
    }, true, admin);
    document.body.classList.toggle('logged-in', !!active);
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
  });
}
