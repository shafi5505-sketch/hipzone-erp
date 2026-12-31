// One-off reset of ERP data before the opening import.
// 1) Saves a full copy of Firestore to the private Storage bucket (backups/).
// 2) Deletes only the collections listed in WIPE. Stops if the backup fails.
// Kept: leads, users, pushTokens, products, quotations, meta (settings, lock date), and every
// collection not listed below (the quotation tool's data included).
// Google Cloud clients read GitHub's keyless (workload identity) login directly.
const { Firestore } = require('@google-cloud/firestore');
const { Storage } = require('@google-cloud/storage');
const db = new Firestore({ projectId: 'hipzone-erp' });
const bucket = new Storage({ projectId: 'hipzone-erp' }).bucket('hipzone-erp.firebasestorage.app');

const WIPE = ['parties', 'projects', 'visits', 'txns', 'tickets', 'portalReq', 'portal', 'portalPhone',
  'docs', 'pos', 'rma', 'punches', 'leaves'];

async function dump(col) {
  const out = {};
  const snap = await col.get();
  for (const d of snap.docs) {
    out[d.id] = { data: d.data() };
    const subs = await d.ref.listCollections();
    for (const s of subs) (out[d.id].sub ||= {})[s.id] = await dump(s);
  }
  return out;
}

(async () => {
  const cols = await db.listCollections();
  const all = {};
  for (const c of cols) all[c.id] = await dump(c);
  const counts = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, Object.keys(v).length]));
  console.log('Before:', JSON.stringify(counts));

  const name = `backups/firestore-before-wipe-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  const file = bucket.file(name);
  await file.save(JSON.stringify(all), { contentType: 'application/json', resumable: false });
  const [meta] = await file.getMetadata();
  if (!(+meta.size > 0)) throw new Error('Backup is empty, nothing deleted');
  console.log('Backup saved:', name, meta.size, 'bytes');

  for (const c of WIPE) {
    if (!all[c]) { console.log('skip', c, '(empty)'); continue; }
    await db.recursiveDelete(db.collection(c));
    console.log('wiped', c, counts[c]);
  }
  // Customer-page uploads only (portal/...). Quotation, product and stock photos are kept.
  const [pf] = await bucket.getFiles({ prefix: 'portal/' });
  await bucket.deleteFiles({ prefix: 'portal/', force: true });
  console.log('deleted customer-page files:', pf.length);

  const after = {};
  for (const c of await db.listCollections()) after[c.id] = (await c.count().get()).data().count;
  console.log('After:', JSON.stringify(after));
  console.log('WIPE_DONE');
})().catch(e => { console.error(e); process.exit(1); });
