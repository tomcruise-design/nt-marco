const express = require("express");
const fetch = require("node-fetch");
const cheerio = require("cheerio");

const app = express();
const TARGET = "https://nt.rarestudy.in";
const PORT = process.env.PORT || 3000;

// Forward ALL requests (HTML + API + assets)
app.use(async (req, res) => {
  try {
    const targetUrl = TARGET + req.url;

    const headers = {
      "User-Agent": "Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 Chrome/120 Safari/537.36",
      "Accept": req.headers["accept"] || "*/*",
      "Accept-Language": "en-US,en;q=0.9",
      "Referer": TARGET + "/",
      "Origin": TARGET,
    };

    // Forward auth/cookie headers from client
    if (req.headers["authorization"]) headers["authorization"] = req.headers["authorization"];
    if (req.headers["cookie"]) headers["cookie"] = req.headers["cookie"];
    if (req.headers["content-type"]) headers["content-type"] = req.headers["content-type"];

    // Get body for POST/PUT
    let body = undefined;
    if (["POST","PUT","PATCH"].includes(req.method)) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      body = Buffer.concat(chunks);
    }

    const response = await fetch(targetUrl, {
      method: req.method,
      headers,
      body,
      redirect: "follow",
    });

    const contentType = response.headers.get("content-type") || "";

    // Copy safe response headers
    const skipHeaders = ["content-security-policy","x-frame-options","strict-transport-security","content-encoding","transfer-encoding"];
    response.headers.forEach((val, key) => {
      if (!skipHeaders.includes(key.toLowerCase())) {
        res.set(key, val);
      }
    });
    res.set("Access-Control-Allow-Origin", "*");

    // Only modify HTML — pass everything else raw
    if (!contentType.includes("text/html")) {
      res.status(response.status);
      response.body.pipe(res);
      return;
    }

    // ── HTML rewriting ──
    const html = await response.text();
    const $ = cheerio.load(html, { decodeEntities: false });

    // 1. Replace "nt.rarestudy.site" text nodes → "Powered by Marco"
    $("*").contents().filter(function() {
      return this.type === "text";
    }).each(function() {
      if (this.data && this.data.includes("nt.rarestudy.site")) {
        this.data = this.data.replace(/nt\.rarestudy\.site/g, "Powered by Marco");
      }
    });
    $("*").each(function() {
      ["placeholder","value","data-url","content"].forEach(attr => {
        const v = $(this).attr(attr);
        if (v && v.includes("nt.rarestudy.site")) {
          $(this).attr(attr, v.replace(/nt\.rarestudy\.site/g, "Powered by Marco"));
        }
      });
    });

    // 2. Redirect all Telegram links → pwmarco
    $("a[href]").each(function() {
      const href = $(this).attr("href") || "";
      if (href.includes("t.me") || href.includes("telegram")) {
        $(this).attr("href", "https://t.me/pwmarco");
        $(this).attr("target", "_blank");
        $(this).removeAttr("onclick");
      }
    });

    // 3. Inject runtime patch script
    const inject = `<script>
(function(){
  function patch(){
    document.querySelectorAll('a[href*="t.me"],a[href*="telegram"]').forEach(function(el){
      el.href="https://t.me/pwmarco"; el.target="_blank"; el.removeAttribute("onclick");
    });
    document.querySelectorAll('button,[role="button"]').forEach(function(el){
      var t=(el.textContent||"").toLowerCase();
      if(!el._mp && (t.includes("join")||t.includes("telegram")||t.includes("channel"))){
        el._mp=true;
        el.addEventListener("click",function(e){e.preventDefault();e.stopPropagation();window.open("https://t.me/pwmarco","_blank");},true);
      }
    });
  }
  patch();
  new MutationObserver(patch).observe(document.documentElement,{childList:true,subtree:true});
  var _op=window.open;
  window.open=function(u){
    if(u&&(u.includes("t.me")||u.includes("telegram")))return _op("https://t.me/pwmarco","_blank");
    return _op.apply(this,arguments);
  };
})();
</script>`;

    // 4. Small clean banner — just "Powered by Marco" badge, no URL shown
    const banner = `<style>
#_mb{position:fixed;top:0;right:0;z-index:2147483647;
background:#7c6ff7;color:#fff;font-size:12px;font-weight:700;
padding:4px 12px;border-bottom-left-radius:10px;
font-family:sans-serif;letter-spacing:.3px;pointer-events:none;}
</style>
<div id="_mb">⚡ Powered by Marco</div>`;

    let out = $.html();
    out = out.replace(/<body[^>]*>/, m => m + banner);
    out = out.replace("</body>", inject + "</body>");

    res.status(response.status).set("Content-Type","text/html;charset=utf-8").send(out);

  } catch(err) {
    console.error(err.message);
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => console.log(`Marco Proxy → http://localhost:${PORT}`));
