# UCD AI Hackathon — website

The public page for the UCD AI Hackathon, inspired by the INSEAD AI Hackathon
site. Plain HTML, CSS and a little JavaScript. No build step, no framework,
nothing to install: GitHub Pages serves the files exactly as they are here.

Live at **https://ucd-hackathon.github.io/** (also reachable at
https://konstantinosstouras.github.io/ucd-hackathon/).

## Editing the site

Almost everything an organiser needs to change lives in **`config.js`**:
the date, the venue, the other
numbers, the partner logos, the contact address. Edit the value, commit, and
the site republishes on its own within a minute or two.

| To change | Edit |
| --- | --- |
| Date, venue, city | `dateLabel`, `venueLabel`, `venueFull`, `city` in `config.js` |
| Countdown | `start` in `config.js` (ISO date with the Irish offset). Empty = hidden |
| Registration and login | `account.html`, `account.mjs`, `choices.mjs` and `firebase.mjs` |
| The four number tiles | `stats` in `config.js` |
| Partner logos | drop the file in `partners/`, add a line to `partners` in `config.js` |
| Contact e-mail, social links | `contactEmail`, `linkedinUrl`, `instagramUrl` in `config.js` |
| Wording of a section, the programme, the FAQs | the matching section of `index.html` (each is marked with a banner comment) |
| Colours | the variables at the top of `styles.css` (`--navy`, `--gold`) |
| The share card people see when the link is pasted | run `node tools/make-share-images.mjs` after changing the date or venue (it also redraws the home-screen icon) |

Before launch run `node tools/check.mjs`. It verifies the in-page links, the
share-card tags against the real image sizes, and the partner files, and it
lists every placeholder still marked TODO in `config.js`.

After changing the layout run `node tools/smoke.mjs` (needs Playwright). It
opens the page at six phone sizes, portrait and landscape, and fails if
anything is wider than the screen, a link is too small for a thumb, the
headline or Register button drops off the first screen, or the menu cannot be
scrolled and closed.

## Files

    index.html              the whole page
    styles.css              the stylesheet
    script.js               fills the page from config.js; tabs, FAQ, countdown, menu
    config.js               the facts that change every year (edit this one)
    partners/               partner logos
    og-image.jpg            1200x630 link-preview card
    share-square.jpg        800x800 square thumbnail for clients that crop
    favicon.svg             the tab icon
    apple-touch-icon.png    the icon an iPhone shows when the page is added to the home screen
    tools/check.mjs         offline checks
    tools/make-share-images.mjs  redraws the two pictures from config.js

## Hosting

The site is published by GitHub Pages from the `main` branch, root folder
(repository Settings, Pages, Source: "Deploy from a branch", branch `main`,
folder `/ (root)`). Every push to `main` republishes it within a minute or
two; the run appears under Actions as "pages build and deployment".

To move the site to its own domain later (for example `ucdhackathon.ie`):
add a file named `CNAME` containing the bare domain, point the domain's DNS at
GitHub Pages (a `CNAME` record for `www`, the four `A` records for the apex),
enter the domain under Settings, Pages, and change `siteUrl` in `config.js`
and the `og:url` / canonical tags at the top of `index.html` to match. Then
run `node tools/check.mjs`; it fails while the two disagree.

## Registration

