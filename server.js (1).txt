const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

const JWT_SECRET = process.env.JWT_SECRET || 'kalabaria_hotspot_super_secret_2026';

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('MongoDB Connected Successfully'))
  .catch(err => console.error('MongoDB Connection Error:', err));

// --- SCHEMAS ---
const userSchema = new mongoose.Schema({
  businessName: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  bkashNumber: { type: String, default: '' },
  nagadNumber: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now }
});
const User = mongoose.model('User', userSchema);

const routerSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true },
  model: { type: String, default: 'OpenWrt Router' },
  token: { type: String, unique: true, required: true },
  status: { type: String, default: 'Offline' },
  lastSeen: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now }
});
const Router = mongoose.model('Router', routerSchema);

const packageSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true },
  price: { type: Number, required: true },
  durationMinutes: { type: Number, required: true },
  speedLimitMbps: { type: Number, default: 5 }
});
const Package = mongoose.model('Package', packageSchema);

const sessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  routerToken: { type: String, required: true },
  macAddress: { type: String, required: true },
  packageName: { type: String },
  amount: { type: Number },
  paymentMethod: { type: String },
  trxId: { type: String },
  speedLimitMbps: { type: Number, default: 5 },
  expiresAt: { type: Date, required: true },
  status: { type: String, default: 'ACTIVE' }, // PENDING, ACTIVE, EXPIRED
  createdAt: { type: Date, default: Date.now }
});
const Session = mongoose.model('Session', sessionSchema);

// --- AUTH MIDDLEWARE ---
function authMiddleware(req, res, next) {
  const token = req.cookies.auth_token;
  if (!token) return res.redirect('/login');
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    res.clearCookie('auth_token');
    return res.redirect('/login');
  }
}

// --- LANDING / AUTH ROUTES ---
app.get('/', (req, res) => {
  if (req.cookies.auth_token) return res.redirect('/dashboard');
  res.send(`<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Cloud Wi-Fi Hotspot SaaS | wifi.kalabaria.com</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #0f172a; color: #f8fafc; margin: 0; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 20px; }
    .card { background: #1e293b; padding: 32px; border-radius: 16px; max-width: 440px; width: 100%; box-shadow: 0 10px 25px rgba(0,0,0,0.4); text-align: center; }
    h1 { color: #38bdf8; margin-bottom: 10px; font-size: 24px; }
    p { color: #94a3b8; font-size: 15px; line-height: 1.6; }
    .btn { display: block; width: 100%; padding: 14px; margin-top: 14px; border-radius: 10px; font-weight: bold; text-decoration: none; font-size: 16px; box-sizing: border-box; }
    .btn-primary { background: #0284c7; color: #fff; }
    .btn-outline { border: 1px solid #38bdf8; color: #38bdf8; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Cloud Wi-Fi Hotspot SaaS</h1>
    <p>আপনার OpenWrt রাউটারকে স্মার্ট পেমেন্ট হটস্পটে রূপান্তর করুন। এক ক্লিকে অটো-ইনস্টল এবং বিকাশ/নগদ পেমেন্ট সিস্টেম।</p>
    <a href="/register" class="btn btn-primary">নতুন অ্যাকাউন্ট খুলুন</a>
    <a href="/login" class="btn btn-outline">লগইন করুন</a>
  </div>
</body>
</html>`);
});

