// Shared helpers for backup and restore. Firestore special values are stored as tagged objects
// so a backup can be written back exactly: {__ts:[seconds,nanos]}, {__geo:[lat,lng]}, {__ref:path}.
const { Firestore, Timestamp, GeoPoint, DocumentReference } = require('@google-cloud/firestore');
const { Storage } = require('@google-cloud/storage');
const db = new Firestore({ projectId: 'hipzone-erp' });
const bucket = new Storage({ projectId: 'hipzone-erp' }).bucket('hipzone-erp.firebasestorage.app');

function enc(v) {
  if (v instanceof Timestamp) return { __ts: [v.seconds, v.nanoseconds] };
  if (v instanceof GeoPoint) return { __geo: [v.latitude, v.longitude] };
  if (v instanceof DocumentReference) return { __ref: v.path };
  if (Array.isArray(v)) return v.map(enc);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)]));
  return v;
}
function dec(v) {
  if (Array.isArray(v)) return v.map(dec);
  if (v && typeof v === 'object') {
    const k = Object.keys(v);
    if (k.length === 1 && k[0] === '__ts') return new Timestamp(v.__ts[0], v.__ts[1]);
    if (k.length === 1 && k[0] === '__geo') return new GeoPoint(v.__geo[0], v.__geo[1]);
    if (k.length === 1 && k[0] === '__ref') return db.doc(v.__ref);
    // Older backups (before tagging) saved Timestamps as {_seconds,_nanoseconds}.
    if (k.length === 2 && '_seconds' in v && '_nanoseconds' in v) return new Timestamp(v._seconds, v._nanoseconds);
    return Object.fromEntries(Object.entries(v).map(([a, x]) => [a, dec(x)]));
  }
  return v;
}
async function dump(col) {
  const out = {};
  for (const d of (await col.get()).docs) {
    out[d.id] = { data: enc(d.data()) };
    for (const s of await d.ref.listCollections()) (out[d.id].sub ||= {})[s.id] = await dump(s);
  }
  return out;
}
async function dumpAll() {
  const all = {};
  for (const c of await db.listCollections()) all[c.id] = await dump(c);
  return all;
}
const counts = all => Object.fromEntries(Object.entries(all).map(([k, v]) => [k, Object.keys(v).length]));
async function save(name, all) {
  const f = bucket.file(name);
  await f.save(JSON.stringify(all), { contentType: 'application/json', resumable: false });
  const [m] = await f.getMetadata();
  if (!(+m.size > 100)) throw new Error('Backup file is empty: ' + name);
  return +m.size;
}
module.exports = { db, bucket, enc, dec, dump, dumpAll, counts, save };