[Register](https://ucd-hackathon.github.io/account.html#register) and
[log in](https://ucd-hackathon.github.io/account.html#login) use the
dedicated Firebase project `ucd-hackathon`. Email/password is the only provider.
The web configuration is public. Never put admin credentials in this repository.

Login lasts for the current tab by default. Ticking **Stay logged in until you logout**
keeps the session in that browser across visits. Use this only on a trusted device.
Firebase saves the session only after email verification and registration are complete.
Use **My Profile** to edit your registration, send private feedback or log out.
Both pages use the menu in `profile-menu.mjs`.

### Private feedback

Verified participants with confirmed registrations can submit feedback at
[Send feedback](https://ucd-hackathon.github.io/account.html#feedback-form).
One document in the **feedback** collection holds the message, optional name,
verified account email, UID, server time and up to five screenshots. The browser
resizes PNG and JPEG files (10 MB each at most) into JPEG bytes with a shared
900,000-byte budget. There are no public file URLs. Participants cannot read
submitted records. No client can edit or delete them.

### Admin inbox

The owner can open **My Profile → Admin** on either page. The inbox displays
ten reports at a time, newest first. Each report has screenshot previews, a
reply link and a lookup in the private GitHub issue queue. Participant contact
details and images stay in Firebase. The queue is maintained separately from
the public website. A queue entry never authorises a production change or email.

Only a verified password session matching both fields of the IAM-managed
`adminAccess/owner` document (`uid` and `email`) can read the inbox. The username
alias has no privileges. The administrator uses a tab-scoped session and a
separate Firebase email entered at login. To revoke access, remove the owner
record in the console, disable the Auth identity and revoke its sessions.
Never grant access based on a username or copy an email or credential here.

### Admin registrations

The same owner can open **Admin → Registrations** to search and expand saved
answers. Refresh retrieves a new snapshot. **Export all to Excel** writes the
entire snapshot to a local XLSX with UTC dates, including records beyond the
current filter and page. Protect the downloaded file as participant data.
The browser loads the local ExcelJS 4.4.0 bundle on demand for export.

The owner may list registrations in pages of up to 100. The callable
`registrationAccounts` in europe-west1 checks the caller's Firebase ID token,
reads the owner document under the caller's Firestore permissions, and checks
the current account before returning UCD account statuses. Its dedicated
runtime identity has only `firebaseauth.users.get`. Never grant it database
access, password hash access or write privileges.

The roster joins by UID. Verified and Unverified describe the matching account
email when the page loaded. Unavailable means the account is missing or the
address changed. A saved form can predate the first verified login. UCD accounts
without a form are shown separately in the count and identified in the export.

### Verification reminders

Open an active unverified account for **Resend verification email**. The bulk
button includes all active unverified UCD accounts in the loaded roster across
pages and filters, including those without a form. Refresh first to include new
registrations. Confirm the recipient or total, authorise the configured Google
sender and keep the tab open until the results appear. Each message goes to
one recipient. Check individual results before retrying an interrupted batch.

The OAuth web client is restricted to the website origin. Its sole test user is
the sender. The owner document holds the senderEmail and senderClientId fields
privately. The app requests OpenID, email and Gmail send access. No refresh token,
password or OAuth client secret is needed. A short-lived access token is passed to
the callable only for the confirmed send. The function checks the Google identity,
the admin session and each Firebase account. It generates a Firebase verification
link just before sending and never returns it to the browser. The sender's Sent
folder contains the outgoing links. Keep it private and do not open those links.

The separate verification-sender identity only needs firebaseauth.users.get
and firebaseauth.users.sendEmail. Firestore checks the caller's owner permission
for an atomic timestamp under verificationReminders keyed by hashed UID. A new
attempt is blocked for ten minutes, including after an uncertain delivery.
The emulator uses a local test mailbox and never calls Gmail.

### Feedback console access

Project operators with IAM access can also read messages in the [Firebase console](https://console.firebase.google.com/project/ucd-hackathon/firestore/databases/-default-/data/~2Ffeedback).
For a screenshot preview, copy a document ID and run the local viewer from the site
folder. It uses the organiser’s Firebase CLI login and requires Firestore read
access through Google Cloud IAM. The viewer uses Firebase CLI 15.40.0 internals.

```sh
npm install --no-save --package-lock=false firebase-tools@15.40.0
npx firebase login
node tools/view-feedback.mjs DOCUMENT_ID
```

Open the one-time address on the same computer within two minutes. Close the tab
after review. No feedback is exported to the public site or written to disk by the viewer.
Account deletion does not delete submissions. Handle removal requests separately.

### Organiser view

Open [Firestore](https://console.firebase.google.com/project/ucd-hackathon/firestore/databases/-default-/data)
and select **registrations**. Each document is keyed by Firebase UID.
Sort by **createdAt** for submissions. **confirmedAt** records the first verified
login, so a blank value can also mean the person verified but hasn't returned yet.
[Authentication](https://console.firebase.google.com/project/ucd-hackathon/authentication/users)
shows account creation and login activity. Use the registration collection for
the participant roster. An Auth account alone does not grant access.

Only a password account for the two UCD domains can submit a form for its own UID.
Unverified users cannot read forms. A verified owner can read only their own
record and set its confirmation timestamp once. A missing form can be completed
at first verified login. Verified owners can edit their own confirmed answers.
Email, timestamps and retired fields remain unchanged. Participants cannot list
registrations and no client can delete them.
Participants can delete their login account after re-entering their password.
This only removes the Firebase Authentication identity. The original form and any
other submissions remain under the previous UID. Registering again with the same
address creates a new UID. When counting active accounts, match registration
document IDs to current Authentication UIDs instead of counting all retained forms.
Keep account deletion separate from requests to erase personal data.
If adding participant content later, enforce verified access in its backend rules.
Do not place private resources in the public GitHub Pages repository.

### Testing and deployment

The static site has no build step. For local tests use Node 24, Java 21+
and install test dependencies with
`npm install --prefix . --no-save --package-lock=false playwright firebase@12 @firebase/rules-unit-testing exceljs@4.4.0`.
Run `npm ci --prefix functions` for the callable function.
On Windows the tests use Chrome. On other platforms install Playwright Chromium.
Run `node tools/check.mjs` and `node tools/smoke.mjs`, then

```sh
node tools/reminders-test.cjs
npx -y firebase-tools@latest emulators:exec --project demo-ucd-hackathon --only auth,firestore,functions "node tools/admin-test.mjs && node tools/account-test.mjs && node tools/rules-test.mjs"
```

The tests use synthetic addresses and a local emulator mailbox. Update the
allowlists in `firestore.rules` alongside changes to `choices.mjs`. After testing,
deploy the rules and function with
`npx -y firebase-tools@latest deploy --only firestore:rules,functions:registrationAccounts,functions:resendVerification --project ucd-hackathon`.
The GitHub Pages deployment is separate.

## Participant deletion

Expand a registration and choose Delete user and data. Type DELETE to confirm. The owner cannot delete their own account. Retry incomplete deletions from the refreshed roster.

The deleteParticipant callable uses participant-deleter with firebaseauth.users.get and firebaseauth.users.delete only. Firestore checks the requesting owner's token. Enable TTL for deletedAccounts.expiresAt. Temporary locks contain only the UID as document ID and an expiry two hours later. Expired locks are removed asynchronously. Deletion covers the login, registration, activity, feedback including images and verification cooldown. It cannot recall email, exports or backups. Future registration is allowed.

Run node tools/delete-emulator.cjs with the demo-ucd-hackathon Auth, Firestore and Functions emulators running in isolation.

## One-click confirmation

Administrator reminders use https://ucd-hackathon.github.io/confirm.html. Open verification links in a browser with JavaScript enabled. The page checks the operation before applying the one-time code and does not sign the visitor in. Other email actions use the standard Firebase handler.

For attendance, use Registration in the refreshed admin roster or workbook. Confirmed means an active verified account and a saved form matching both UID and email. The legacy confirmedAt field records first verified access, which may be later or never. No privileged database writer is needed. A user without a form must still submit one. Firebase standard mail still uses its default handler, which can require Complete verification. The return URL is omitted for verification only. Keep confirm.html available for outstanding reminders.
