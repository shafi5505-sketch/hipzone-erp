# Hipzone ERP

Business management app for Hipzone Automation: leads, customers, quotations, projects, inventory, purchase orders, GST invoices, accounts, attendance, payroll and technical support.

- **Hosting:** GitHub Pages (free)
- **Database and login:** Google Firebase, Spark plan (free)

## Files

| File | What it is |
|---|---|
| `index.html` | The whole app |
| `firebase-config.js` | Your Firebase project keys. **You must edit this.** |
| `firestore.rules` | Security rules. Paste them into Firebase. |
| `manifest.json`, `icon-*.png` | Lets staff add the app to their phone home screen |
| `logo-light.png`, `logo-dark.png` | Hipzone logos |

## Part A: Firebase (database and login)

1. Go to https://console.firebase.google.com and sign in with the company Google account.
2. **Create a project.** Name it `hipzone-erp`. Google Analytics can be turned off.
3. **Create the database.** Go to Build → Firestore Database → Create database.
   - Location: **asia-south1 (Mumbai)**. This can't be changed later.
   - Start in **production mode**.
4. **Lock the database.** Open the Firestore **Rules** tab, delete everything there, paste the contents of `firestore.rules` and click **Publish**.
5. **Turn on login.** Go to Build → Authentication → Get started → Sign-in method.
   - **Email/Password** → Enable → Save.
   - **Add new provider → Google** → Enable. Pick your email as the project support email, then Save. Staff can now sign in with their Gmail or Google Workspace account. No password needs to be created for them.
6. **Create staff logins (email/password users only).** Staff who use Google sign-in can skip this step. For anyone without a Google account, go to Authentication → Users → **Add user** and enter an email and a temporary password.
7. **Approve staff.** Logins alone can't see data until this step. In Firestore Database → Data, click **Start collection**.
   - Collection ID: `users`
   - Document ID: the email the person signs in with (their Gmail address for Google sign-in), **all lowercase**, for example `shafi@hipzoneautomation.com`
   - Add one field: `role` (string) with the value `admin` for you and `staff` for others.
   - Add one document per person, using **Add document** inside `users`.
   - To remove someone, delete their document here and disable their login under Authentication.
8. **Get your keys.** Go to Project settings (the gear icon) → General → Your apps → click the **</>** (Web) icon. Register the app as `Hipzone ERP`. Don't tick Firebase Hosting. Copy the values from `firebaseConfig` into `firebase-config.js`.

## Part B: GitHub (hosting)

1. Create a free account at https://github.com.
2. Click **+** → **New repository**.
   - Name: `hipzone-erp`
   - Visibility: **Public**. Free GitHub Pages needs a public repository. The code holds no secrets, and your data stays in Firebase behind login and security rules.
3. Click **uploading an existing file**. Drag in all the files from this folder (the files themselves, not the folder), then click **Commit changes**.
4. Go to **Settings → Pages**. Under Source, choose **Deploy from a branch**, then select branch **main** and folder **/(root)**, and click **Save**.
5. Wait 1 to 2 minutes and refresh. Your app link appears at the top: `https://YOUR-USERNAME.github.io/hipzone-erp/`
6. Back in Firebase, go to Authentication → Settings → **Authorized domains** → Add domain → `YOUR-USERNAME.github.io`. Google sign-in fails with an 'unauthorized domain' message until you do this.

## Part C: Test

1. Open your app link and sign in.
2. Anyone can complete Google sign-in, but they see no data unless their email is in `users`. That's what keeps strangers out.
3. If you see "This account is not on the staff list", your `users` document ID doesn't exactly match your login email. It must be lowercase with no spaces.
4. If you see "Firebase is not set up yet", the keys in `firebase-config.js` are still the placeholder values.
5. Work through the test checklist: item, then lead, quote, project, material issue, invoice, payment, attendance and payroll. Name every test record with TEST and delete them afterwards.
6. On a phone, open the link in Chrome, tap ⋮ → **Add to Home screen**. On an iPhone, open it in Safari and tap Share → Add to Home Screen.

## Updating the app

To change a file, open it in GitHub, click the pencil icon, make the change and click **Commit**. The live app updates within about a minute. Your data isn't touched, because it lives in Firebase.

## Limits of the free plan

- Firestore free quota: 1 GiB stored, 50,000 document reads and 20,000 writes **per day**. If a daily quota runs out, the database stops answering until it resets.
- This app loads every record when it opens. As a rough guide, 6 staff opening it about 5 times a day stays free while the total number of records is under roughly 1,500 to 2,000. Past that, switch the Firebase project to the **Blaze** (pay-as-you-go) plan, which keeps the same free quota and charges a small amount above it, and set a budget alert in Google Cloud billing.
- The Spark plan has **no automatic backups**. Use Settings → **Download full backup** every week and save the file in Google Drive.
