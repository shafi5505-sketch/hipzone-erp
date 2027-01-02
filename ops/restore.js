// Restore Firestore from a backup in the private bucket.
// BACKUP = 'latest', a date (2027-01-02) or a file path in the bucket (backups/...json).
// DRY=1 only reports what would change and writes nothing.
// 1) Saves the current data to backups/before-restore-<time>.json. Stops if that fails.
// 2) For every collection in the backup: writes each saved document back and removes documents
//    that were not in the backup. Collections that are not in the backup are left as they are.
const { db, bucket, dec, dumpAll, counts, save } = require('./lib');
async function pick(b) {
  b = (b || 'latest').trim();
  if (b.startsWith('backups/')) return b;
  if (/^\d{4}-\d{2}-\d{2}$/.test(b)) return `backups/daily/${b}.json`;
  const [files] = await bucket.getFiles({ prefix: 'backups/daily/' });
  const n = files.map(f => f.name).filter(n => n.endsWith('.json')).sort().pop();
  if (!n) throw new Error('No daily backups found');
  return n;
}
const DRY = process.env.DRY === '1';
async function put(w, ref, saved) {
  const cur = new Set((await ref.get()).docs.map(d => d.id));
  if (DRY) { const gone = [...cur].filter(id => !saved[id]).length; console.log(ref.path, 'restore', Object.keys(saved).length, 'remove', gone); return gone; }
  for (const [id, v] of Object.entries(saved)) {
    w.set(ref.doc(id), dec(v.data || {}));
    cur.delete(id);
    for (const [sc, sv] of Object.entries(v.sub || {})) await put(w, ref.doc(id).collection(sc), sv);
  }
  for (const id of cur) await db.recursiveDelete(ref.doc(id));
  return cur.size;
}
(async () => {
  const name = await pick(process.env.BACKUP);
  const [ok] = await bucket.file(name).exists();
  if (!ok) throw new Error('Backup not found: ' + name);
  const [buf] = await bucket.file(name).download();
  const bk = JSON.parse(buf.toString());
  console.log('Restoring from', name, JSON.stringify(counts(bk)));
  if (DRY) { let g = 0; for (const [c, docs] of Object.entries(bk)) g += await put(null, db.collection(c), docs); console.log('DRY RUN: nothing changed. Would remove', g, 'documents added after the backup.'); console.log('DRY_DONE'); return; }
  const now = await dumpAll();
  const safe = `backups/before-restore-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  console.log('Current data saved first:', safe, await save(safe, now), 'bytes');
  const w = db.bulkWriter();
  let removed = 0;
  for (const [c, docs] of Object.entries(bk)) removed += await put(w, db.collection(c), docs);
  await w.close();
  const after = {};
  for (const c of await db.listCollections()) after[c.id] = (await c.count().get()).data().count;
  console.log('Removed', removed, 'documents added after the backup');
  console.log('After:', JSON.stringify(after));
  console.log('RESTORE_DONE');
})().catch(e => { console.error(e.message || e); process.exit(1); });
