#!/bin/bash
# One-time setup, run in Google Cloud Shell (works from an iPad in Safari).
# Lets GitHub Actions in shafi5505-sketch/hipzone-erp deploy Firebase rules and functions.
# No key file is created: Google only trusts this one repository's main branch.
set -e
P=hipzone-erp; NUM=368232533495; REPO=shafi5505-sketch/hipzone-erp
SA=hz-deployer@$P.iam.gserviceaccount.com
gcloud config set project $P -q >/dev/null
echo "== Turning on the needed Google APIs"
gcloud services enable iamcredentials.googleapis.com sts.googleapis.com iam.googleapis.com cloudresourcemanager.googleapis.com firebaserules.googleapis.com identitytoolkit.googleapis.com -q
echo "== Deploy account"
gcloud iam service-accounts describe $SA >/dev/null 2>&1 || gcloud iam service-accounts create hz-deployer --display-name="GitHub deploy (hipzone-erp)" -q
for R in firebase.admin cloudfunctions.admin run.admin iam.serviceAccountUser artifactregistry.admin cloudbuild.builds.editor eventarc.admin pubsub.admin cloudscheduler.admin serviceusage.serviceUsageConsumer firebaseauth.admin; do
  gcloud projects add-iam-policy-binding $P --member="serviceAccount:$SA" --role="roles/$R" --condition=None -q >/dev/null && echo "  role $R"
done
echo "== Trust GitHub (this repo only)"
gcloud iam workload-identity-pools describe github --location=global >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools create github --location=global --display-name="GitHub" -q
gcloud iam workload-identity-pools providers describe hipzone-erp --location=global --workload-identity-pool=github >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools providers create-oidc hipzone-erp --location=global --workload-identity-pool=github \
    --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
    --attribute-condition="assertion.repository=='$REPO' && assertion.ref=='refs/heads/main'" -q
gcloud iam service-accounts add-iam-policy-binding $SA --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$NUM/locations/global/workloadIdentityPools/github/attribute.repository/$REPO" -q >/dev/null
echo "CI_SETUP_DONE"
