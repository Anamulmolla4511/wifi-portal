const express = require('express');
const crypto = require('crypto');
const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const PORT = process.env.PORT || 3000;
const ADMIN_PASS = process.env.ADMIN_PASS || 'password123400';
const BOT_TOKEN = process.env.BOT_TOKEN || '';
const CHAT_ID = process.env.CHAT_ID || '';

// ইন-মেমরি ডাটাবেস
let state = {
  settings: {
    bkash: '01845374511',
    nagad: '01845374511',
    freeEnabled: true,
    freeMinutes: 10,
    blockRandomMacForFree: true
  },
  packages: [
    { id: 'p1', name: '১ দিন আনলিমিটেড', days: 1, price: 10, speed: 5 },
    { id: 'p2', name: '৭ দিন আনলিমিটেড', days: 7, price: 40, speed: 5 },
    { id: 'p3', name: '১৫ দিন আনলিমিটেড', days: 15, price: 60, speed: 5 },
    { id: 'p4', name: '৩০ দিন আনলিমিটেড', days: 30, price: 100, speed: 10 }
  ],
  vouchers: [],
  requests: [],
  activeUsers: {},       // key: mac -> { mac, ip, pkgName, speed, expiresAt }
  connectedDevices: {},  // key: mac -> { mac, ip, lastSeen, isRandom }
  blockedMacs: [],
  blockedIps: [],
  usedFreeMacs: [],
  revenue: { today: 0, total: 0, date: new Date().toDateString() }
};

// র‍্যান্ডম MAC শনাক্ত করার ফাংশন (2nd hex char = 2, 6, A, E)
function isRandomMac(mac) {
  if (!mac || mac.length < 2) return false;
  const secondChar = mac.replace(/[^a-fA-F0-9]/g, '')[1]?.toUpperCase();
  return ['2', '6', 'A', 'E'].includes(secondChar);
}

// টেলিগ্রাম মেসেজ পাঠানোর ফাংশন
async function sendTelegram(text, replyMarkup = null) {
  if (!BOT_TOKEN || !CHAT_ID) return;
  try {
    const body = { chat_id: CHAT_ID, text, parse_mode: 'HTML' };
    if (replyMarkup) body.reply_markup = replyMarkup;
    await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  } catch (e) {
    console.error('TG Error:', e.message);
  }
}

// প্রতি ১৫ সেকেন্ড পরপর মেয়াদোত্তীর্ণ ইউজার পরিষ্কার ও প্রতিদিনের আয় রিসেট
setInterval(() => {
  const now = Date.now();
  const todayStr = new Date().toDateString();
  if (state.revenue.date !== todayStr) {
    state.revenue.today = 0;
    state.revenue.date = todayStr;
  }
  for (const mac in state.activeUsers) {
    if (state.activeUsers[mac].expiresAt <= now) {
      delete state.activeUsers[mac];
    }
  }
}, 15000);

