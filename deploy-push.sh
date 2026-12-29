#!/bin/bash
# Deploys Hipzone ERP push-alert functions and the monthly budget alert. Run in Google Cloud Shell.
set -e
P=hipzone-erp
cd ~ && rm -rf hz-deploy && git clone -q --depth 1 https://github.com/shafi5505-sketch/hipzone-erp.git hz-deploy && cd hz-deploy
gcloud config set project $P -q
echo "== Enabling services (takes a minute)"
gcloud services enable billingbudgets.googleapis.com cloudfunctions.googleapis.com cloudbuild.googleapis.com \
  artifactregistry.googleapis.com run.googleapis.com eventarc.googleapis.com pubsub.googleapis.com \
  cloudscheduler.googleapis.com firebaseextensions.googleapis.com --project $P
echo "== Budget alert"
if gcloud billing budgets list --billing-account=01B3FF-253B7F-D56EA5 --format='value(displayName)' 2>/dev/null | grep -q 'Hipzone ERP monthly'; then
  echo "Budget already exists"
else
  gcloud billing budgets create --billing-account=01B3FF-253B7F-D56EA5 --display-name='Hipzone ERP monthly' \
    --budget-amount=500INR --threshold-rule=percent=0.5 --threshold-rule=percent=0.9 --threshold-rule=percent=1.0 \
    --filter-projects=projects/$P && echo "BUDGET_OK"
fi
echo "== Installing function packages"
(cd functions && npm install --omit=dev --no-audit --no-fund -s)
echo "== Deploying functions"
if ! npx -y firebase-tools@latest deploy --only functions --project $P --non-interactive --force; then
  echo "First deploy failed (new projects often need a minute for permissions). Retrying in 90 s..."
  sleep 90
  npx -y firebase-tools@latest deploy --only functions --project $P --non-interactive --force
fi
echo "ALL_DONE"
