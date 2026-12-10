const express = require('express');
const fs = require('fs');
const path = require('path');
const https = require('https');
const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const DB_FILE = path.join(__dirname, 'wifi_db.json');
const ADMIN_PASS = process.env.ADMIN_PASS || 'password123400';
const BOT_TOKEN = process.env.BOT_TOKEN || '';
const CHAT_ID = process.env.CHAT_ID || '';

function loadDB() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({
      settings: {
        ssid: 'Home WiFi',
        bkash: '01845374511',
        nagad: '01845374511',
        whatsapp: '8801845374511',
        freeMins: 10,
        packages: [
          { id: '1', name: '১ দিন আনলিমিটেড', price: 10, days: 1, speed: 'Unlimited' },
          { id: '7', name: '৭ দিন আনলিমিটেড', price: 40, days: 7, speed: '5 Mbps' },
          { id: '15', name: '১৫ দিন আনলিমিটেড', price: 60, days: 15, speed: '5 Mbps' },
          { id: '30', name: '৩০ দিন আনলিমিটেড', price: 100, days: 30, speed: '10 Mbps' }
        ]
      },
      users: {},
      requests: [],
      banned: [],
      freeUsed: [],
      income: { today: 0, total: 0 }
    }));
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}
const saveDB = (db) => fs.writeFileSync(DB_FILE, JSON.stringify(db));

function sendTG(text, buttons) {
  if (!BOT_TOKEN || !CHAT_ID) return;
  const payload = JSON.stringify({
    chat_id: CHAT_ID,
    text: text,
    parse_mode: 'HTML',
    reply_markup: buttons ? { inline_keyboard: buttons } : undefined
  });
  const req = https.request({
    hostname: 'api.telegram.org',
    path: '/bot' + BOT_TOKEN + '/sendMessage',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
  });
  req.on('error', () => {});
  req.write(payload);
  req.end();
}

