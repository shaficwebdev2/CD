// CareDesk License Key Generator Server
// Deploy this on Render.com (free tier) — only YOU access this
// Set environment variable: ADMIN_PASSWORD=your-secret-password

const http = require('http');
const url = require('url');

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'changeme123';
const PORT = process.env.PORT || 3000;

// ── SAME CHECKSUM ALGORITHM AS caredesk.html ─────────────────────────────────
function generateChecksum(clinicCode, dateStr){
  const raw = 'CD' + clinicCode + dateStr + 'SHAFIC2025';
  let h = 0x811c9dc5;
  for(let i = 0; i < raw.length; i++){
    h ^= raw.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return chars[h%32] + chars[(h>>5)%32] + chars[(h>>10)%32] + chars[(h>>15)%32];
}

function generateKey(clinicName, expiryDate){
  // Clean clinic name → short code (max 6 chars, uppercase, letters only)
  const clinicCode = clinicName
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 6)
    .padEnd(3, 'X');

  // Format date as YYYYMMDD — parse parts directly to avoid UTC/local timezone issues
  const parts = expiryDate.split('-');
  if(parts.length !== 3) throw new Error('Date must be YYYY-MM-DD');
  const dateStr = parts[0] + parts[1].padStart(2,'0') + parts[2].padStart(2,'0');

  const checksum = generateChecksum(clinicCode, dateStr);
  return `CD-${clinicCode}-${dateStr}-${checksum}`;
}

// ── SERVER ────────────────────────────────────────────────────────────────────
const server = http.createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if(req.method === 'OPTIONS'){ res.writeHead(204); res.end(); return; }

  const parsed = url.parse(req.url, true);

  // Health check
  if(parsed.pathname === '/' && req.method === 'GET'){
    res.writeHead(200);
    res.end(JSON.stringify({ status: 'CareDesk KeyGen running' }));
    return;
  }

  // Key generation endpoint
  if(parsed.pathname === '/generate' && req.method === 'POST'){
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const data = JSON.parse(body);
        const { clinic, expiry, password } = data;

        // Auth check
        if(password !== ADMIN_PASSWORD){
          res.writeHead(401);
          res.end(JSON.stringify({ error: 'Wrong password' }));
          return;
        }

        // Validate inputs
        if(!clinic || !expiry){
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'clinic and expiry are required' }));
          return;
        }

        // Check expiry is in the future (compare date strings directly)
        const todayStr = new Date().toISOString().slice(0,10).replace(/-/g,'');
        const expiryStr = expiry.replace(/-/g,'');
        if(expiryStr <= todayStr){
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Expiry date must be in the future' }));
          return;
        }

        const key = generateKey(clinic, expiry);
        const expiryFmt = new Date(expiry).toDateString();

        res.writeHead(200);
        res.end(JSON.stringify({
          key,
          clinic,
          expires: expiryFmt,
          message: `License key for ${clinic} valid until ${expiryFmt}`
        }));

      } catch(e){
        res.writeHead(500);
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  res.writeHead(404);
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(PORT, () => {
  console.log(`CareDesk KeyGen running on port ${PORT}`);
});
