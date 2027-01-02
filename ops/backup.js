// Daily backup: full Firestore copy to backups/daily/YYYY-MM-DD.json in the private bucket.
// Keeps the last 30 daily files. Prints counts only (the repo and its logs are public).
const { bucket, dumpAll, counts, save } = require('./lib');
const KEEP = 30;
(async () => {
  const all = await dumpAll();
  const day = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); // IST date
  const name = `backups/daily/${day}.json`;
  const size = await save(name, all);
  console.log('Saved', name, size, 'bytes', JSON.stringify(counts(all)));
  const [files] = await bucket.getFiles({ prefix: 'backups/daily/' });
  const old = files.map(f => f.name).filter(n => /\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().slice(0, -KEEP);
  for (const n of old) { await bucket.file(n).delete(); console.log('removed old', n); }
  console.log('BACKUP_DONE');
})().catch(e => { console.error(e.message || e); process.exit(1); });