app.get('/register', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>রেজিস্ট্রেশন - Cloud Hotspot</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #0f172a; color: #f8fafc; margin: 0; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 20px; }
    .card { background: #1e293b; padding: 28px; border-radius: 16px; max-width: 400px; width: 100%; }
    h2 { color: #38bdf8; margin-top: 0; }
    input { width: 100%; padding: 12px; margin: 8px 0 16px; border-radius: 8px; border: 1px solid #334155; background: #0f172a; color: #fff; box-sizing: border-box; }
    button { width: 100%; padding: 14px; background: #0284c7; color: #fff; border: none; border-radius: 8px; font-weight: bold; font-size: 16px; cursor: pointer; }
    a { color: #38bdf8; text-decoration: none; display: block; text-align: center; margin-top: 16px; }
  </style>
</head>
<body>
  <div class="card">
    <h2>নতুন অ্যাকাউন্ট খুলুন</h2>
    <form method="POST" action="/register">
      <label>আপনার ওয়াইফাই / ব্যবসার নাম</label>
      <input type="text" name="businessName" placeholder="যেমন: Kalabaria Wi-Fi Zone" required>
      <label>ইমেইল ঠিকানা</label>
      <input type="email" name="email" placeholder="you@example.com" required>
      <label>পাসওয়ার্ড</label>
      <input type="password" name="password" placeholder="••••••••" required>
      <button type="submit">অ্যাকাউন্ট তৈরি করুন</button>
    </form>
    <a href="/login">আগে থেকেই অ্যাকাউন্ট আছে? লগইন করুন</a>
  </div>
</body>
</html>`);
});

app.post('/register', async (req, res) => {
  try {
    const { businessName, email, password } = req.body;
    const existing = await User.findOne({ email });
    if (existing) return res.send('<h3>এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা হয়েছে। <a href="/login">লগইন করুন</a></h3>');
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({ businessName, email, password: hashedPassword });
    
    // Create 3 default packages for new user
    await Package.insertMany([
      { userId: user._id, name: '১ ঘণ্টা আনলিমিটেড', price: 10, durationMinutes: 60, speedLimitMbps: 5 },
      { userId: user._id, name: '১ দিন (২৪ ঘণ্টা)', price: 25, durationMinutes: 1440, speedLimitMbps: 8 },
      { userId: user._id, name: '৭ দিন প্যাকেজ', price: 100, durationMinutes: 10080, speedLimitMbps: 10 }
    ]);

    const token = jwt.sign({ id: user._id, email: user.email, businessName: user.businessName }, JWT_SECRET, { expiresIn: '30d' });
    res.cookie('auth_token', token, { httpOnly: true });
    res.redirect('/dashboard');
  } catch (err) {
    res.status(500).send('Registration Error: ' + err.message);
  }
});

app.get('/login', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>লগইন - Cloud Hotspot</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #0f172a; color: #f8fafc; margin: 0; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 20px; }
    .card { background: #1e293b; padding: 28px; border-radius: 16px; max-width: 400px; width: 100%; }
    h2 { color: #38bdf8; margin-top: 0; }
    input { width: 100%; padding: 12px; margin: 8px 0 16px; border-radius: 8px; border: 1px solid #334155; background: #0f172a; color: #fff; box-sizing: border-box; }
    button { width: 100%; padding: 14px; background: #0284c7; color: #fff; border: none; border-radius: 8px; font-weight: bold; font-size: 16px; cursor: pointer; }
    a { color: #38bdf8; text-decoration: none; display: block; text-align: center; margin-top: 16px; }
  </style>
</head>
<body>
  <div class="card">
    <h2>অ্যাডমিন লগইন</h2>
    <form method="POST" action="/login">
      <label>ইমেইল ঠিকানা</label>
      <input type="email" name="email" required>
      <label>পাসওয়ার্ড</label>
      <input type="password" name="password" required>
      <button type="submit">লগইন করুন</button>
    </form>
    <a href="/register">নতুন অ্যাকাউন্ট খুলুন</a>
  </div>
</body>
</html>`);
});

app.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.send('<h3>ইমেইল বা পাসওয়ার্ড ভুল হয়েছে। <a href="/login">আবার চেষ্টা করুন</a></h3>');
    }
    const token = jwt.sign({ id: user._id, email: user.email, businessName: user.businessName }, JWT_SECRET, { expiresIn: '30d' });
    res.cookie('auth_token', token, { httpOnly: true });
    res.redirect('/dashboard');
  } catch (err) {
    res.status(500).send('Login Error: ' + err.message);
  }
});

app.get('/logout', (req, res) => {
  res.clearCookie('auth_token');
  res.redirect('/login');
});

