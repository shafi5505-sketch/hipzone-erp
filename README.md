# Hipzone CRM (Phase 1)

Mobile-first CRM for Hipzone Automation. Hosted on GitHub Pages, data in Firebase (project hipzone-erp).

## Update the live app
1. Open the GitHub repository `hipzone-erp`.
2. Add file → Upload files → drag in every file from this folder (they replace the old ones) → Commit changes.
3. Wait about a minute and refresh the app.

## Update the security rules (required for this version)
Firebase console → Firestore Database → Rules → replace everything with `firestore.rules` → Publish.

## Roles (More → Team, admin only)
| Role | Sees |
|---|---|
| Admin | All leads, Team, Import |
| Manager | All leads and team reports |
| Sales | Only their own leads |
| Technician | Reserved for the field jobs phase |

## Import the Google Sheet leads (once)
1. Add every staff member under More → Team first (exact Gmail, name, role).
2. More → Import leads → choose `hipzone-crm-import.json`.
3. Match each sheet name (Rubeena, Shafi, Lubaib, Shemin, Salahudheen) to a person → Import now.
Leads with a phone number already in the CRM are skipped, so running it twice does not duplicate.

The import file contains customer names and phone numbers. Never upload it to GitHub.