// ==================== ইউজার পোর্টাল পেজ ====================
app.get('/', (req, res) => {
  const mac = (req.query.mac || '').toUpperCase();
  const ip = req.query.ip || req.headers['x-forwarded-for'] || 'Unknown';
  const rand = isRandomMac(mac);

  if (mac) {
    state.connectedDevices[mac] = {
      mac,
      ip,
      lastSeen: Date.now(),
      isRandom: rand
    };
  }

  const isBlocked = (mac && state.blockedMacs.includes(mac)) || (ip && state.blockedIps.includes(ip));
  const active = mac ? state.activeUsers[mac] : null;

  res.send(`<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Home WiFi Portal</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; }
    body { background: #f4f6fb; color: #1e1b4b; padding-bottom: 40px; }
    .header { background: #fde047; padding: 14px; text-align: center; font-size: 20px; font-weight: 800; color: #e11d48; border-bottom: 3px solid #e11d48; }
    .container { max-width: 460px; margin: 0 auto; padding: 14px; }
    .hero { background: #2e1065; color: #fff; border-radius: 16px; padding: 20px; text-align: center; margin-bottom: 14px; }
    .hero h2 { font-size: 22px; margin-bottom: 6px; }
    .hero p { font-size: 13px; color: #cbd5e1; margin-bottom: 12px; }
    .wa-btn { display: inline-block; background: #22c55e; color: #fff; text-decoration: none; padding: 10px 20px; border-radius: 99px; font-weight: 700; font-size: 14px; }
    .free-box { background: #fff; border: 2px solid #e11d48; border-radius: 14px; padding: 14px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; cursor: pointer; }
    .free-btn { background: #fde047; border: none; width: 36px; height: 36px; border-radius: 50%; font-weight: 800; font-size: 16px; cursor: pointer; }
    .voucher-box { background: #fff; border-radius: 14px; padding: 14px; margin-bottom: 16px; box-shadow: 0 2px 8px rgba(0,0,0,0.05); }
    .voucher-row { display: flex; gap: 8px; margin-top: 8px; }
    .voucher-row input { flex: 1; padding: 10px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; text-transform: uppercase; }
    .voucher-row button { background: #2e1065; color: #fff; border: none; padding: 0 16px; border-radius: 8px; font-weight: 700; cursor: pointer; }
    .sec-title { font-size: 18px; font-weight: 800; margin-bottom: 10px; }
    .pkg-card { display: flex; align-items: center; border-radius: 14px; overflow: hidden; margin-bottom: 12px; box-shadow: 0 3px 10px rgba(0,0,0,0.06); }
    .pkg-price { background: #fde047; color: #e11d48; width: 95px; padding: 16px 8px; text-align: center; font-size: 24px; font-weight: 900; }
    .pkg-price small { display: block; font-size: 11px; color: #1e1b4b; font-weight: 600; }
    .pink-wrap { background: #ec4899; display: flex; align-items: center; flex: 1; }
    .pkg-info { flex: 1; color: #fff; padding: 16px 12px; }
    .pkg-title { font-size: 17px; font-weight: 800; }
    .pkg-sub { font-size: 12px; opacity: 0.9; margin-top: 3px; }
    .buy-btn { background: #fde047; color: #1e1b4b; border: none; padding: 8px 14px; border-radius: 99px; font-weight: 800; margin-right: 12px; cursor: pointer; }
    .alert { background: #fee2e2; color: #991b1b; padding: 12px; border-radius: 10px; margin-bottom: 12px; font-size: 13px; font-weight: 600; }
    .active-card { background: #dcfce7; color: #166534; padding: 14px; border-radius: 12px; margin-bottom: 14px; text-align: center; }
    .modal { display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.6); align-items: center; justify-content: center; padding: 16px; z-index: 99; }
    .modal-box { background: #fff; width: 100%; max-width: 400px; border-radius: 16px; padding: 20px; }
    .modal-box input, .modal-box select { width: 100%; padding: 10px; margin: 8px 0; border: 1px solid #cbd5e1; border-radius: 8px; }
    .submit-btn { width: 100%; background: #e11d48; color: #fff; border: none; padding: 12px; border-radius: 8px; font-weight: 800; font-size: 15px; margin-top: 6px; cursor: pointer; }
  </style>
</head>
<body>
  <div class="header">📶 Home WiFi</div>
  <div class="container">
    ${isBlocked ? `<div class="alert">⛔ আপনার ডিভাইস বা IP ব্লক করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন।</div>` : ''}
    ${rand ? `<div class="alert">⚠️ আপনার ফোনে Random MAC চালু আছে! ফ্রি ইন্টারনেট বা স্থায়ী সংযোগ পেতে ফোনের Wi-Fi সেটিংস থেকে <b>Use Device MAC / Phone MAC</b> চালু করুন।</div>` : ''}
    ${active ? `<div class="active-card">✅ <b>আপনার ইন্টারনেট চালু আছে!</b><br>প্যাকেজ: ${active.pkgName} (${active.speed} Mbps)<br>মেয়াদ শেষ: ${new Date(active.expiresAt).toLocaleString('bn-BD')}</div>` : ''}

    <div class="hero">
      <h2>স্বাগতম!</h2>
      <p>MAC: ${mac || 'not detected'} | IP: ${ip}</p>
      <a class="wa-btn" href="https://wa.me/88${state.settings.bkash}" target="_blank">💬 WhatsApp সাপোর্ট</a>
    </div>

    ${state.settings.freeEnabled ? `
    <div class="free-box" onclick="claimFree()">
      <div>
        <div style="font-weight:800; font-size:15px;">🎁 ${state.settings.freeMinutes} মিনিট ফ্রি ওয়াইফাই</div>
        <div style="font-size:12px; color:#64748b;">ক্লিক করে ফ্রি চালান (Device MAC আবশ্যক)</div>
      </div>
      <button class="free-btn">&gt;</button>
    </div>` : ''}

    <div class="voucher-box">
      <div style="font-weight:700; font-size:14px;">🎟️ ভাউচার কোড আছে?</div>
      <div class="voucher-row">
        <input id="vCode" placeholder="কোড লিখুন (যেমন: WIFI10)">
        <button onclick="useVoucher()">চালু করুন</button>
      </div>
    </div>

    <div class="sec-title">ইন্টারনেট প্যাকেজসমূহ</div>
    ${state.packages.map(p => `
      <div class="pkg-card">
        <div class="pkg-price">৳${p.price}<small>মাত্র</small></div>
        <div class="pink-wrap">
          <div class="pkg-info">
            <div class="pkg-title">${p.name}</div>
            <div class="pkg-sub">${p.days} দিন • ${p.speed} Mbps</div>
          </div>
          <button class="buy-btn" onclick="openPay('${p.id}', '${p.name}', ${p.price})">কিনুন</button>
        </div>
      </div>
    `).join('')}
  </div>

  <div class="modal" id="payModal">
    <div class="modal-box">
      <h3 id="mTitle" style="margin-bottom:8px;">পেমেন্ট করুন</h3>
      <p style="font-size:13px; background:#fef9c3; padding:10px; border-radius:8px; margin-bottom:8px;">
        বিকাশ / নগদ (Send Money): <b>${state.settings.bkash}</b><br>
        পরিমাণ: <b id="mPrice"></b> টাকা
      </p>
      <input type="hidden" id="mPkgId">
      <select id="mMethod"><option value="bKash">bKash</option><option value="Nagad">Nagad</option></select>
      <input id="mPhone" placeholder="আপনার বিকাশ/নগদ নাম্বার">
      <input id="mTrx" placeholder="Transaction ID (TrxID) লিখুন">
      <button class="submit-btn" onclick="submitPay()">পেমেন্ট সাবমিট করুন</button>
      <button onclick="document.getElementById('payModal').style.display='none'" style="width:100%; background:none; border:none; padding:8px; color:#64748b; margin-top:4px;">বন্ধ করুন</button>
    </div>
  </div>

  <script>
    const MAC = "${mac}";
    const IP = "${ip}";

    function openPay(id, name, price) {
      if (!MAC) return alert("রাউটারের ওয়াইফাই কানেক্ট করে পেজটি ওপেন করুন!");
      document.getElementById('mPkgId').value = id;
      document.getElementById('mTitle').innerText = name;
      document.getElementById('mPrice').innerText = price;
      document.getElementById('payModal').style.display = 'flex';
    }

    async function submitPay() {
      const pkgId = document.getElementById('mPkgId').value;
      const method = document.getElementById('mMethod').value;
      const phone = document.getElementById('mPhone').value.trim();
      const trx = document.getElementById('mTrx').value.trim();
      if (!phone || !trx) return alert("নাম্বার ও TrxID দিন");

      const res = await fetch('/api/pay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mac: MAC, ip: IP, pkgId, method, phone, trx })
      });
      const data = await res.json();
      alert(data.message);
      if (data.ok) location.reload();
    }

    async function claimFree() {
      if (!MAC) return alert("রাউটারের ওয়াইফাই কানেক্ট করে চেষ্টা করুন!");
      const res = await fetch('/api/free', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mac: MAC, ip: IP })
      });
      const data = await res.json();
      alert(data.message);
      if (data.ok) location.reload();
    }

    async function useVoucher() {
      const code = document.getElementById('vCode').value.trim().toUpperCase();
      if (!MAC) return alert("রাউটারের ওয়াইফাই কানেক্ট করে চেষ্টা করুন!");
      if (!code) return alert("ভাউচার কোড লিখুন");
      const res = await fetch('/api/voucher', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mac: MAC, ip: IP, code })
      });
      const data = await res.json();
      alert(data.message);
      if (data.ok) location.reload();
    }
  </script>
</body>
</html>`);
});