// --- ADMIN DASHBOARD ---
app.get('/dashboard', authMiddleware, async (req, res) => {
  const user = await User.findById(req.user.id);
  const routers = await Router.find({ userId: req.user.id }).sort({ createdAt: -1 });
  const packages = await Package.find({ userId: req.user.id });
  const sessions = await Session.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(20);
  const host = req.get('host');
  const protocol = req.headers['x-forwarded-proto'] || req.protocol;
  const baseUrl = `${protocol}://${host}`;

  const now = new Date();
  const routerRows = routers.map(r => {
    const isOnline = r.lastSeen && (now - new Date(r.lastSeen)) < 120000;
    const cmd = `wget -qO- "${baseUrl}/install.sh?token=${r.token}" | sh`;
    return `
      <div style="background:#0f172a; padding:16px; border-radius:10px; margin-bottom:14px; border:1px solid #334155;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong>${r.name} (${r.model})</strong>
          <span style="padding:4px 10px; border-radius:20px; font-size:12px; font-weight:bold; background:${isOnline ? '#065f46' : '#7f1d1d'}; color:${isOnline ? '#6ee7b7' : '#fca5a5'};">
            ${isOnline ? '● Online' : '● Offline'}
          </span>
        </div>
        <p style="font-size:12px; color:#94a3b8; margin:8px 0 4px;">OpenWrt অটো-ইনস্টল কমান্ড (কপি করে রাউটার টার্মিনালে দিন):</p>
        <div style="display:flex; gap:8px;">
          <input type="text" readonly value='${cmd}' id="cmd_${r._id}" style="flex:1; padding:8px; font-size:12px; background:#1e293b; color:#38bdf8; border:1px solid #475569; border-radius:6px;">
          <button onclick="copyCmd('cmd_${r._id}')" style="padding:8px 14px; background:#0284c7; color:#fff; border:none; border-radius:6px; cursor:pointer; font-weight:bold;">Copy</button>
        </div>
        <div style="margin-top:8px; display:flex; justify-content:space-between; font-size:12px;">
          <a href="/portal?token=${r.token}&mac=AA:BB:CC:11:22:33" target="_blank" style="color:#38bdf8;">পেমেন্ট পেজ প্রিভিউ দেখুন ↗</a>
          <form method="POST" action="/routers/delete/${r._id}" style="margin:0;">
            <button type="submit" style="background:none; border:none; color:#f87171; cursor:pointer; font-size:12px;">মুছে ফেলুন</button>
          </form>
        </div>
      </div>`;
  }).join('');

  const pkgRows = packages.map(p => `
    <div style="display:flex; justify-content:space-between; align-items:center; padding:10px; background:#0f172a; border-radius:8px; margin-bottom:8px;">
      <div><strong>${p.name}</strong> - ৳${p.price} (${p.durationMinutes} মিনিট | ${p.speedLimitMbps} Mbps)</div>
      <form method="POST" action="/packages/delete/${p._id}" style="margin:0;">
        <button type="submit" style="background:#dc2626; color:#fff; border:none; padding:4px 8px; border-radius:4px; cursor:pointer;">X</button>
      </form>
    </div>`).join('');

  const sessionRows = sessions.map(s => `
    <tr>
      <td style="padding:8px; border-bottom:1px solid #334155;">${s.macAddress}</td>
      <td style="padding:8px; border-bottom:1px solid #334155;">${s.packageName || '-'} (৳${s.amount || 0})</td>
      <td style="padding:8px; border-bottom:1px solid #334155;">${s.paymentMethod || '-'} (${s.trxId || '-'})</td>
      <td style="padding:8px; border-bottom:1px solid #334155;">
        ${s.status === 'PENDING' 
          ? `<form method="POST" action="/sessions/approve/${s._id}" style="margin:0;"><button style="background:#16a34a; color:#fff; border:none; padding:4px 8px; border-radius:4px; cursor:pointer;">Approve</button></form>` 
          : `<span style="color:#4ade80;">${s.status}</span>`}
      </td>
    </tr>`).join('');

  res.send(`<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${user.businessName} - Dashboard</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #0f172a; color: #f8fafc; margin: 0; padding: 16px; }
    .container { max-width: 800px; margin: 0 auto; }
    .header { display: flex; justify-content: space-between; align-items: center; background: #1e293b; padding: 16px 20px; border-radius: 12px; margin-bottom: 20px; }
    .card { background: #1e293b; padding: 20px; border-radius: 12px; margin-bottom: 20px; }
    h3 { margin-top: 0; color: #38bdf8; }
    input, select { width: 100%; padding: 10px; margin: 6px 0 12px; border-radius: 8px; border: 1px solid #334155; background: #0f172a; color: #fff; box-sizing: border-box; }
    .btn { padding: 10px 16px; background: #0284c7; color: #fff; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <h2 style="margin:0; font-size:20px; color:#38bdf8;">${user.businessName}</h2>
        <small style="color:#94a3b8;">${user.email}</small>
      </div>
      <a href="/logout" style="color:#f87171; text-decoration:none; font-weight:bold;">লগআউট</a>
    </div>

    <!-- Add Router -->
    <div class="card">
      <h3>+ নতুন রাউটার যুক্ত করুন</h3>
      <form method="POST" action="/routers/add" style="display:flex; gap:10px; flex-wrap:wrap;">
        <input type="text" name="name" placeholder="রাউটারের নাম (যেমন: Bazar Router)" required style="flex:1; min-width:160px; margin:0;">
        <input type="text" name="model" placeholder="মডেল (যেমন: Cudy WR3000S)" required style="flex:1; min-width:160px; margin:0;">
        <button type="submit" class="btn">রাউটার যুক্ত করুন</button>
      </form>
      <div style="margin-top:16px;">${routerRows || '<p style="color:#94a3b8;">এখনো কোনো রাউটার যুক্ত করা হয়নি।</p>'}</div>
    </div>

    <!-- Payment Settings -->
    <div class="card">
      <h3>পেমেন্ট নম্বর সেটিংস (bKash / Nagad)</h3>
      <form method="POST" action="/settings/payment" style="display:flex; gap:10px; flex-wrap:wrap;">
        <input type="text" name="bkashNumber" value="${user.bkashNumber}" placeholder="বিকাশ পার্সোনাল নম্বর" style="flex:1; min-width:150px; margin:0;">
        <input type="text" name="nagadNumber" value="${user.nagadNumber}" placeholder="নগদ পার্সোনাল নম্বর" style="flex:1; min-width:150px; margin:0;">
        <button type="submit" class="btn">সেভ করুন</button>
      </form>
    </div>

    <!-- Packages -->
    <div class="card">
      <h3>ইন্টারনেট প্যাকেজ সমূহ</h3>
      <form method="POST" action="/packages/add" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(120px, 1fr)); gap:8px; margin-bottom:14px;">
        <input type="text" name="name" placeholder="প্যাকেজের নাম" required style="margin:0;">
        <input type="number" name="price" placeholder="দাম (টাকা)" required style="margin:0;">
        <input type="number" name="durationMinutes" placeholder="সময় (মিনিট)" required style="margin:0;">
        <input type="number" name="speedLimitMbps" placeholder="স্পিড (Mbps)" value="5" required style="margin:0;">
        <button type="submit" class="btn">যোগ করুন</button>
      </form>
      ${pkgRows}
    </div>

    <!-- Active / Pending Users -->
    <div class="card" style="overflow-x:auto;">
      <h3>কাস্টমার পেমেন্ট ও সেশন তালিকা</h3>
      <table>
        <thead>
          <tr style="text-align:left; color:#94a3b8;">
            <th style="padding:8px;">MAC Address</th>
            <th style="padding:8px;">প্যাকেজ</th>
            <th style="padding:8px;">পেমেন্ট / TrxID</th>
            <th style="padding:8px;">স্ট্যাটাস</th>
          </tr>
        </thead>
        <tbody>${sessionRows || '<tr><td colspan="4" style="padding:10px; color:#94a3b8;">কোনো কাস্টমার ডেটা নেই।</td></tr>'}</tbody>
      </table>
    </div>
  </div>
  <script>
    function copyCmd(id) {
      const el = document.getElementById(id);
      el.select();
      el.setSelectionRange(0, 99999);
      navigator.clipboard.writeText(el.value);
      alert('কমান্ড কপি হয়েছে! এখন OpenWrt রাউটারের টার্মিনালে পেস্ট করুন।');
    }
  </script>
</body>
</html>`);
});

