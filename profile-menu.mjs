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

export function showProfile(user, logOut, registered = true) {
  close();
  menu.querySelector('#feedback').hidden = !registered;
  guestActions.hidden = !!user;
  menu.querySelector('strong').textContent = user?.email || '';
  logout.onclick = logOut;
  if (user) guestActions.after(menu);
  else menu.remove();
}

if (!onAccountPage) {
  // Use Firebase's session on the public page without reading any registrations.
  const firebase = await import('./firebase.mjs?v=feedback');
  firebase.onUserChange(user => {
    const active = user?.emailVerified && /^[^\s@]+@ucd(?:connect)?\.ie$/i.test(user.email);
    showProfile(active ? user : null, async () => {
      try {
        await firebase.logout();
      } catch {
        window.alert('Couldn’t log out. Check your connection and try again.');
      }
    });
    document.body.classList.toggle('logged-in', !!active);
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
  });
}