// কাস্টমার হোমপেজ (ক্যাপটিভ পোর্টাল)
app.get('/', (req, res) => {
  const db = loadDB();
  const s = db.settings;
  const mac = (req.query.mac || 'Not Detected').toLowerCase();
  const now = Date.now();
  const activeUser = db.users[mac] && db.users[mac].expiresAt > now ? db.users[mac] : null;
  const isBanned = db.banned.includes(mac);
  const freeUsed = db.freeUsed.includes(mac);

  if (isBanned) return res.send('<body style="background:#281A59;color:#fff;font-family:sans-serif;text-align:center;padding:50px"><h2>🚫 আপনার ডিভাইসটি ব্লক করা হয়েছে</h2></body>');

  const pkgHtml = s.packages.map(p =>
    '<div class="pkg"><div class="pl"><div class="tk">৳' + p.price + '</div><div class="on">মাত্র</div></div>' +
    '<div class="pr"><div><b>' + p.name + '</b><br><small>' + p.days + ' দিন • ' + p.speed + '</small></div>' +
    '<button class="bb" onclick="openPay(\'' + p.id + '\',\'' + p.name + '\',' + p.price + ')">কিনুন</button></div></div>'
  ).join('');

  res.send([
    '<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + s.ssid + '</title>',
    '<style>*{box-sizing:border-box}body{margin:0;background:#f3f4f6;font-family:sans-serif;color:#1e1b4b;padding-bottom:30px}',
    '.top{background:#FFE600;padding:15px;text-align:center;font-size:22px;font-weight:900;color:#F5006E;border-bottom:3px solid #F5006E}',
    '.wrap{max-width:420px;margin:15px auto;padding:0 14px}',
    '.card{background:#281A59;color:#fff;border-radius:22px;padding:20px;text-align:center;margin-bottom:14px}',
    '.free{background:#fff;border:2px solid #F5006E;border-radius:18px;padding:12px 15px;display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;cursor:pointer}',
    '.pkg{display:flex;border-radius:18px;overflow:hidden;margin-bottom:10px;background:#F5006E;box-shadow:0 4px 12px rgba(0,0,0,.1)}',
    '.pl{width:34%;background:#FFE600;padding:14px 6px;text-align:center;display:flex;flex-direction:column;justify-content:center}',
    '.tk{font-size:24px;font-weight:900;color:#F5006E}.on{font-size:12px;font-weight:800;color:#281A59}',
    '.pr{width:66%;padding:12px;color:#fff;display:flex;justify-content:space-between;align-items:center}',
    '.bb{background:#FFE600;color:#281A59;border:0;padding:7px 16px;border-radius:20px;font-weight:800;cursor:pointer}',
    '.modal{display:none;position:fixed;inset:0;background:rgba(0,0,0,.75);align-items:center;justify-content:center;padding:15px}',
    '.mbox{background:#fff;border-radius:20px;padding:20px;width:100%;max-width:380px}',
    'input,select{width:100%;padding:11px;margin:6px 0;border-radius:10px;border:1.5px solid #cbd5e1;font-size:15px}',
    '.sub{width:100%;padding:12px;background:#281A59;color:#FFE600;border:0;border-radius:12px;font-weight:800;font-size:16px;margin-top:8px}</style></head><body>',
    '<div class="top">📶 ' + s.ssid + '</div><div class="wrap">',
    activeUser ? '<div style="background:#ecfdf5;border:2px solid #10b981;padding:15px;border-radius:16px;text-align:center;margin-bottom:14px;color:#065f46"><b>✅ ইন্টারনেট সচল আছে</b><br>বাকি সময়: ' + Math.ceil((activeUser.expiresAt - now) / 60000) + ' মিনিট</div>' : '',
    '<div class="card"><h3 style="margin:0 0 6px">স্বাগতম!</h3><p style="margin:0 0 12px;font-size:13px;color:#cbd5e1">ডিভাইস MAC: ' + mac + '</p>',
    '<a href="https://wa.me/' + s.whatsapp + '" style="display:inline-block;background:#25D366;color:#fff;padding:9px 18px;border-radius:20px;text-decoration:none;font-weight:bold">💬 WhatsApp সাপোর্ট</a></div>',
    (!freeUsed && !activeUser && s.freeMins > 0) ? '<div class="free" onclick="getFree()"><div><b>🎁 ' + s.freeMins + ' মিনিট ফ্রি ওয়াইফাই</b><br><small>ক্লিক করে ফ্রি চালান</small></div><span style="background:#FFE600;padding:6px 12px;border-radius:50%;font-weight:900">&gt;</span></div>' : '',
    '<h3 style="color:#281A59">ইন্টারনেট প্যাকেজসমূহ</h3>' + pkgHtml + '</div>',
    '<div class="modal" id="pm"><div class="mbox"><h3 id="pt" style="margin-top:0">পেমেন্ট করুন</h3>',
    '<p style="font-size:13px">বিকাশ: <b>' + s.bkash + '</b> | নগদ: <b>' + s.nagad + '</b> (Send Money)</p>',
    '<select id="mth"><option value="bKash">bKash</option><option value="Nagad">Nagad</option></select>',
    '<input id="ph" placeholder="যে নাম্বার থেকে টাকা পাঠিয়েছেন">',
    '<input id="uid" placeholder="আপনার নাম">',
    '<input id="trx" placeholder="Transaction ID (TrxID)">',
    '<button class="sub" onclick="sendPay()">সাবমিট করুন</button>',
    '<button onclick="document.getElementById(\'pm\').style.display=\'none\'" style="width:100%;margin-top:8px;padding:8px;border:0;background:#eee;border-radius:10px">বন্ধ করুন</button></div></div>',
    '<script>const MAC="' + mac + '";let PID="";function openPay(id,nm,pr){PID=id;document.getElementById("pt").innerText=nm+" (৳"+pr+")";document.getElementById("pm").style.display="flex"}',
    'async function getFree(){const r=await fetch("/api/free",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({mac:MAC})});const d=await r.json();alert(d.msg||d.error);location.reload()}',
    'async function sendPay(){const body={mac:MAC,pid:PID,method:document.getElementById("mth").value,phone:document.getElementById("ph").value,name:document.getElementById("uid").value,trx:document.getElementById("trx").value};const r=await fetch("/api/pay",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const d=await r.json();alert(d.msg||d.error);if(r.ok)location.reload()}</script></body></html>'
  ].join(''));
});
// অ্যাডমিন প্যানেল (/admin)
app.get('/admin', (req, res) => {
  res.send([
    '<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WiFi Admin Panel</title>',
    '<style>*{box-sizing:border-box}body{margin:0;background:#f3f4f6;font-family:sans-serif;color:#1e1b4b;padding-bottom:40px}',
    '.hdr{background:#FFE600;padding:15px;border-bottom:3px solid #F5006E;font-weight:900;font-size:20px;color:#F5006E;text-align:center}',
    '.wrap{max-width:600px;margin:15px auto;padding:0 14px}.card{background:#fff;border-radius:18px;padding:15px;margin-bottom:14px;box-shadow:0 3px 10px rgba(0,0,0,.05)}',
    '.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px}.box{background:#281A59;color:#fff;padding:15px;border-radius:16px}.box b{display:block;font-size:24px;color:#FFE600}',
    'input,button{width:100%;padding:11px;margin:5px 0;border-radius:10px;border:1.5px solid #cbd5e1;font-size:14px}',
    'button{background:#281A59;color:#FFE600;border:0;font-weight:800;cursor:pointer}.ok{background:#10b981;color:#fff}.bad{background:#F5006E;color:#fff}',
    'code{display:block;background:#1e1b4b;color:#FFE600;padding:10px;border-radius:10px;font-size:12px;word-break:break-all;margin:8px 0}</style></head><body>',
    '<div class="hdr">📶 Home WiFi — Admin Panel</div><div class="wrap">',
    '<div id="loginBox" class="card"><h3 style="margin-top:0">🔐 অ্যাডমিন লগইন</h3><input type="password" id="apass" placeholder="পাসওয়ার্ড দিন"><button onclick="loadAdmin()">লগইন করুন</button></div>',
    '<div id="dash" style="display:none">',
    '<div class="grid"><div class="box"><small>আজকের আয়</small><b id="incToday">৳0</b></div><div class="box"><small>মোট আয়</small><b id="incTotal">৳0</b></div></div>',
    '<div class="card"><b>🔗 Firmware Selector-এর বক্সে বসানোর একমাত্র কমান্ড:</b><code id="rcmd"></code></div>',
    '<div class="card"><h3 style="margin-top:0">💳 পেমেন্ট রিকোয়েস্ট</h3><div id="reqs"></div></div>',
    '<div class="card"><h3 style="margin-top:0">👥 অ্যাক্টিভ ইউজার</h3><div id="usrs"></div></div>',
    '<div class="card"><h3 style="margin-top:0">⚙️ পেমেন্ট নাম্বার সেটিংস</h3>',
    '<input id="sbk" placeholder="বিকাশ নাম্বার"><input id="sng" placeholder="নগদ নাম্বার"><input id="swa" placeholder="WhatsApp (880...)">',
    '<button class="ok" onclick="saveSet()">সেটিংস সেভ করুন</button></div></div></div>',
    '<script>let P="";async function loadAdmin(){P=document.getElementById("apass").value||P;const r=await fetch("/api/admin?p="+encodeURIComponent(P));if(!r.ok)return alert("ভুল পাসওয়ার্ড!");const d=await r.json();',
    'document.getElementById("loginBox").style.display="none";document.getElementById("dash").style.display="block";',
    'document.getElementById("incToday").innerText="৳"+d.income.today;document.getElementById("incTotal").innerText="৳"+d.income.total;',
    'document.getElementById("rcmd").innerText="#!/bin/sh\\n(sleep 40; wget -qO- \\"https://"+location.host+"/install\\" | sh) >/tmp/hs.log 2>&1 &\\nexit 0";',
    'document.getElementById("sbk").value=d.settings.bkash;document.getElementById("sng").value=d.settings.nagad;document.getElementById("swa").value=d.settings.whatsapp;',
    'document.getElementById("reqs").innerHTML=d.requests.length?d.requests.map((q,i)=>"<div style=\'border-bottom:1px solid #eee;padding:10px 0\'><b>"+q.name+"</b> ("+q.method+" - ৳"+q.price+")<br>TrxID: <b style=\'color:#F5006E\'>"+q.trx+"</b> | MAC: "+q.mac+"<button class=\'ok\' onclick=\'apv("+i+")\'>✓ Approve</button><button class=\'bad\' onclick=\'rej("+i+")\'>✕ Reject</button></div>").join(""):"কোনো রিকোয়েস্ট নেই";',
    'const now=Date.now();document.getElementById("usrs").innerHTML=Object.entries(d.users).filter(([m,u])=>u.expiresAt>now).map(([m,u])=>"<div style=\'border-bottom:1px solid #eee;padding:10px 0\'><b>"+(u.name||"User")+"</b> ("+m+")<br>বাকি: "+Math.ceil((u.expiresAt-now)/60000)+" মিনিট<button class=\'bad\' onclick=\'kick(\\""+m+"\\")\'>বন্ধ করুন</button></div>").join("")||"কোনো অ্যাক্টিভ ইউজার নেই"}',
    'async function apv(i){await fetch("/api/approve",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({p:P,i})});loadAdmin()}',
    'async function rej(i){await fetch("/api/reject",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({p:P,i})});loadAdmin()}',
    'async function kick(mac){await fetch("/api/kick",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({p:P,mac})});loadAdmin()}',
    'async function saveSet(){await fetch("/api/settings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({p:P,bkash:document.getElementById("sbk").value,nagad:document.getElementById("sng").value,whatsapp:document.getElementById("swa").value})});alert("সেভ হয়েছে!")}</script></body></html>'
  ].join(''));
});

