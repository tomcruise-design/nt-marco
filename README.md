# Marco Proxy — nt.rarestudy.in

## Kya karta hai:
- "nt.rarestudy.site" → "Powered by Marco" (header + poore page mein)
- Telegram "Join Channel" popup → t.me/pwmarco redirect
- Saare t.me/* links → t.me/pwmarco

---

## Local PC pe run karo:

```bash
# Step 1: Node.js install karo (nodejs.org)

# Step 2: Dependencies install karo
npm install

# Step 3: Server start karo
npm start

# Step 4: Browser mein kholo
# http://localhost:3000
```

---

## FREE Deploy — Railway.app (Recommended):

1. railway.app pe account banao (GitHub se login)
2. "New Project" → "Deploy from GitHub repo"
3. Yeh folder upload karo (ya GitHub pe push karo)
4. Auto-deploy hoga, URL milega jaise: `https://marco-proxy-xyz.railway.app`

---

## FREE Deploy — Render.com:

1. render.com pe account banao
2. "New Web Service" → GitHub repo connect karo
3. Build Command: `npm install`
4. Start Command: `npm start`
5. Free URL milega

---

## Files:
- `server.js` — Main proxy server
- `package.json` — Dependencies
