/* Hipzone ERP push notifications. Region matches Firestore (asia-south1). */
const { onDocumentCreated, onDocumentUpdated } = require('firebase-functions/v2/firestore');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { setGlobalOptions, logger } = require('firebase-functions/v2');
const admin = require('firebase-admin');

admin.initializeApp();
setGlobalOptions({ region: 'asia-south1', maxInstances: 3 });
const db = admin.firestore();
const APP = 'https://erp.hipzoneautomation.com/';

async function staff() {
  const sn = await db.collection('users').get();
  return sn.docs.map(d => ({ email: d.id, ...d.data() })).filter(u => u.active !== false && u.role !== 'external');
}
const managers = list => list.filter(u => u.role === 'admin' || u.role === 'manager').map(u => u.email);
// Managers plus whoever has the Scheduler / tech support tick (new tickets and site visit requests)
const schedulers = list => [...new Set([...managers(list), ...list.filter(u => u.sched === true && u.role !== 'external').map(u => u.email)])];

// Send one notification to every phone/browser registered for these people.
async function notify(emails, title, body, hash) {
  emails = [...new Set((emails || []).filter(Boolean).map(e => String(e).toLowerCase()))];
  if (!emails.length) return;
  const tokens = [];
  for (let i = 0; i < emails.length; i += 30) {
    const sn = await db.collection('pushTokens').where('email', 'in', emails.slice(i, i + 30)).get();
    sn.forEach(d => tokens.push(d.id));
  }
  if (!tokens.length) { logger.info('No devices for', emails); return; }
  const res = await admin.messaging().sendEachForMulticast({
    tokens,
    android: { priority: 'high' },
    notification: { title, body: String(body || '').slice(0, 240) },
    webpush: {
      headers: { Urgency: 'high', TTL: '86400' },
      notification: { icon: APP + 'icon-192.png', badge: APP + 'icon-192.png', requireInteraction: true, tag: hash || 'hipzone', renotify: true },
      fcmOptions: { link: APP + (hash ? '#' + hash : '') },
    },
  });
  // Remove tokens of phones that uninstalled or turned notifications off
  const dead = [];
  res.responses.forEach((r, i) => {
    const c = r.error && r.error.code;
    if (c === 'messaging/registration-token-not-registered' || c === 'messaging/invalid-registration-token' || c === 'messaging/invalid-argument') dead.push(tokens[i]);
  });
  await Promise.all(dead.map(t => db.collection('pushTokens').doc(t).delete().catch(() => {})));
  logger.info(`Sent "${title}" to ${res.successCount}/${tokens.length} devices`);
}

const jobText = v => [v.title || v.purpose || 'Job', v.custName, [v.date, v.time].filter(Boolean).join(' ')].filter(Boolean).join(' · ');

// New job: tell the people assigned (not the person who made it)
exports.jobAssigned = onDocumentCreated('visits/{id}', async e => {
  const v = e.data && e.data.data(); if (!v) return;
  if (v.status === 'request') {
    const list = await staff();
    await notify(schedulers(list).filter(x => x !== v.by), 'Site visit to assign', [v.custName, v.date, v.site].filter(Boolean).join(' · '), 'jobs');
    return;
  }
  const who = (v.who || []).filter(x => x !== v.by);
  await notify(who, 'New job for you', jobText(v), 'job=' + e.params.id);
});

// Job changed: tell people newly added, and tell the creator when it is declined
exports.jobChanged = onDocumentUpdated('visits/{id}', async e => {
  const b = e.data.before.data() || {}, a = e.data.after.data() || {};
  const added = (a.who || []).filter(x => !(b.who || []).includes(x));
  if (added.length) await notify(added, 'New job for you', jobText(a), 'job=' + e.params.id);
  if (b.status !== a.status && a.status === 'declined' && a.by) {
    await notify([a.by], 'Job declined', jobText(a), 'job=' + e.params.id);
  }
  if (b.date && a.date && b.date !== a.date) {
    await notify((a.who || []).filter(x => !added.includes(x)), 'Job moved to ' + a.date, jobText(a), 'job=' + e.params.id);
  }
});

// New support ticket: managers
exports.ticketCreated = onDocumentCreated('tickets/{id}', async e => {
  const t = e.data && e.data.data(); if (!t) return;
  const list = await staff();
  await notify(schedulers(list).filter(x => x !== t.by), 'New ticket ' + (t.no || ''), [t.custName || t.name, t.issue || t.title || t.text].filter(Boolean).join(' · '), 'ticket=' + e.params.id);
});

// Customer page: complaints, and low ratings
exports.customerMessage = onDocumentCreated('portalReq/{id}', async e => {
  const r = e.data && e.data.data(); if (!r) return;
  if (r.kind === 'rating' && +r.stars > 3) return;
  const list = await staff();
  const title = r.kind === 'complaint' ? 'Customer complaint' : `Low rating: ${r.stars}★`;
  await notify(managers(list), title, r.text || r.comment || '', 'today');
});

// Leave request: managers
exports.leaveRequested = onDocumentCreated('leaves/{id}', async e => {
  const l = e.data && e.data.data(); if (!l || l.status !== 'Pending') return;
  const list = await staff();
  const name = (list.find(u => u.email === l.email) || {}).name || l.email;
  await notify(managers(list), 'Leave request', `${name}: ${l.from}${l.to && l.to !== l.from ? ' to ' + l.to : ''}`, 'leave');
});

// Leave approved or rejected: tell the person
exports.leaveDecided = onDocumentUpdated('leaves/{id}', async e => {
  const b = e.data.before.data() || {}, a = e.data.after.data() || {};
  if (b.status === a.status || !['Approved', 'Rejected'].includes(a.status)) return;
  await notify([a.email], 'Leave ' + a.status.toLowerCase(), `${a.from}${a.to && a.to !== a.from ? ' to ' + a.to : ''}`, 'leave');
});

// 6 pm every day: technicians with no job tomorrow (Sunday skipped) -> managers
exports.noJobTomorrow = onSchedule({ schedule: '0 18 * * *', timeZone: 'Asia/Kolkata' }, async () => {
  const ist = new Date(Date.now() + 5.5 * 3600e3);
  const d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + 1));
  if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
  const day = d.toISOString().slice(0, 10);
  const list = await staff();
  const techs = list.filter(u => u.role === 'technician');
  if (!techs.length) return;
  const [jobs, leaves] = await Promise.all([
    db.collection('visits').where('date', '==', day).get(),
    db.collection('leaves').where('status', '==', 'Approved').get(),
  ]);
  const open = ['planned', 'accepted', 'started', 'paused'];
  const busy = new Set();
  jobs.forEach(j => { const v = j.data(); if (open.includes(v.status)) (v.who || []).forEach(x => busy.add(x)); });
  const away = new Set();
  leaves.forEach(l => { const x = l.data(); if (x.from <= day && x.to >= day) away.add(x.email); });
  const idle = techs.filter(u => !busy.has(u.email) && !away.has(u.email));
  if (!idle.length) return;
  await notify(managers(list), `No job yet for ${day}`, idle.map(u => u.name || u.email).join(', '), 'today');
});
