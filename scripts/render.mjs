#!/usr/bin/env node
// Render API helper for the Study Portal service.
// Needs env: RENDER_API_KEY (Freebuff project secret).
// Optional env: RENDER_SERVICE_ID (defaults to finding the service named "studyportal").
//
// Usage:
//   node scripts/render.mjs services
//   node scripts/render.mjs status
//   node scripts/render.mjs deploy [--commit <sha>] [--clear-cache] [--wait]

const API = 'https://api.render.com/v1';
const KEY = process.env.RENDER_API_KEY;
const SERVICE_NAME = 'studyportal';
const SERVICE_HOST = 'studyportal-78tv.onrender.com';

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

function requireKey() {
  if (!KEY) {
    fail(
      'Missing RENDER_API_KEY.\n' +
        'Create an API key in Render: Dashboard -> Account Settings -> API Keys.\n' +
        'Then save it in Freebuff -> Settings -> Project settings -> Secrets as RENDER_API_KEY.'
    );
  }
}

async function api(path, opts = {}) {
  const res = await fetch(API + path, {
    ...opts,
    headers: {
      Authorization: `Bearer ${KEY}`,
      Accept: 'application/json',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.headers || {}),
    },
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const msg = (data && data.message) || (typeof data === 'string' ? data : JSON.stringify(data));
    throw new Error(`Render API ${res.status}: ${msg}`);
  }
  return data;
}

function items(list) {
  return (Array.isArray(list) ? list : []).map((x) => x.service || x.deploy || x);
}

async function listServices() {
  const rows = items(await api('/services?limit=100'));
  return rows;
}

async function resolveServiceId() {
  if (process.env.RENDER_SERVICE_ID) return process.env.RENDER_SERVICE_ID;
  const rows = await listServices();
  const match =
    rows.find((s) => (s.name || '').toLowerCase() === SERVICE_NAME) ||
    rows.find((s) => JSON.stringify(s.serviceDetails || {}).includes(SERVICE_HOST));
  if (!match) {
    console.error(`Service "${SERVICE_NAME}" not found. Services in this workspace:`);
    for (const s of rows) console.log(`- ${s.name} (${s.id}) [${s.type || 'unknown'}]`);
    process.exit(1);
  }
  return match.id;
}

async function latestDeploy(serviceId) {
  const rows = items(await api(`/services/${serviceId}/deploys?limit=1`));
  return rows[0] || null;
}

function printDeploy(d) {
  if (!d) {
    console.log('No deploys found.');
    return;
  }
  const commit = d.commit || {};
  console.log(`Deploy:  ${d.id}`);
  console.log(`Status:  ${d.status}`);
  if (commit.id) console.log(`Commit:  ${commit.id.slice(0, 7)} ${commit.message ? '- ' + commit.message.split('\n')[0] : ''}`);
  if (d.createdAt) console.log(`Started: ${d.createdAt}`);
  if (d.finishedAt) console.log(`Ended:   ${d.finishedAt}`);
  if (d.triggeredBy) console.log(`By:      ${d.triggeredBy}`);
}

const [cmd, ...rest] = process.argv.slice(2);

try {
  if (!cmd || cmd === 'help' || cmd === '--help') {
    console.log('Usage: node scripts/render.mjs <services|status|deploy> [options]');
    process.exit(0);
  }

  requireKey();

  if (cmd === 'services') {
    const rows = await listServices();
    for (const s of rows) {
      console.log(`${s.name}\t${s.id}\t${s.type || ''}\t${(s.serviceDetails && s.serviceDetails.url) || ''}`);
    }
    if (!rows.length) console.log('No services found in this workspace.');
    process.exit(0);
  }

  const serviceId = await resolveServiceId();

  if (cmd === 'status') {
    const d = await latestDeploy(serviceId);
    printDeploy(d);
    process.exit(0);
  }

  if (cmd === 'deploy') {
    const body = {};
    const commitIdx = rest.indexOf('--commit');
    if (commitIdx >= 0 && rest[commitIdx + 1]) body.commitId = rest[commitIdx + 1];
    if (rest.includes('--clear-cache')) body.clearCache = 'clear';
    const created = await api(`/services/${serviceId}/deploys`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    const deploy = created.deploy || created;
    console.log('Deploy triggered:');
    printDeploy(deploy);

    if (rest.includes('--wait') && deploy.id) {
      const terminal = new Set(['live', 'build_failed', 'update_failed', 'canceled', 'deactivated']);
      let last = '';
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 10000));
        const res = await api(`/services/${serviceId}/deploys/${deploy.id}`);
        const d = res.deploy || res;
        if (d.status !== last) {
          console.log(`${new Date().toISOString()}  ${d.status}`);
          last = d.status;
        }
        if (terminal.has(d.status)) {
          printDeploy(d);
          process.exit(d.status === 'live' ? 0 : 2);
        }
      }
      console.log('Timed out waiting for the deploy. Run "status" to check later.');
      process.exit(3);
    }
    process.exit(0);
  }

  fail(`Unknown command: ${cmd}`);
} catch (e) {
  fail(e.message || String(e));
}