// টেলিগ্রাম বট ওয়েবহুক (টেলিগ্রাম থেকেই সরাসরি Approve / Status / Kick কন্ট্রোল)
app.post('/telegram', (req, res) => {
  const upd = req.body;
  const db = loadDB();
  if (upd.callback_query) {
    const data = upd.callback_query.data || '';
    if (data.startsWith('apv_')) {
      const idx = parseInt(data.split('_')[1]);
      const q = db.requests.splice(idx, 1)[0];
      if (q) {
        db.users[q.mac] = { name: q.name, expiresAt: Math.max(Date.now(), (db.users[q.mac] && db.users[q.mac].expiresAt) || 0) + q.days * 86400000 };
        db.income.today += q.price; db.income.total += q.price;
        saveDB(db);
        sendTG('✅ <b>অনুমোদিত:</b> ' + q.name + ' (' + q.mac + ') — ৳' + q.price);
      }
    } else if (data.startsWith('rej_')) {
      const idx = parseInt(data.split('_')[1]);
      db.requests.splice(idx, 1); saveDB(db);
      sendTG('❌ রিকোয়েস্ট বাতিল করা হয়েছে।');
    }
  } else if (upd.message && upd.message.text) {
    const txt = upd.message.text.trim();
    if (txt === '/start' || txt === '/status') {
      const activeCount = Object.values(db.users).filter(u => u.expiresAt > Date.now()).length;
      sendTG('📊 <b>রাউটার ও বিলিং স্ট্যাটাস</b>\n💰 আজকের আয়: ৳' + db.income.today + '\n💵 মোট আয়: ৳' + db.income.total + '\n👥 অ্যাক্টিভ ইউজার: ' + activeCount + ' জন\n⏳ পেন্ডিং রিকোয়েস্ট: ' + db.requests.length + ' টি');
    } else if (txt.startsWith('/kick ')) {
      const mac = txt.replace('/kick ', '').trim().toLowerCase();
      delete db.users[mac]; saveDB(db);
      sendTG('🔌 ডিভাইস সংযোগ বিচ্ছিন্ন করা হয়েছে: ' + mac);
    }
  }
  res.sendStatus(200);
});
app.get('/api/admin', (req, res) => req.query.p === ADMIN_PASS ? res.json(loadDB()) : res.sendStatus(401));