app.post('/routers/add', authMiddleware, async (req, res) => {
  const token = crypto.randomBytes(12).toString('hex');
  await Router.create({ userId: req.user.id, name: req.body.name, model: req.body.model, token });
  res.redirect('/dashboard');
});

app.post('/routers/delete/:id', authMiddleware, async (req, res) => {
  await Router.deleteOne({ _id: req.params.id, userId: req.user.id });
  res.redirect('/dashboard');
});

app.post('/settings/payment', authMiddleware, async (req, res) => {
  await User.updateOne({ _id: req.user.id }, { bkashNumber: req.body.bkashNumber, nagadNumber: req.body.nagadNumber });
  res.redirect('/dashboard');
});

app.post('/packages/add', authMiddleware, async (req, res) => {
  await Package.create({
    userId: req.user.id,
    name: req.body.name,
    price: Number(req.body.price),
    durationMinutes: Number(req.body.durationMinutes),
    speedLimitMbps: Number(req.body.speedLimitMbps)
  });
  res.redirect('/dashboard');
});

app.post('/packages/delete/:id', authMiddleware, async (req, res) => {
  await Package.deleteOne({ _id: req.params.id, userId: req.user.id });
  res.redirect('/dashboard');
});

app.post('/sessions/approve/:id', authMiddleware, async (req, res) => {
  const session = await Session.findOne({ _id: req.params.id, userId: req.user.id });
  if (session) {
    session.status = 'ACTIVE';
    await session.save();
  }
  res.redirect('/dashboard');
});

