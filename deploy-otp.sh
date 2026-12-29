#!/bin/bash
# Publishes Firestore rules, updates the push functions and turns on phone (OTP) sign-in. Run in Google Cloud Shell.
set -e
P=hipzone-erp
cd ~ && rm -rf hz-deploy && git clone -q --depth 1 https://github.com/shafi5505-sketch/hipzone-erp.git hz-deploy && cd hz-deploy
gcloud config set project $P -q
echo '{"functions":[{"source":"functions","codebase":"default"}],"firestore":{"rules":"firestore.rules"}}' > firebase.json
(cd functions && npm install --omit=dev --no-audit --no-fund -s)
npx -y firebase-tools@latest deploy --only firestore:rules,functions --project $P --non-interactive --force
echo "== Phone sign-in"
curl -s -X PATCH -H "Authorization: Bearer $(gcloud auth print-access-token)" -H "Content-Type: application/json" -H "X-Goog-User-Project: $P" \
  "https://identitytoolkit.googleapis.com/admin/v2/projects/$P/config?updateMask=signIn.phoneNumber.enabled" \
  -d '{"signIn":{"phoneNumber":{"enabled":true}}}' | grep -o '"phoneNumber": *{[^}]*}' || echo "PHONE_CHECK"
echo "OTP_ALL_DONE"
