const { neon } = require('@neondatabase/serverless');
const crypto = require('crypto');
const ADMIN = '/enat-room-7q4x', USER = 'enat@etbid';
process.env.DATABASE_URL ||= process.env.POSTGRES_URL || process.env.STORAGE_URL || process.env.STORAGE_DATABASE_URL;
let sql, ready;
const q = (t, a = []) => sql.query(t, a);
async function init() {
  sql = neon(process.env.DATABASE_URL);
  await q('CREATE TABLE IF NOT EXISTS draws(id SERIAL PRIMARY KEY,title TEXT,about TEXT,image TEXT,fee INT,ends TIMESTAMPTZ,closed BOOL DEFAULT false,winner INT)');
  await q("CREATE TABLE IF NOT EXISTS bids(id SERIAL PRIMARY KEY,draw INT,name TEXT,phone TEXT,amount INT,ref TEXT UNIQUE,status TEXT DEFAULT 'pending',at TIMESTAMPTZ DEFAULT now())");
}
const h = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const birr = c => (c / 100).toFixed(2) + ' ETB';
const when = d => new Date(d).toLocaleString('en-GB', { timeZone: 'Africa/Addis_Ababa', dateStyle: 'medium', timeStyle: 'short' });
const sign = v => crypto.createHmac('sha256', process.env.ADMIN_PASS + process.env.DATABASE_URL).update(v).digest('hex');
const same = (a, b) => crypto.timingSafeEqual(Buffer.from(sign(a)), Buffer.from(sign(b)));
function isAdmin(req) {
  const [exp, mac] = (/(?:^|; )adm=([^;]+)/.exec(req.headers.cookie || '')?.[1] || '').split('.');
  return !!mac && Number(exp) > Date.now() && same(mac, sign(exp));
}
const page = (title, body) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Ethiopic:wght@400;600;800&display=swap" rel="stylesheet">
<style>:root{--bg:#f7faf8;--card:#fff;--ink:#12312c;--brand:#0f5c4e;--gold:#f2b134}
@media(prefers-color-scheme:dark){:root{--bg:#0d1d1a;--card:#152b27;--ink:#e8f3ef;--brand:#1c7a68}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 "Noto Sans Ethiopic",sans-serif}
header{background:var(--brand);padding:14px 5%;display:flex;justify-content:space-between;border-bottom:6px solid var(--gold)}header a{color:#fff;text-decoration:none;margin-left:16px}header b a{margin:0;font-size:1.35rem}
main{max-width:960px;margin:auto;padding:24px 16px}.grid{display:grid;gap:18px;grid-template-columns:repeat(auto-fill,minmax(260px,1fr))}
.card{background:var(--card);border-radius:18px 18px 4px 4px;padding:16px;margin-bottom:14px;overflow-wrap:anywhere}img{width:100%;max-height:360px;object-fit:cover;border-radius:12px}a{color:inherit}
input,textarea{width:100%;font:inherit;padding:10px;margin:4px 0 12px;border:1px solid #8aa;border-radius:8px}
button,.btn{font:inherit;font-weight:600;background:var(--gold);color:#12312c;border:0;border-radius:99px;padding:9px 20px;cursor:pointer;text-decoration:none}.in{display:inline}</style>
<header><b><a href="/">Enat Bid እናት</a></b><nav><a href="/">Draws</a><a href="/my">My bids</a></nav></header><main>${body}</main>`;
const field = (label, name, extra = '') => `<label>${label}<input name="${name}" ${extra} required></label>`;
const act = (d, id, label) => `<form class="in" method="post"><input type="hidden" name="do" value="${d}"><input type="hidden" name="id" value="${id}"><button>${label}</button></form> `;
const pic = d => d.has ? `<img src="/img/${d.id}" alt="">` : '';
const COLS = 'id,title,about,fee,ends,closed,winner,image IS NOT NULL AS has';

async function admin(req, res, b) {
  const post = req.method === 'POST';
  if (post && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return res.status(403).end();
  let msg = '';
  if (post && b.do === 'login') {
    if ((process.env.ADMIN_PASS || '').length >= 10 && b.user === USER && same(String(b.pass), process.env.ADMIN_PASS)) {
      const exp = String(Date.now() + 8 * 3600e3);
      res.setHeader('Set-Cookie', `adm=${exp}.${sign(exp)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800`);
      return res.redirect(303, ADMIN);
    }
    await new Promise(r => setTimeout(r, 2000));
    msg = 'Wrong login. ADMIN_PASS needs 10 or more characters.';
  }
  if (!isAdmin(req)) return res.send(page('Sign in', `<p>${msg}</p><form method="post"><input type="hidden" name="do" value="login">${field('User', 'user')}${field('Password', 'pass', 'type="password"')}<button>Sign in</button></form>`));
  const id = parseInt(b.id) || 0;
  if (post) {
    if (b.do === 'out') { res.setHeader('Set-Cookie', 'adm=; Path=/; Max-Age=0'); return res.redirect(303, ADMIN); }
    if (b.do === 'add') {
      const ends = new Date(b.ends + '+03:00'), fee = Math.round(b.fee * 100);
      const img = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.image) ? b.image : null;
      if (b.title?.trim() && ends > new Date() && fee >= 0) { await q('INSERT INTO draws(title,about,image,fee,ends) VALUES($1,$2,$3,$4,$5)', [b.title.trim(), b.about, img, fee, ends.toISOString()]); msg = 'Posted.'; }
      else msg = 'Add a title, a fee and a future end time.';
    }
    if (b.do === 'ok' || b.do === 'no') await q('UPDATE bids SET status=$1 WHERE id=$2 AND draw IN(SELECT id FROM draws WHERE NOT closed)', [b.do === 'ok' ? 'approved' : 'rejected', id]);
    if (b.do === 'delete' && !(await q('DELETE FROM draws WHERE id=$1 AND NOT EXISTS(SELECT 1 FROM bids WHERE draw=$1) RETURNING id', [id])).length) msg = 'This draw has bids, so it cannot be deleted.';
    if (b.do === 'close' && !(await q("UPDATE draws SET closed=true,winner=(SELECT MIN(id) FROM bids WHERE draw=$1 AND status='approved' GROUP BY amount HAVING COUNT(*)=1 ORDER BY amount LIMIT 1) WHERE id=$1 AND ends<=now() AND NOT EXISTS(SELECT 1 FROM bids WHERE draw=$1 AND status='pending') RETURNING id", [id])).length) msg = 'Wait for the end time and check all pending payments first.';
  }
  const pending = await q("SELECT b.*,d.title FROM bids b JOIN draws d ON d.id=b.draw WHERE status='pending' ORDER BY at");
  const draws = await q('SELECT d.*,w.name AS wname,w.phone AS wphone FROM (SELECT id,title,closed,winner FROM draws) d LEFT JOIN bids w ON w.id=d.winner ORDER BY d.id DESC');
  res.send(page('Admin', `${act('out', 0, 'Sign out')}<p><b>${msg}</b></p><h2>New post</h2><form method="post"><input type="hidden" name="do" value="add"><input type="hidden" name="image">${field('Title', 'title')}<label>Description<textarea name="about"></textarea></label><label>Photo<input type="file" id="f" accept="image/*"></label>${field('Bid fee (ETB)', 'fee', 'type="number" step="0.01" min="0"')}${field('Ends (Ethiopia time)', 'ends', 'type="datetime-local"')}<button id="pub">Publish</button></form>
<h2>Payments to check</h2>${pending.map(p => `<div class="card">${h(`${p.title} | ${p.name} | ${p.phone} | ref ${p.ref}`)} | ${birr(p.amount)}<br>${act('ok', p.id, 'Approve')}${act('no', p.id, 'Reject')}</div>`).join('')}
<h2>Posts</h2>${draws.map(d => `<div class="card">${h(d.title)}${d.closed ? ' (closed) ' + h(d.wname ? `Winner: ${d.wname} ${d.wphone}` : 'No winner') : '<br>' + act('close', d.id, 'Close and pick winner') + act('delete', d.id, 'Delete')}</div>`).join('')}
<script>f.onchange=async()=>{if(!f.files[0])return;pub.disabled=true;try{const i=await createImageBitmap(f.files[0]),s=Math.min(1,1000/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=i.width*s;c.height=i.height*s;c.getContext('2d').drawImage(i,0,0,c.width,c.height);document.querySelector('[name=image]').value=c.toDataURL('image/jpeg',.8)}catch(e){alert('Use a JPG or PNG photo.')}pub.disabled=false}</script>`));
}

module.exports = async (req, res) => {
  try {
    await (ready ||= init().catch(e => { ready = null; throw e; }));
    const path = req.url.split('?')[0], b = req.body || {}, post = req.method === 'POST';
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (path === ADMIN) { res.setHeader('X-Robots-Tag', 'noindex'); return await admin(req, res, b); }
    let m;
    if ((m = /^\/img\/(\d{1,9})$/.exec(path))) {
      const [d] = await q('SELECT image FROM draws WHERE id=$1', [m[1]]);
      if (!d?.image) return res.status(404).end();
      res.setHeader('Content-Type', 'image/jpeg');
      return res.send(Buffer.from(d.image.split(',')[1], 'base64'));
    }
    if (path === '/my') {
      let out = '';
      if (post) {
        const found = await q('SELECT b.amount,b.status,d.title FROM bids b JOIN draws d ON d.id=b.draw WHERE phone=$1 AND EXISTS(SELECT 1 FROM bids WHERE phone=$1 AND ref=$2) ORDER BY at DESC', [String(b.phone).trim(), String(b.ref).trim().toUpperCase()]);
        out = found.length ? found.map(x => `<p class="card">${h(x.title)}: ${birr(x.amount)} (${x.status})</p>`).join('') : '<p>No match. Check both numbers.</p>';
      }
      return res.send(page('My bids', `<h1>My bids</h1><form method="post">${field('Phone used to bid', 'phone')}${field('One of your transaction numbers', 'ref')}<button>Show my bids</button></form>${out}`));
    }
    if ((m = /^\/draw\/(\d{1,9})$/.exec(path))) {
      const [d] = await q(`SELECT ${COLS} FROM draws WHERE id=$1`, [m[1]]);
      if (!d) return res.status(404).send(page('Not found', '<p>That draw does not exist.</p>'));
      const open = !d.closed && new Date(d.ends) > new Date(), pay = process.env.PAY_TO;
      let msg = '';
      if (post && open && pay) {
        const name = String(b.name || '').trim(), phone = String(b.phone || '').trim(), ref = String(b.ref || '').trim().toUpperCase(), amt = Math.round(b.amount * 100);
        if (!name || !/^(\+251|0)[79]\d{8}$/.test(phone) || !(amt >= 1 && amt <= 1e9) || ref.length < 6) msg = 'Check your name, phone, amount and transaction number.';
        else msg = (await q('INSERT INTO bids(draw,name,phone,amount,ref) VALUES($1,$2,$3,$4,$5) ON CONFLICT(ref) DO NOTHING RETURNING id', [d.id, name, phone, amt, ref])).length ? 'Bid received. It counts after we confirm your payment.' : 'That transaction number is already used.';
      }
      let tail;
      if (d.closed) {
        const [w] = await q('SELECT phone,amount FROM bids WHERE id=$1', [d.winner]);
        tail = w ? `<h2>Winner: ${h(w.phone.slice(0, 4) + '****' + w.phone.slice(-2))} with ${birr(w.amount)}</h2>` : '<h2>Closed with no unique bid.</h2>';
      } else if (!open) tail = '<h2>Bidding has ended. The result is coming.</h2>';
      else if (!pay) tail = '<h2>Bidding opens soon.</h2>';
      else tail = `<p>The lowest amount that only one person bid wins, and the winner then pays that amount. First send the bid fee by Telebirr to <b>${h(pay)}</b>, then fill this in. One payment is one bid.</p><form method="post">${field('Full name', 'name')}${field('Phone', 'phone', 'placeholder="09XXXXXXXX"')}${field('Your bid (ETB)', 'amount', 'type="number" step="0.01" min="0.01"')}${field('Telebirr transaction number', 'ref')}<button>Place bid</button></form>`;
      return res.send(page(d.title, `${msg ? `<p class="card"><b>${msg}</b></p>` : ''}<div class="card">${pic(d)}<h1>${h(d.title)}</h1><p>${h(d.about).replace(/&#10;|\n/g, '<br>')}</p><p>Bid fee ${birr(d.fee)}. Ends ${when(d.ends)}.</p></div>${tail}`));
    }
    if (path !== '/') return res.status(404).send(page('Not found', '<p>Page not found.</p>'));
    const all = await q(`SELECT ${COLS} FROM draws ORDER BY closed,ends`);
    res.send(page('Enat Bid', `<h1>Bid low. Be the only one.</h1><div class="grid">${all.map(d => `<div class="card">${pic(d)}<h2>${h(d.title)}</h2><p>${d.closed ? 'Closed' : 'Ends ' + when(d.ends)}</p><a class="btn" href="/draw/${d.id}">View draw</a></div>`).join('')}</div>${all.length ? '' : '<p>No draws yet. Please check back soon.</p>'}`));
  } catch (e) {
    console.error(e);
    res.status(500).send('Error: ' + String(e.message).replace(/postgres(ql)?:\/\/[^\s"']+/g, '***'));
  }
};