// --- OPENWRT AUTO-INSTALL SCRIPT ---
app.get('/install.sh', async (req, res) => {
  const { token } = req.query;
  const router = await Router.findOne({ token });
  if (!router) return res.status(404).send('echo "Invalid Router Token!"');

  const host = req.get('host');
  const protocol = req.headers['x-forwarded-proto'] || req.protocol;
  const baseUrl = `${protocol}://${host}`;

  res.setHeader('Content-Type', 'text/plain');
  res.send(`#!/bin/sh
echo "=========================================="
echo " Starting Cloud Hotspot Setup for: ${router.name}"
echo "=========================================="

opkg update
opkg install curl opennds

# Configure openNDS Forwarding Authentication Service (FAS)
uci set opennds.@opennds[0].enabled='1'
uci set opennds.@opennds[0].fasport='443'
uci set opennds.@opennds[0].fasremoteip='${host}'
uci set opennds.@opennds[0].fasremotefqdn='${host}'
uci set opennds.@opennds[0].faspath='/portal?token=${token}'
uci set opennds.@opennds[0].fas_secure_enabled='0'
uci commit opennds

# Create Sync & Heartbeat Script
cat << 'EOF' > /usr/bin/hotspot_sync.sh
#!/bin/sh
SERVER="${baseUrl}"
TOKEN="${token}"

# Send Heartbeat & Fetch Active MACs
ACTIVE_MACS=$(curl -s "$SERVER/api/sync?token=$TOKEN")

for MAC in $ACTIVE_MACS; do
  ndsctl auth "$MAC" >/dev/null 2>&1
done
EOF

chmod +x /usr/bin/hotspot_sync.sh

# Add to Crontab (runs every 1 minute)
(crontab -l 2>/dev/null | grep -v "hotspot_sync.sh"; echo "* * * * * /usr/bin/hotspot_sync.sh") | crontab -

/etc/init.d/cron restart
/etc/init.d/opennds restart
/usr/bin/hotspot_sync.sh

echo "=========================================="
echo " SUCCESS! Router Connected to Cloud SaaS!"
echo "=========================================="
`);
});

// --- ROUTER SYNC & HEARTBEAT API ---
app.get('/api/sync', async (req, res) => {
  const { token } = req.query;
  const router = await Router.findOne({ token });
  if (!router) return res.status(404).send('');

  router.status = 'Online';
  router.lastSeen = new Date();
  await router.save();

  const now = new Date();
  await Session.updateMany({ routerToken: token, status: 'ACTIVE', expiresAt: { $lte: now } }, { status: 'EXPIRED' });

  const activeSessions = await Session.find({ routerToken: token, status: 'ACTIVE', expiresAt: { $gt: now } });
  const macList = activeSessions.map(s => s.macAddress).join('\n');
  res.setHeader('Content-Type', 'text/plain');
  res.send(macList);
});

