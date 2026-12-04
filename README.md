# AI61 Telegram-style group chat

A responsive, single-room group chat built with plain HTML, CSS, JavaScript modules, and Firebase Realtime Database. People choose a nickname, then share one public conversation with live updates, timestamps, and read receipts. It has no accounts to create, avatars, channels, or extra rooms.

## Firebase setup

The app is already configured for the `ai61-telegram` Firebase project using the web configuration supplied for this project. A Firebase web `apiKey` is client configuration; it is not a database password. Do not add service-account keys or other private credentials to this repository.

1. In Firebase Console, open **Authentication → Sign-in method** and enable **Anonymous** sign-in.
2. Confirm Realtime Database is enabled in the `europe-west1` region and its URL is `https://ai61-telegram-default-rtdb.europe-west1.firebasedatabase.app`.
3. Keep the rules in `database.rules.json`. From this repository, deploy them with `firebase deploy --only database` (or deploy Hosting and rules together as below).
4. Serve the `public` directory from a local web server during development. ES modules do not run from a `file://` URL. For example, with Python installed: `python -m http.server 8000 --directory public`, then open `http://localhost:8000`.

If sign-in reports `auth/unauthorized-domain`, add the exact hostname shown in the message under **Authentication → Settings → Authorized domains**. Enter only the hostname, without `https://` or a path (for GitHub Pages, add `username.github.io`). If it reports `auth/operation-not-allowed`, enable the Anonymous provider under **Authentication → Sign-in method**.

The app signs visitors in anonymously behind the scenes. The chat is public to anyone who can open the site: signed-in anonymous visitors can read the entire message history and post as their chosen nickname. Rules restrict message creation to the caller's Firebase UID, validate nickname and message lengths, prevent message edits/deletes, and let each visitor write only their own read receipt. Read receipts are recorded when another person's message is visible on screen. A sent message shows as seen after at least one other visitor reads it; the unread divider marks the first message that was unread when the current visit began.

Realtime Database rules are enforced by Firebase, independently of the website. Do not replace these rules with public `.read: true` or `.write: true` rules. Anonymous sign-in identifies browser sessions, but it does not stop someone from creating new identities or spamming a public chat. Add moderation and abuse controls before using the room with a large or sensitive audience. Messages and nicknames are visible to all chat visitors, so do not post private information.

## Run and deploy

Install and authenticate with the Firebase CLI, then select the existing project if needed:

```sh
npm install -g firebase-tools
firebase login
firebase use --add
```

Select `ai61-telegram`, then deploy the static site and database rules:

```sh
firebase deploy --only hosting,database
```

Add the deployed site's domain and any local development domains to Firebase Authentication's **Authorized domains** list. The provided web API key can also be restricted in Google Cloud to the app's domains and required Firebase APIs; Firebase security rules remain the access control for Realtime Database.

## Project files

- `public/index.html`, `public/styles.css`, and `public/app.js` contain the static web app.
- `database.rules.json` contains the Realtime Database access and data validation rules.
- `firebase.json` configures Firebase Hosting and deploys the database rules file.