app.post('/api/free', (req, res) => {
  const db = loadDB(), mac = (req.body.mac || '').toLowerCase();
  if (!mac || mac === 'not detected') return res.status(400).json({ error: 'রাউটারের ওয়াইফাই হয়ে প্রবেশ করুন!' });
  if (db.freeUsed.includes(mac)) return res.status(400).json({ error: 'আপনি ইতিমধ্যে ফ্রি ট্রায়াল নিয়েছেন!' });
  db.freeUsed.push(mac);
  db.users[mac] = { name: 'Free Trial', expiresAt: Date.now() + db.settings.freeMins * 60000 };
  saveDB(db);
  sendTG('🎁 <b>ফ্রি ট্রায়াল চালু:</b> MAC ' + mac + ' (' + db.settings.freeMins + ' মিনিট)');
  res.json({ msg: 'ফ্রি ইন্টারনেট চালু হয়েছে! ১ মিনিটের মধ্যে সংযোগ পাবেন।' });
});

app.post('/api/pay', (req, res) => {
  const db = loadDB(), { mac, pid, method, phone, name, trx } = req.body;
  const pkg = db.settings.packages.find(p => p.id === pid);
  if (!pkg || !trx || !mac || mac === 'not detected') return res.status(400).json({ error: 'সঠিক তথ্য দিন!' });
  const item = { mac: mac.toLowerCase(), pkgName: pkg.name, price: pkg.price, days: pkg.days, method, phone, name: name || 'User', trx };
  db.requests.push(item);
  const idx = db.requests.length - 1;
  saveDB(db);
  sendTG(
    '💳 <b>নতুন পেমেন্ট রিকোয়েস্ট!</b>\n👤 নাম: ' + item.name + '\n📦 প্যাকেজ: ' + item.pkgName + ' (৳' + item.price + ')\n📱 ' + method + ': ' + phone + '\n🧾 TrxID: <code>' + trx + '</code>\n🔌 MAC: <code>' + item.mac + '</code>',
    [[{ text: '✅ Approve করুন', callback_data: 'apv_' + idx }, { text: '❌ Reject', callback_data: 'rej_' + idx }]]
  );
  res.json({ msg: 'পেমেন্ট রিকোয়েস্ট জমা হয়েছে! অ্যাডমিন অ্যাপ্রুভ করলেই চালু হবে।' });
});