// --- CUSTOMER CAPTIVE PORTAL (PAYMENT PAGE) ---
app.get('/portal', async (req, res) => {
  const { token, mac, clientip } = req.query;
  const router = await Router.findOne({ token });
  if (!router) return res.send('<h3>Invalid Hotspot Configuration</h3>');

  const owner = await User.findById(router.userId);
  const packages = await Package.find({ userId: router.userId });
  const clientMac = mac || 'UNKNOWN_MAC';

  const pkgOptions = packages.map(p => `
    <div class="pkg" onclick="selectPkg('${p._id}', '${p.name}', ${p.price})">
      <div><strong>${p.name}</strong><br><small>${p.speedLimitMbps} Mbps স্পিড</small></div>
      <div style="font-size:18px; font-weight:bold; color:#38bdf8;">৳${p.price}</div>
    </div>`).join('');

  res.send(`<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${owner.businessName} - Wi-Fi Login</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #0f172a; color: #f8fafc; margin: 0; padding: 16px; display: flex; justify-content: center; }
    .box { max-width: 420px; width: 100%; background: #1e293b; padding: 24px; border-radius: 16px; }
    h2 { color: #38bdf8; text-align: center; margin-top: 0; }
    .pkg { display: flex; justify-content: space-between; align-items: center; background: #0f172a; padding: 14px; border-radius: 10px; margin-bottom: 10px; border: 2px solid #334155; cursor: pointer; }
    .pkg:hover { border-color: #38bdf8; }
    input, select { width: 100%; padding: 12px; margin: 6px 0 14px; border-radius: 8px; border: 1px solid #334155; background: #0f172a; color: #fff; box-sizing: border-box; }
    button { width: 100%; padding: 14px; background: #16a34a; color: #fff; border: none; border-radius: 10px; font-weight: bold; font-size: 16px; cursor: pointer; }
    .pay-info { background: #0f172a; padding: 12px; border-radius: 8px; font-size: 14px; margin-bottom: 14px; border-left: 4px solid #38bdf8; }
  </style>
</head>
<body>
  <div class="box">
    <h2>${owner.businessName}</h2>
    <p style="text-align:center; color:#94a3b8; font-size:13px;">আপনার ডিভাইস MAC: ${clientMac}</p>
    
    <h4>১. পছন্দমতো প্যাকেজ বেছে নিন:</h4>
    ${pkgOptions}

    <div id="paySection" style="display:none; margin-top:16px;">
      <div class="pay-info">
        <strong>নির্বাচিত প্যাকেজ:</strong> <span id="selName"></span> (৳<span id="selPrice"></span>)<br><br>
        নিচের নম্বরে <strong>Send Money</strong> করুন:<br>
        • bKash: <strong>${owner.bkashNumber || 'নম্বর যুক্ত করা হয়নি'}</strong><br>
        • Nagad: <strong>${owner.nagadNumber || 'নম্বর যুক্ত করা হয়নি'}</strong>
      </div>

      <form method="POST" action="/portal/buy">
        <input type="hidden" name="token" value="${token}">
        <input type="hidden" name="macAddress" value="${clientMac}">
        <input type="hidden" name="packageId" id="pkgIdInput">
        
        <label>পেমেন্ট মাধ্যম</label>
        <select name="paymentMethod">
          <option value="bKash">bKash</option>
          <option value="Nagad">Nagad</option>
        </select>

        <label>Transaction ID (TrxID) লিখুন</label>
        <input type="text" name="trxId" placeholder="যেমন: 9H7G6F5D4E" required>

        <button type="submit">পেমেন্ট কনফার্ম ও ইন্টারনেট চালু করুন</button>
      </form>
    </div>
  </div>
  <script>
    function selectPkg(id, name, price) {
      document.getElementById('paySection').style.display = 'block';
      document.getElementById('pkgIdInput').value = id;
      document.getElementById('selName').innerText = name;
      document.getElementById('selPrice').innerText = price;
    }
  </script>
</body>
</html>`);
});

app.post('/portal/buy', async (req, res) => {
  const { token, macAddress, packageId, paymentMethod, trxId } = req.body;
  const router = await Router.findOne({ token });
  const pkg = await Package.findById(packageId);
  if (!router || !pkg) return res.send('Invalid Request');

  const expiresAt = new Date(Date.now() + pkg.durationMinutes * 60000);
  await Session.create({
    userId: router.userId,
    routerToken: token,
    macAddress,
    packageName: pkg.name,
    amount: pkg.price,
    paymentMethod,
    trxId,
    speedLimitMbps: pkg.speedLimitMbps,
    expiresAt,
    status: 'ACTIVE' // Instant activation (admin can also review in dashboard)
  });

  res.send(`<!DOCTYPE html>
<html lang="bn">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>সফল হয়েছে</title></head>
<body style="font-family:system-ui; background:#0f172a; color:#fff; text-align:center; padding:40px;">
  <h2 style="color:#4ade80;">✓ পেমেন্ট গৃহীত হয়েছে!</h2>
  <p>আপনার ইন্টারনেট সংযোগ আগামী ১ মিনিটের মধ্যে স্বয়ংক্রিয়ভাবে চালু হয়ে যাবে।</p>
  <p style="color:#94a3b8;">প্যাকেজ: ${pkg.name} | মেয়াদ: ${pkg.durationMinutes} মিনিট</p>
</body>
</html>`);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Cloud Hotspot SaaS Server running on port ${PORT}`));