// ==================== ইউজার API এন্ডপয়েন্ট ====================
app.post('/api/free', (req, res) => {
  const { mac, ip } = req.body;
  if (!mac) return res.json({ ok: false, message: 'MAC পাওয়া যায়নি' });
  if (!state.settings.freeEnabled) return res.json({ ok: false, message: 'ফ্রি ইন্টারনেট বর্তমানে বন্ধ আছে।' });
  if (state.blockedMacs.includes(mac) || state.blockedIps.includes(ip)) return res.json({ ok: false, message: 'আপনার ডিভাইস ব্লক করা হয়েছে।' });
  if (state.settings.blockRandomMacForFree && isRandomMac(mac)) {
    return res.json({ ok: false, message: 'Random MAC চালু থাকায় ফ্রি বন্ধ! ফোনের Wi-Fi সেটিংসে গিয়ে Use Device MAC চালু করে আবার চেষ্টা করুন।' });
  }
  if (state.usedFreeMacs.includes(mac)) return res.json({ ok: false, message: 'আপনি ইতিমধ্যে ফ্রি ইন্টারনেট ব্যবহার করেছেন।' });

  state.usedFreeMacs.push(mac);
  state.activeUsers[mac] = {
    mac, ip,
    pkgName: `ফ্রি (${state.settings.freeMinutes} মিনিট)`,
    speed: 3,
    expiresAt: Date.now() + state.settings.freeMinutes * 60 * 1000
  };
  sendTelegram(`🎁 <b>ফ্রি ইন্টারনেট চালু</b>\nMAC: <code>${mac}</code>\nIP: ${ip}\nসময়: ${state.settings.freeMinutes} মিনিট`);
  res.json({ ok: true, message: `${state.settings.freeMinutes} মিনিটের ফ্রি ইন্টারনেট চালু হয়েছে!` });
});

app.post('/api/voucher', (req, res) => {
  const { mac, ip, code } = req.body;
  if (!mac) return res.json({ ok: false, message: 'MAC পাওয়া যায়নি' });
  if (state.blockedMacs.includes(mac) || state.blockedIps.includes(ip)) return res.json({ ok: false, message: 'আপনার ডিভাইস ব্লক করা হয়েছে।' });

  const idx = state.vouchers.findIndex(v => v.code === code);
  if (idx === -1) return res.json({ ok: false, message: 'ভুল বা ব্যবহৃত ভাউচার কোড!' });

  const v = state.vouchers[idx];
  state.vouchers.splice(idx, 1);
  state.activeUsers[mac] = {
    mac, ip,
    pkgName: `ভাউচার (${v.durationText})`,
    speed: v.speed,
    expiresAt: Date.now() + v.minutes * 60 * 1000
  };
  sendTelegram(`🎟️ <b>ভাউচার ব্যবহৃত হয়েছে</b>\nকোড: <code>${code}</code>\nMAC: <code>${mac}</code>\nমেয়াদ: ${v.durationText}`);
  res.json({ ok: true, message: `ভাউচার সফলভাবে চালু হয়েছে (${v.durationText})!` });
});