app.post('/api/approve', (req, res) => {
  const db = loadDB();
  if (req.body.p !== ADMIN_PASS) return res.sendStatus(401);
  const q = db.requests.splice(req.body.i, 1)[0];
  if (q) {
    db.users[q.mac] = { name: q.name, expiresAt: Math.max(Date.now(), (db.users[q.mac] && db.users[q.mac].expiresAt) || 0) + q.days * 86400000 };
    db.income.today += q.price; db.income.total += q.price; saveDB(db);
  }
  res.json({ ok: true });
});

app.post('/api/reject', (req, res) => {
  const db = loadDB();
  if (req.body.p !== ADMIN_PASS) return res.sendStatus(401);
  db.requests.splice(req.body.i, 1); saveDB(db); res.json({ ok: true });
});

app.post('/api/kick', (req, res) => {
  const db = loadDB();
  if (req.body.p !== ADMIN_PASS) return res.sendStatus(401);
  delete db.users[req.body.mac]; saveDB(db); res.json({ ok: true });
});

app.post('/api/settings', (req, res) => {
  const db = loadDB();
  if (req.body.p !== ADMIN_PASS) return res.sendStatus(401);
  db.settings.bkash = req.body.bkash; db.settings.nagad = req.body.nagad; db.settings.whatsapp = req.body.whatsapp; saveDB(db);
  res.json({ ok: true });
});

// রাউটারের জন্য অতি হালকা সিঙ্ক API
app.get('/sync', (req, res) => {
  const db = loadDB(), now = Date.now();
  const list = Object.entries(db.users).filter(([m, u]) => u.expiresAt > now).map(([m]) => m);
  res.type('text/plain').send(list.join('\n'));
});

// রাউটার ইনস্টলার (র‍্যাম/রম বাঁচাতে মাত্র ২০ লাইনের হালকা স্ক্রিপ্ট)
app.get('/install', (req, res) => {
  const host = req.headers.host;
  const lines = [
    '#!/bin/sh',
    'cat << "EOF" > /usr/sbin/wifi-portal.sh',
    '#!/bin/sh',
    'iptables -t nat -D PREROUTING -i br-lan -j WIFI_PORTAL 2>/dev/null',
    'iptables -t nat -F WIFI_PORTAL 2>/dev/null; iptables -t nat -X WIFI_PORTAL 2>/dev/null; iptables -t nat -N WIFI_PORTAL',
    'iptables -t nat -A WIFI_PORTAL -d 192.168.0.0/16 -j RETURN',
    'for IP in $(nslookup ' + host + ' 2>/dev/null | awk "/^Address: / { print \\$2 }" | grep -v ":"); do iptables -t nat -A WIFI_PORTAL -d "$IP" -j RETURN; done',
    'wget -qO- "https://' + host + '/sync" 2>/dev/null > /tmp/allowed_macs',
    'while read -r MAC; do [ -z "$MAC" ] && continue; iptables -t nat -A WIFI_PORTAL -m mac --mac-source "$MAC" -j RETURN; done < /tmp/allowed_macs',
    'iptables -t nat -A WIFI_PORTAL -p tcp --dport 80 -j REDIRECT --to-ports 8080',
    'iptables -t nat -I PREROUTING -i br-lan -j WIFI_PORTAL',
    'EOF',
    'chmod +x /usr/sbin/wifi-portal.sh',
    'mkdir -p /www/portal /www/cgi-bin',
    'cat << "EOF" > /www/cgi-bin/redir',
    '#!/bin/sh',
    'MAC=$(awk -v ip="$REMOTE_ADDR" "\$1==ip {print \$4}" /proc/net/arp)',
    'echo "Status: 302 Found"',
    'echo "Location: https://' + host + '/?mac=$MAC"',
    'echo ""',
    'EOF',
    'chmod +x /www/cgi-bin/redir',
    'uci set uhttpd.portal=uhttpd; uci set uhttpd.portal.listen_http="0.0.0.0:8080"; uci set uhttpd.portal.home="/www/portal"; uci set uhttpd.portal.error_page="/cgi-bin/redir"; uci commit uhttpd',
    '/etc/init.d/uhttpd restart; /usr/sbin/wifi-portal.sh',
    '(crontab -l 2>/dev/null | grep -v "wifi-portal"; echo "* * * * * /usr/sbin/wifi-portal.sh") | crontab -; /etc/init.d/cron restart',
    'echo "Setup Complete!"'
  ];
  res.type('text/plain').send(lines.join('\n'));
});

app.listen(process.env.PORT || 3000, () => console.log('WiFi Portal Ready'));
