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
  await q('CREATE TABLE IF NOT EXISTS users(id SERIAL PRIMARY KEY,name TEXT,phone TEXT UNIQUE,pass TEXT)');
  await q('ALTER TABLE bids ADD COLUMN IF NOT EXISTS uid INT');
}
const norm = p => String(p || '').replace(/\s/g, '').replace(/^\+251/, '0');
const hash = (p, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(p, salt, 32).toString('hex');
async function me(req) {
  const [id, exp, mac] = (/(?:^|; )usr=([^;]+)/.exec(req.headers.cookie || '')?.[1] || '').split('.');
  if (!mac || !(Number(exp) > Date.now()) || !same(mac, sign('usr' + id + '.' + exp))) return null;
  return (await q('SELECT id,name,phone FROM users WHERE id=$1', [id]))[0] || null;
}
function enter(res, id) {
  const exp = Date.now() + 30 * 864e5;
  res.setHeader('Set-Cookie', `usr=${id}.${exp}.${sign('usr' + id + '.' + exp)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000`);
  return res.redirect(303, '/');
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
const page = (title, body, u) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Ethiopic:wght@400;600;800&display=swap" rel="stylesheet">
<style>:root{--bg:#f7faf8;--card:#fff;--ink:#12312c;--brand:#0f5c4e;--gold:#f2b134}
@media(prefers-color-scheme:dark){:root{--bg:#0d1d1a;--card:#152b27;--ink:#e8f3ef;--brand:#1c7a68}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 "Noto Sans Ethiopic",sans-serif}
header{background:var(--brand);padding:14px 5%;display:flex;justify-content:space-between;border-bottom:6px solid var(--gold)}header a{color:#fff;text-decoration:none;margin-left:16px}header b a{margin:0;font-size:1.35rem}
main{max-width:960px;margin:auto;padding:24px 16px}.grid{display:grid;gap:18px;grid-template-columns:repeat(auto-fill,minmax(260px,1fr))}
.card{background:var(--card);border-radius:18px 18px 4px 4px;padding:16px;margin-bottom:14px;overflow-wrap:anywhere}img{width:100%;max-height:360px;object-fit:cover;border-radius:12px}a{color:inherit}
input,textarea{width:100%;font:inherit;padding:10px;margin:4px 0 12px;border:1px solid #8aa;border-radius:8px}
button,.btn{font:inherit;font-weight:600;background:var(--gold);color:#12312c;border:0;border-radius:99px;padding:9px 20px;cursor:pointer;text-decoration:none}.in{display:inline}
header{position:sticky;top:0;z-index:2;flex-wrap:wrap;gap:8px;align-items:center}
.hero{background:linear-gradient(135deg,#0b463b,#14806a);color:#fff;border-radius:28px;padding:44px 28px;margin-bottom:28px;border-bottom:10px solid var(--gold)}
.hero h1{font-size:clamp(2rem,7vw,3.6rem);line-height:1.15;margin:0 0 12px}
.steps{padding-left:22px}.steps li{margin-bottom:8px}
.grid .card{box-shadow:0 10px 24px #0b463b26;display:flex;flex-direction:column}.grid .btn{margin-top:auto;text-align:center}
.hero h1,.hero p,.hero .btn{animation:up .8s both}.hero p{animation-delay:.25s}.hero .btn{display:inline-block;animation-delay:.5s}
@keyframes up{from{opacity:0;transform:translateY(24px)}}
.grid .card{transition:transform .2s;animation:up .6s both}.grid .card:hover{transform:translateY(-6px)}
.time{font-weight:800;font-size:1.15rem;font-variant-numeric:tabular-nums}
.tabs{position:fixed;bottom:0;left:0;right:0;display:flex;justify-content:space-around;background:var(--card);padding:12px;box-shadow:0 -4px 16px #0002}.tabs a{text-decoration:none;font-weight:600}
main{padding-bottom:90px}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
.tag{align-self:flex-start;background:var(--gold);color:#12312c;font-weight:800;border-radius:8px;padding:2px 12px}</style>
<header><b><a href="/">Enat Bid እናት</a></b><nav><a href="/">Draws</a><a href="/my">My bids</a>${u ? `<a href="/logout">Sign out (${h(u.name)})</a>` : '<a href="/login">Sign in</a><a href="/signup">Sign up</a>'}</nav></header><main>${body}<p><small>Enat Bid v3</small></p></main><nav class="tabs"><a href="/">Home</a><a href="/draws">Draws</a><a href="/my">My bids</a><a href="/profile">Profile</a></nav>
<script>(function t(){document.querySelectorAll('[data-end]').forEach(e=>{let s=Math.max(0,(e.dataset.end-Date.now())/1000|0);e.textContent=s?(s/86400|0)+'d '+(s/3600%24|0)+'h '+(s/60%60|0)+'m '+s%60+'s left':'Bidding ended'});setTimeout(t,1000)})()</script>`;
const field = (label, name, extra = '') => `<label>${label}<input name="${name}" ${extra} required></label>`;
const act = (d, id, label) => `<form class="in" method="post"><input type="hidden" name="do" value="${d}"><input type="hidden" name="id" value="${id}"><button>${label}</button></form> `;
const pic = d => d.has ? `<img src="/img/${d.id}" alt="">` : '';
const clock = d => d.closed ? '<p>Closed</p>' : `<p class="time" data-end="${new Date(d.ends).getTime()}">Ends ${when(d.ends)}</p>`;
const card = d => `<div class="card">${pic(d)}<h3>${h(d.title)}</h3><span class="tag">Bid fee ${birr(d.fee)}</span>${clock(d)}<a class="btn" href="/draw/${d.id}">See details</a></div>`;
const grid = (list, empty) => list.length ? `<div class="grid">${list.map(card).join('')}</div>` : `<p>${empty}</p>`;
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
      if (b.title?.trim() && ends > new Date() && fee >= 0) { await q('INSERT INTO draws(title,about,image,fee,ends) VALUES($1,$2,$3,$4,$5)', [b.title.trim(), b.about, img, fee, ends.toISOString()]); msg = 'Posted. <a href="/">See it on the home page</a>'; }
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
    if (post && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return res.status(403).end();
    if (path === ADMIN) { res.setHeader('X-Robots-Tag', 'noindex'); return await admin(req, res, b); }
    let m;
    if ((m = /^\/img\/(\d{1,9})$/.exec(path))) {
      const [d] = await q('SELECT image FROM draws WHERE id=$1', [m[1]]);
      if (!d?.image) return res.status(404).end();
      res.setHeader('Content-Type', 'image/jpeg');
      return res.send(Buffer.from(d.image.split(',')[1], 'base64'));
    }
    const u = await me(req);
    if (path === '/logout') { res.setHeader('Set-Cookie', 'usr=; Path=/; Max-Age=0'); return res.redirect(303, '/'); }
    if (path === '/signup' || path === '/login') {
      const up = path === '/signup';
      let msg = '';
      if (post) {
        const phone = norm(b.phone), pass = String(b.pass || ''), name = String(b.name || '').trim().slice(0, 60);
        if (up) {
          if (!name || !/^0[79]\d{8}$/.test(phone) || pass.length < 8) msg = 'Enter your name, a phone like 09XXXXXXXX and a password of 8 or more characters.';
          else {
            const [row] = await q('INSERT INTO users(name,phone,pass) VALUES($1,$2,$3) ON CONFLICT(phone) DO NOTHING RETURNING id', [name, phone, hash(pass)]);
            if (row) return enter(res, row.id);
            msg = 'That phone already has an account. Sign in instead.';
          }
        } else {
          const [row] = await q('SELECT id,pass FROM users WHERE phone=$1', [phone]);
          if (row && same(hash(pass, row.pass.split(':')[0]), row.pass)) return enter(res, row.id);
          await new Promise(r => setTimeout(r, 1500));
          msg = 'Wrong phone or password.';
        }
      }
      const title = up ? 'Sign up' : 'Sign in';
      return res.send(page(title, `<h1>${title}</h1><p><b>${msg}</b></p><form method="post">${up ? field('Full name', 'name') : ''}${field('Phone', 'phone', 'placeholder="09XXXXXXXX"')}${field('Password', 'pass', 'type="password"')}<button>${title}</button></form>`, u));
    }
    if (path === '/my') {
      if (!u) return res.redirect(303, '/login');
      const mine = await q('SELECT b.amount,b.status,d.title,d.id FROM bids b JOIN draws d ON d.id=b.draw WHERE b.uid=$1 ORDER BY b.at DESC', [u.id]);
      return res.send(page('My bids', `<h1>My bids</h1>${mine.map(x => `<p class="card"><a href="/draw/${x.id}">${h(x.title)}</a>: ${birr(x.amount)} (${x.status})</p>`).join('') || '<p>You have not bid yet.</p>'}`, u));
    }
    if ((m = /^\/draw\/(\d{1,9})$/.exec(path))) {
      const [d] = await q(`SELECT ${COLS} FROM draws WHERE id=$1`, [m[1]]);
      if (!d) return res.status(404).send(page('Not found', '<p>That draw does not exist.</p>'));
      const open = !d.closed && new Date(d.ends) > new Date(), pay = process.env.PAY_TO;
      let msg = '';
      if (post && open && pay && u) {
        const ref = String(b.ref || '').trim().toUpperCase(), amt = Math.round(b.amount * 100);
        if (!(amt >= 1 && amt <= 1e9) || ref.length < 6) msg = 'Check your amount and transaction number.';
        else msg = (await q('INSERT INTO bids(draw,name,phone,amount,ref,uid) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(ref) DO NOTHING RETURNING id', [d.id, u.name, u.phone, amt, ref, u.id])).length ? 'Bid received. It counts after we confirm your payment.' : 'That transaction number is already used.';
      }
      let tail;
      if (d.closed) {
        const [w] = await q('SELECT phone,amount FROM bids WHERE id=$1', [d.winner]);
        tail = w ? `<h2>Winner: ${h(w.phone.slice(0, 4) + '****' + w.phone.slice(-2))} with ${birr(w.amount)}</h2>` : '<h2>Closed with no unique bid.</h2>';
      } else if (!open) tail = '<h2>Bidding has ended. The result is coming.</h2>';
      else if (!pay) tail = '<h2>Bidding opens soon.</h2>';
      else if (!u) tail = '<p class="card"><a class="btn" href="/login">Sign in to bid</a> or <a href="/signup">create an account</a>.</p>';
      else tail = `<p>The lowest amount that only one person bid wins, and the winner then pays that amount. First send the bid fee by Telebirr to <b>${h(pay)}</b>, then fill this in. One payment is one bid.</p><form method="post">${field('Your bid (ETB)', 'amount', 'type="number" step="0.01" min="0.01"')}${field('Telebirr transaction number', 'ref')}<button>Place bid</button></form>`;
      return res.send(page(d.title, `${msg ? `<p class="card"><b>${msg}</b></p>` : ''}<div class="card">${pic(d)}<h1>${h(d.title)}</h1><p>${h(d.about).replace(/&#10;|\n/g, '<br>')}</p><p>Bid fee ${birr(d.fee)}. Ends ${when(d.ends)}.</p>${clock(d)}</div>${tail}`, u));
    }
    if (path === '/profile') {
      if (!u) return res.redirect(303, '/login');
      return res.send(page('Profile', `<h1>Profile</h1><div class="card"><p>${h(u.name)}<br>${h(u.phone)}</p><a class="btn" href="/logout">Sign out</a></div>`, u));
    }
    if (path !== '/' && path !== '/draws') return res.status(404).send(page('Not found', '<p>Page not found.</p>'));
    const all = await q(`SELECT ${COLS} FROM draws ORDER BY closed,ends`);
    if (path === '/draws') return res.send(page('Draws', `<h1>All draws</h1>${grid(all, 'No draws yet.')}`, u));
    const winners = await q('SELECT d.title,b.phone,b.amount FROM draws d JOIN bids b ON b.id=d.winner ORDER BY d.ends DESC LIMIT 5');
    res.send(page('Enat Bid', `<section class="hero"><h1>Bid low. Be the only one.</h1><p>The lowest bid that only one person made wins the prize.</p><a class="btn" href="${u ? '#draws' : '/signup'}">${u ? 'See draws' : 'Create an account'}</a></section>
<h2>How it works</h2><ol class="steps"><li>Create an account and open a draw.</li><li>Pay the bid fee by Telebirr and enter your amount.</li><li>If yours is the lowest amount nobody else chose, you win and pay that amount.</li></ol>
<h2 id="draws">Open draws</h2>${grid(all.filter(d => !d.closed), 'No open draws yet. Please check back soon.')}
<h2>Winners</h2>${winners.map(w => `<p class="card">${h(w.title)}: ${h(w.phone.slice(0, 4) + '****' + w.phone.slice(-2))} won with ${birr(w.amount)}</p>`).join('') || '<p>Winners appear here after a draw closes.</p>'}`, u));
  } catch (e) {
    console.error(e);
    res.status(500).send('Something went wrong. Please try again later.');
  }
};