app.post('/api/pay', (req, res) => {
  const { mac, ip, pkgId, method, phone, trx } = req.body;
  const pkg = state.packages.find(p => p.id === pkgId);
  if (!pkg) return res.json({ ok: false, message: 'প্যাকেজ পাওয়া যায়নি' });

  const reqId = 'REQ' + Math.floor(1000 + Math.random() * 9000);
  state.requests.push({ id: reqId, mac, ip, pkg, method, phone, trx, time: new Date().toLocaleTimeString('bn-BD') });

  sendTelegram(
    `💳 <b>নতুন পেমেন্ট রিকোয়েস্ট (${reqId})</b>\nপ্যাকেজ: ${pkg.name} (৳${pkg.price})\nমাধ্যম: ${method}\nনাম্বার: ${phone}\nTrxID: <code>${trx}</code>\nMAC: <code>${mac}</code>\nIP: ${ip}`,
    {
      inline_keyboard: [[
        { text: '✅ Approve', callback_data: `app_${reqId}` },
        { text: '❌ Reject', callback_data: `rej_${reqId}` }
      ]]
    }
  );
  res.json({ ok: true, message: 'পেমেন্ট রিকোয়েস্ট পাঠানো হয়েছে! অ্যাডমিন অ্যাপ্রুভ করলেই নেট চালু হবে।' });
});

// ==================== রাউটার সিঙ্ক ও ইনস্টলার API ====================
app.get('/api/router/sync', (req, res) => {
  const now = Date.now();
  const activeList = Object.values(state.activeUsers)
    .filter(u => u.expiresAt > now)
    .map(u => ({ mac: u.mac, speed: u.speed }));

  res.json({
    active: activeList,
    blockedMacs: state.blockedMacs,
    blockedIps: state.blockedIps
  });
});

app.get('/install', (req, res) => {
  const host = req.headers.host || 'wifi.kalabaria.com';
  res.type('text/plain').send(`#!/bin/sh
cat << 'EOF' > /usr/bin/hs-sync.sh
#!/bin/sh
DATA=$(wget -qO- "https://${host}/api/router/sync")
[ -z "$DATA" ] && exit 0

nft flush set inet fw4 hs_allow 2>/dev/null
nft flush set inet fw4 hs_block_mac 2>/dev/null
nft flush set inet fw4 hs_block_ip 2>/dev/null

MACS=$(echo "$DATA" | grep -oE '"mac":"([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}"' | cut -d'"' -f4)
for M in $MACS; do
  nft add element inet fw4 hs_allow { $M } 2>/dev/null
done

IPS=$(echo "$DATA" | sed -n 's/.*"blockedIps":\\[\\([^]]*\\)\\].*/\\1/p' | tr -d '"' | tr ',' ' ')
for I in $IPS; do
  nft add element inet fw4 hs_block_ip { $I } 2>/dev/null
done
EOF
chmod +x /usr/bin/hs-sync.sh

nft add set inet fw4 hs_allow { type ether_addr\\; } 2>/dev/null
nft add set inet fw4 hs_block_ip { type ipv4_addr\\; } 2>/dev/null

(crontab -l 2>/dev/null | grep -v hs-sync; echo "* * * * * /usr/bin/hs-sync.sh") | crontab -
/usr/bin/hs-sync.sh
`);
});

// ==================== অ্যাডমিন প্যানেল ====================
function checkAdmin(req, res, next) {
  const pass = req.query.pass || req.body.pass || req.headers['x-admin-pass'];
  if (pass !== ADMIN_PASS) return res.status(401).json({ ok: false, message: 'ভুল পাসওয়ার্ড' });
  next();
}

app.get('/admin', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Home WiFi — Admin Panel</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, sans-serif; }
    body { background: #f1f5f9; color: #0f172a; padding-bottom: 50px; }
    .topbar { background: #fde047; padding: 14px; text-align: center; font-weight: 900; font-size: 18px; color: #e11d48; border-bottom: 3px solid #e11d48; }
    .wrap { max-width: 600px; margin: 0 auto; padding: 14px; }
    .card { background: #fff; border-radius: 14px; padding: 16px; margin-bottom: 14px; box-shadow: 0 2px 6px rgba(0,0,0,0.05); }
    .card h3 { font-size: 16px; margin-bottom: 10px; color: #1e1b4b; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 14px; }
    .stat { background: #2e1065; color: #fff; padding: 14px; border-radius: 12px; }
    .stat small { font-size: 12px; color: #cbd5e1; }
    .stat div { font-size: 24px; font-weight: 900; color: #fde047; margin-top: 4px; }
    input, select { width: 100%; padding: 9px; border: 1px solid #cbd5e1; border-radius: 8px; margin-bottom: 8px; font-size: 13px; }
    .row { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
    .btn { background: #2e1065; color: #fff; border: none; padding: 8px 12px; border-radius: 8px; font-weight: 700; font-size: 12px; cursor: pointer; }
    .btn-green { background: #16a34a; }
    .btn-red { background: #dc2626; }
    .btn-yellow { background: #eab308; color: #000; }
    .item { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px; margin-bottom: 8px; font-size: 13px; }
    .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 11px; font-weight: 700; }
    .b-rand { background: #fee2e2; color: #991b1b; }
    .b-real { background: #dcfce7; color: #166534; }
    pre { background: #1e1b4b; color: #fde047; padding: 10px; border-radius: 8px; font-size: 11px; overflow-x: auto; }
  </style>
</head>
<body>
  <div class="topbar">📶 Home WiFi — Master Admin Panel</div>
  <div class="wrap" id="loginBox">
    <div class="card">
      <h3>🔐 অ্যাডমিন লগইন</h3>
      <input type="password" id="passIn" placeholder="পাসওয়ার্ড দিন">
      <button class="btn" style="width:100%; padding:11px;" onclick="login()">লগইন করুন</button>
    </div>
  </div>

  <div class="wrap" id="dashBox" style="display:none;">
    <div class="grid2">
      <div class="stat"><small>আজকের আয়</small><div id="revToday">৳0</div></div>
      <div class="stat"><small>মোট আয়</small><div id="revTotal">৳0</div></div>
      <div class="stat"><small>অ্যাক্টিভ ইউজার</small><div id="cntActive">0 জন</div></div>
      <div class="stat"><small>কানেক্টেড ডিভাইস</small><div id="cntConn">0 টি</div></div>
    </div>

    <div class="card">
      <h3>💳 পেন্ডিং পেমেন্ট রিকোয়েস্ট</h3>
      <div id="reqList">লোড হচ্ছে...</div>
    </div>

    <div class="card">
      <h3>🟢 অ্যাক্টিভ ইউজার ও লাইভ স্পিড কন্ট্রোল</h3>
      <div id="activeList">কোনো অ্যাক্টিভ ইউজার নেই</div>
    </div>

    <div class="card">
      <h3>📡 কানেক্টেড ডিভাইস (IP ও MAC লিস্ট)</h3>
      <div id="connList">কোনো ডিভাইস নেই</div>
    </div>

    <div class="card">
      <h3>🎁 ফ্রি ইন্টারনেট ও র‍্যান্ডম MAC নিয়ন্ত্রণ</h3>
      <div class="row" style="margin-bottom:8px;">
        <label style="font-size:13px;"><input type="checkbox" id="freeEn" style="width:auto;"> ফ্রি ইন্টারনেট চালু রাখুন</label>
      </div>
      <div class="row" style="margin-bottom:8px;">
        <label style="font-size:13px;"><input type="checkbox" id="randBlock" style="width:auto;"> র‍্যান্ডম MAC-এ ফ্রি বন্ধ রাখুন (Anti-Random MAC)</label>
      </div>
      <div class="row">
        <input type="number" id="freeMin" placeholder="ফ্রি সময় (মিনিট)" style="flex:1; margin:0;">
        <button class="btn btn-green" onclick="saveSettings()">সেভ করুন</button>
      </div>
      <div class="row" style="margin-top:8px;">
        <input id="bkashIn" placeholder="বিকাশ/নগদ নাম্বার" style="flex:1; margin:0;">
        <button class="btn" onclick="saveSettings()">নাম্বার আপডেট</button>
      </div>
    </div>

    <div class="card">
      <h3>🎟️ ভাউচার তৈরি করুন (মিনিট বা দিন অনুযায়ী)</h3>
      <div class="row">
        <input id="vCustomCode" placeholder="কোড (খালি রাখলে অটো)" style="flex:1;">
        <input type="number" id="vDurVal" placeholder="সময় (যেমন: 5 বা 10)" style="width:110px;">
        <select id="vDurUnit" style="width:90px;">
          <option value="min">মিনিট</option>
          <option value="day">দিন</option>
        </select>
        <input type="number" id="vSpeed" placeholder="Mbps" value="5" style="width:75px;">
        <button class="btn btn-green" onclick="createVoucher()">তৈরি করুন</button>
      </div>
      <div id="voucherList" style="margin-top:8px;"></div>
    </div>

    <div class="card">
      <h3>📦 প্যাকেজ তৈরি ও ম্যানেজ করুন</h3>
      <div class="row">
        <input id="pName" placeholder="প্যাকেজের নাম (যেমন: ১০ দিন আনলিমিটেড)" style="flex:1;">
        <input type="number" id="pDays" placeholder="দিন" style="width:70px;">
        <input type="number" id="pPrice" placeholder="টাকা" style="width:75px;">
        <input type="number" id="pSpeed" placeholder="Mbps" style="width:75px;">
        <button class="btn btn-green" onclick="addPkg()">যোগ করুন</button>
      </div>
      <div id="pkgList" style="margin-top:8px;"></div>
    </div>

    <div class="card">
      <h3>⛔ ব্লকলিস্ট (MAC ও IP ধরে ব্লক/আনব্লক)</h3>
      <div class="row">
        <input id="blockInput" placeholder="MAC (AA:BB:...) অথবা IP (192.168.1.50)" style="flex:1; margin:0;">
        <button class="btn btn-red" onclick="manualBlock()">ব্লক করুন</button>
      </div>
      <div id="blockList" style="margin-top:8px;"></div>
    </div>

    <div class="card">
      <h3>🔗 OpenWrt Firmware Selector কমান্ড</h3>
      <pre>#!/bin/sh
(sleep 40; wget -qO- "https://wifi.kalabaria.com/install" | sh) >/tmp/hs.log 2>&1 &
exit 0</pre>
    </div>
  </div>

  <script>
    let PASS = localStorage.getItem('wifi_admin_pass') || '';
    if (PASS) loadData();

    function login() {
      PASS = document.getElementById('passIn').value.trim();
      localStorage.setItem('wifi_admin_pass', PASS);
      loadData();
    }

    async function api(url, body = null) {
      const opts = body
        ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-pass': PASS }, body: JSON.stringify(body) }
        : { headers: { 'x-admin-pass': PASS } };
      const res = await fetch(url, opts);
      if (res.status === 401) {
        localStorage.removeItem('wifi_admin_pass');
        alert('পাসওয়ার্ড ভুল হয়েছে!');
        location.reload();
        return null;
      }
      return res.json();
    }

    async function loadData() {
      const d = await api('/api/admin/state');
      if (!d) return;
      document.getElementById('loginBox').style.display = 'none';
      document.getElementById('dashBox').style.display = 'block';

      document.getElementById('revToday').innerText = '৳' + d.revenue.today;
      document.getElementById('revTotal').innerText = '৳' + d.revenue.total;
      const actives = Object.values(d.activeUsers);
      const conns = Object.values(d.connectedDevices);
      document.getElementById('cntActive').innerText = actives.length + ' জন';
      document.getElementById('cntConn').innerText = conns.length + ' টি';

      document.getElementById('freeEn').checked = d.settings.freeEnabled;
      document.getElementById('randBlock').checked = d.settings.blockRandomMacForFree;
      document.getElementById('freeMin').value = d.settings.freeMinutes;
      document.getElementById('bkashIn').value = d.settings.bkash;

      document.getElementById('reqList').innerHTML = d.requests.length ? d.requests.map(r => \`
        <div class="item">
          <b>\${r.pkg.name} (৳\${r.pkg.price})</b> • \${r.method}<br>
          নাম্বার: \${r.phone} | TrxID: <b>\${r.trx}</b><br>
          MAC: <code>\${r.mac}</code> | IP: \${r.ip}<br><br>
          <button class="btn btn-green" onclick="actReq('\${r.id}', 'approve')">✅ Approve</button>
          <button class="btn btn-red" onclick="actReq('\${r.id}', 'reject')">❌ Reject</button>
        </div>
      \`).join('') : '<small style="color:#64748b;">কোনো পেন্ডিং রিকোয়েস্ট নেই</small>';

      document.getElementById('activeList').innerHTML = actives.length ? actives.map(u => \`
        <div class="item">
          <b>MAC: \${u.mac}</b> | IP: \${u.ip || 'N/A'}<br>
          প্যাকেজ: \${u.pkgName} | বর্তমান স্পিড: <b>\${u.speed} Mbps</b><br>
          মেয়াদ: \${new Date(u.expiresAt).toLocaleString('bn-BD')}<br><br>
          <div class="row">
            <button class="btn btn-yellow" onclick="setSpeed('\${u.mac}', \${u.speed + 2})">+2 Mbps</button>
            <button class="btn btn-yellow" onclick="setSpeed('\${u.mac}', \${Math.max(1, u.speed - 2)})">-2 Mbps</button>
            <button class="btn" onclick="customSpeed('\${u.mac}')">স্পিড লিখুন</button>
            <button class="btn btn-red" onclick="kickUser('\${u.mac}')">বন্ধ করুন</button>
            <button class="btn btn-red" onclick="blockItem('\${u.mac}', '\${u.ip || ''}')">ব্লক করুন</button>
          </div>
        </div>
      \`).join('') : '<small style="color:#64748b;">কোনো অ্যাক্টিভ ইউজার নেই</small>';

      document.getElementById('connList').innerHTML = conns.length ? conns.map(c => \`
        <div class="item">
          <b>IP: \${c.ip}</b> | MAC: <code>\${c.mac}</code>
          \${c.isRandom ? '<span class="badge b-rand">Random MAC</span>' : '<span class="badge b-real">Real MAC</span>'}<br><br>
          <div class="row">
            <button class="btn btn-green" onclick="grantFree('\${c.mac}', '\${c.ip}')">🎁 ফ্রি চালু দিন</button>
            <button class="btn btn-red" onclick="blockItem('\${c.mac}', '')">MAC ব্লক</button>
            <button class="btn btn-red" onclick="blockItem('', '\${c.ip}')">IP ব্লক</button>
          </div>
        </div>
      \`).join('') : '<small style="color:#64748b;">এখনো কোনো ডিভাইস পোর্টালে ভিজিট করেনি</small>';

      document.getElementById('voucherList').innerHTML = d.vouchers.map(v => \`
        <div class="item row" style="justify-content:space-between;">
          <span><b>\${v.code}</b> — \${v.durationText} (\${v.speed} Mbps)</span>
          <button class="btn btn-red" onclick="delVoucher('\${v.code}')">মুছুন</button>
        </div>
      \`).join('');

      document.getElementById('pkgList').innerHTML = d.packages.map(p => \`
        <div class="item row" style="justify-content:space-between;">
          <span><b>\${p.name}</b> — ৳\${p.price} (\${p.days} দিন, \${p.speed} Mbps)</span>
          <button class="btn btn-red" onclick="delPkg('\${p.id}')">মুছুন</button>
        </div>
      \`).join('');

      const bMacs = d.blockedMacs.map(m => \`<div class="item row" style="justify-content:space-between;"><span>MAC: <b>\${m}</b></span><button class="btn btn-green" onclick="unblockItem('\${m}', '')">আনব্লক</button></div>\`).join('');
      const bIps = d.blockedIps.map(i => \`<div class="item row" style="justify-content:space-between;"><span>IP: <b>\${i}</b></span><button class="btn btn-green" onclick="unblockItem('', '\${i}')">আনব্লক</button></div>\`).join('');
      document.getElementById('blockList').innerHTML = (bMacs + bIps) || '<small style="color:#64748b;">ব্লকলিস্ট খালি</small>';
    }

    async function actReq(id, action) { await api('/api/admin/request', { id, action }); loadData(); }
    async function setSpeed(mac, speed) { await api('/api/admin/speed', { mac, speed }); loadData(); }
    function customSpeed(mac) {
      const s = prompt('নতুন স্পিড লিখুন (Mbps):');
      if (s && !isNaN(s)) setSpeed(mac, Number(s));
    }
    async function kickUser(mac) { await api('/api/admin/kick', { mac }); loadData(); }
    async function grantFree(mac, ip) { await api('/api/admin/grant-free', { mac, ip }); loadData(); }
    async function blockItem(mac, ip) { await api('/api/admin/block', { mac, ip }); loadData(); }
    async function unblockItem(mac, ip) { await api('/api/admin/unblock', { mac, ip }); loadData(); }
    function manualBlock() {
      const val = document.getElementById('blockInput').value.trim();
      if (!val) return;
      if (val.includes(':')) blockItem(val.toUpperCase(), '');
      else blockItem('', val);
      document.getElementById('blockInput').value = '';
    }
    async function saveSettings() {
      await api('/api/admin/settings', {
        freeEnabled: document.getElementById('freeEn').checked,
        blockRandomMacForFree: document.getElementById('randBlock').checked,
        freeMinutes: Number(document.getElementById('freeMin').value) || 10,
        bkash: document.getElementById('bkashIn').value.trim()
      });
      alert('সেটিংস সেভ হয়েছে!');
      loadData();
    }
    async function createVoucher() {
      const code = document.getElementById('vCustomCode').value.trim().toUpperCase();
      const val = Number(document.getElementById('vDurVal').value);
      const unit = document.getElementById('vDurUnit').value;
      const speed = Number(document.getElementById('vSpeed').value) || 5;
      if (!val) return alert('সময় দিন');
      await api('/api/admin/voucher', { code, val, unit, speed });
      document.getElementById('vCustomCode').value = '';
      loadData();
    }
    async function delVoucher(code) { await api('/api/admin/voucher-del', { code }); loadData(); }
    async function addPkg() {
      const name = document.getElementById('pName').value.trim();
      const days = Number(document.getElementById('pDays').value);
      const price = Number(document.getElementById('pPrice').value);
      const speed = Number(document.getElementById('pSpeed').value) || 5;
      if (!name || !days || !price) return alert('সব তথ্য দিন');
      await api('/api/admin/pkg', { name, days, price, speed });
      document.getElementById('pName').value = '';
      loadData();
    }
    async function delPkg(id) { await api('/api/admin/pkg-del', { id }); loadData(); }
  </script>
</body>
</html>`);
});

// ==================== অ্যাডমিন API ====================
app.get('/api/admin/state', checkAdmin, (req, res) => res.json(state));

app.post('/api/admin/request', checkAdmin, (req, res) => {
  const { id, action } = req.body;
  const idx = state.requests.findIndex(r => r.id === id);
  if (idx === -1) return res.json({ ok: false });
  const r = state.requests[idx];
  state.requests.splice(idx, 1);

  if (action === 'approve') {
    state.activeUsers[r.mac] = {
      mac: r.mac, ip: r.ip, pkgName: r.pkg.name, speed: r.pkg.speed,
      expiresAt: Date.now() + r.pkg.days * 24 * 60 * 60 * 1000
    };
    state.revenue.today += r.pkg.price;
    state.revenue.total += r.pkg.price;
  }
  res.json({ ok: true });
});

app.post('/api/admin/speed', checkAdmin, (req, res) => {
  const { mac, speed } = req.body;
  if (state.activeUsers[mac]) state.activeUsers[mac].speed = Number(speed);
  res.json({ ok: true });
});

app.post('/api/admin/kick', checkAdmin, (req, res) => {
  delete state.activeUsers[req.body.mac];
  res.json({ ok: true });
});

app.post('/api/admin/grant-free', checkAdmin, (req, res) => {
  const { mac, ip } = req.body;
  state.activeUsers[mac] = {
    mac, ip,
    pkgName: `অ্যাডমিন ফ্রি (${state.settings.freeMinutes} মিনিট)`,
    speed: 5,
    expiresAt: Date.now() + state.settings.freeMinutes * 60 * 1000
  };
  res.json({ ok: true });
});

app.post('/api/admin/block', checkAdmin, (req, res) => {
  const { mac, ip } = req.body;
  if (mac && !state.blockedMacs.includes(mac)) {
    state.blockedMacs.push(mac);
    delete state.activeUsers[mac];
  }
  if (ip && !state.blockedIps.includes(ip)) {
    state.blockedIps.push(ip);
    for (const m in state.activeUsers) {
      if (state.activeUsers[m].ip === ip) delete state.activeUsers[m];
    }
  }
  res.json({ ok: true });
});

app.post('/api/admin/unblock', checkAdmin, (req, res) => {
  const { mac, ip } = req.body;
  if (mac) state.blockedMacs = state.blockedMacs.filter(x => x !== mac);
  if (ip) state.blockedIps = state.blockedIps.filter(x => x !== ip);
  res.json({ ok: true });
});

app.post('/api/admin/settings', checkAdmin, (req, res) => {
  Object.assign(state.settings, req.body);
  res.json({ ok: true });
});

app.post('/api/admin/voucher', checkAdmin, (req, res) => {
  const { code, val, unit, speed } = req.body;
  const finalCode = code || ('WIFI' + crypto.randomBytes(2).toString('hex').toUpperCase());
  const minutes = unit === 'day' ? val * 1440 : val;
  const durationText = unit === 'day' ? `${val} দিন` : `${val} মিনিট`;
  state.vouchers.push({ code: finalCode, minutes, durationText, speed });
  res.json({ ok: true });
});

app.post('/api/admin/voucher-del', checkAdmin, (req, res) => {
  state.vouchers = state.vouchers.filter(v => v.code !== req.body.code);
  res.json({ ok: true });
});

app.post('/api/admin/pkg', checkAdmin, (req, res) => {
  const { name, days, price, speed } = req.body;
  state.packages.push({ id: 'p' + Date.now(), name, days, price, speed });
  res.json({ ok: true });
});

app.post('/api/admin/pkg-del', checkAdmin, (req, res) => {
  state.packages = state.packages.filter(p => p.id !== req.body.id);
  res.json({ ok: true });
});

// ==================== টেলিগ্রাম বট Webhook ====================
app.post('/telegram', async (req, res) => {
  res.sendStatus(200);
  const update = req.body;

  if (update.callback_query) {
    const data = update.callback_query.data;
    const [act, reqId] = data.split('_');
    const idx = state.requests.findIndex(r => r.id === reqId);
    if (idx !== -1) {
      const r = state.requests[idx];
      state.requests.splice(idx, 1);
      if (act === 'app') {
        state.activeUsers[r.mac] = {
          mac: r.mac, ip: r.ip, pkgName: r.pkg.name, speed: r.pkg.speed,
          expiresAt: Date.now() + r.pkg.days * 24 * 60 * 60 * 1000
        };
        state.revenue.today += r.pkg.price;
        state.revenue.total += r.pkg.price;
        await sendTelegram(`✅ পেমেন্ট ${reqId} অ্যাপ্রুভ হয়েছে! MAC: ${r.mac}`);
      } else {
        await sendTelegram(`❌ পেমেন্ট ${reqId} বাতিল করা হয়েছে।`);
      }
    }
    return;
  }

  const msg = update.message;
  if (!msg || !msg.text) return;
  const text = msg.text.trim();

  if (text === '/start' || text === '/status') {
    await sendTelegram(
      `📊 <b>রাউটার ও বিলিং স্ট্যাটাস</b>\n` +
      `💰 আজকের আয়: ৳${state.revenue.today}\n` +
      `💵 মোট আয়: ৳${state.revenue.total}\n` +
      `👥 অ্যাক্টিভ ইউজার: ${Object.keys(state.activeUsers).length} জন\n` +
      `📡 কানেক্টেড ডিভাইস: ${Object.keys(state.connectedDevices).length} টি\n` +
      `⏳ পেন্ডিং রিকোয়েস্ট: ${state.requests.length} টি`
    );
  }
});

app.listen(PORT, () => console.log('Server running on port', PORT));
