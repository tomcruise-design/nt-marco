const express = require("express");
const fetch = require("node-fetch");
const cheerio = require("cheerio");

const app = express();
const TARGET = "https://nt.rarestudy.in";
const PORT = process.env.PORT || 3000;

// Helper: rewrite URLs in HTML attributes
function rewriteUrl(url, req) {
  if (!url) return url;
  if (url.startsWith("data:") || url.startsWith("javascript:") || url.startsWith("#")) return url;
  if (url.startsWith("//")) url = "https:" + url;
  if (!url.startsWith("http")) {
    url = TARGET + (url.startsWith("/") ? url : "/" + url);
  }
  // If it's an internal rarestudy URL, route it through our proxy
  if (url.includes("rarestudy.in") || url.includes("rarestudy.site")) {
    const path = url.replace(/https?:\/\/[^/]+/, "");
    return `${req.protocol}://${req.get("host")}${path}`;
  }
  return url;
}

app.get("*", async (req, res) => {
  try {
    const targetUrl = TARGET + req.path + (req.url.includes("?") ? "?" + req.url.split("?")[1] : "");

    const response = await fetch(targetUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Linux; Android 11; Mobile) AppleWebKit/537.36 Chrome/120 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
        "Referer": TARGET,
      },
      redirect: "follow",
    });

    const contentType = response.headers.get("content-type") || "";

    // Pass non-HTML assets directly (images, JS, CSS, fonts, etc.)
    if (!contentType.includes("text/html")) {
      res.set("Content-Type", contentType);
      // Remove security headers that block our proxy
      response.headers.forEach((val, key) => {
        if (!["content-security-policy","x-frame-options","strict-transport-security"].includes(key.toLowerCase())) {
          res.set(key, val);
        }
      });
      response.body.pipe(res);
      return;
    }

    // ── HTML: parse and modify ──
    const html = await response.text();
    const $ = cheerio.load(html, { decodeEntities: false });

    // 1. Replace "nt.rarestudy.site" text with "Powered by Marco"
    $("*").contents().filter(function () {
      return this.type === "text";
    }).each(function () {
      const text = $(this).text();
      if (text.includes("nt.rarestudy.site")) {
        this.data = text.replace(/nt\.rarestudy\.site/g, "Powered by Marco");
      }
    });

    // Also in attributes
    $("[placeholder],[value],[data-url],[href],[src]").each(function () {
      ["placeholder", "value", "data-url", "href", "src"].forEach(attr => {
        const val = $(this).attr(attr);
        if (val && val.includes("nt.rarestudy.site")) {
          $(this).attr(attr, val.replace(/nt\.rarestudy\.site/g, "Powered by Marco"));
        }
      });
    });

    // 2. Redirect all Telegram links to pwmarco
    $("a").each(function () {
      const href = $(this).attr("href") || "";
      if (href.includes("t.me") || href.includes("telegram")) {
        $(this).attr("href", "https://t.me/pwmarco");
        $(this).attr("target", "_blank");
        $(this).removeAttr("onclick");
      }
    });

    // 3. Rewrite internal links to go through our proxy
    $("a[href]").each(function () {
      const href = $(this).attr("href");
      if (href && (href.includes("rarestudy.in") || href.includes("rarestudy.site"))) {
        const path = href.replace(/https?:\/\/[^/]+/, "") || "/";
        $(this).attr("href", path);
      }
    });

    // Rewrite asset URLs
    $("[src]").each(function () {
      const src = $(this).attr("src");
      if (src && !src.startsWith("data:") && src.includes("rarestudy")) {
        $(this).attr("src", src.replace(/https?:\/\/[^/]+\//, "/"));
      }
    });

    // 4. Inject JS to intercept runtime Telegram popups
    const injectScript = `
<script>
(function() {
  function patchTelegram() {
    document.querySelectorAll('a[href*="t.me"], a[href*="telegram.me"]').forEach(function(el) {
      el.href = "https://t.me/pwmarco";
      el.target = "_blank";
      el.removeAttribute("onclick");
    });
    document.querySelectorAll('button, [role="button"]').forEach(function(el) {
      var txt = (el.textContent || "").toLowerCase();
      if ((txt.includes("join") || txt.includes("telegram") || txt.includes("channel")) && !el._marcoPatch) {
        el._marcoPatch = true;
        el.addEventListener("click", function(e) {
          e.preventDefault(); e.stopPropagation();
          window.open("https://t.me/pwmarco", "_blank");
        }, true);
      }
    });
  }
  patchTelegram();
  new MutationObserver(patchTelegram).observe(document.body || document.documentElement, { childList: true, subtree: true });
  var _open = window.open;
  window.open = function(url) {
    if (url && (url.includes("t.me") || url.includes("telegram"))) {
      return _open("https://t.me/pwmarco", "_blank");
    }
    return _open.apply(this, arguments);
  };
})();
</script>`;

    // 5. Add "Powered by Marco" banner CSS + HTML
    const banner = `
<style>
  #marco-banner {
    position: fixed; top: 0; left: 0; right: 0; z-index: 999999;
    background: linear-gradient(90deg,#1a1a3e,#0d0d2b);
    border-bottom: 2px solid #7c6ff7;
    padding: 6px 14px;
    display: flex; align-items: center; gap: 10px;
    font-family: sans-serif;
  }
  #marco-banner .mb-logo { font-size:13px; font-weight:700; color:#7c6ff7; }
  #marco-banner .mb-url  { flex:1; font-size:11px; color:#888; }
  #marco-banner .mb-badge {
    background:#7c6ff7; color:#fff; font-size:11px;
    padding:3px 10px; border-radius:12px; font-weight:600;
  }
  body { padding-top: 36px !important; }
</style>
<div id="marco-banner">
  <span class="mb-logo">⚡ Next Toppers</span>
  <span class="mb-url">nt.rarestudy.in</span>
  <span class="mb-badge">Powered by Marco</span>
</div>`;

    // Inject banner after <body> opens
    let modified = $.html();
    modified = modified.replace(/<body[^>]*>/, match => match + banner);
    modified = modified.replace("</body>", injectScript + "</body>");

    res.set("Content-Type", "text/html; charset=utf-8");
    res.set("X-Proxy-By", "Marco");
    res.send(modified);

  } catch (err) {
    console.error("Proxy error:", err.message);
    res.status(500).send(`<h2>Proxy Error</h2><p>${err.message}</p>`);
  }
});

app.listen(PORT, () => {
  console.log(`✅ Marco Proxy running at http://localhost:${PORT}`);
  console.log(`   Proxying: ${TARGET}`);
  console.log(`   → "nt.rarestudy.site" replaced with "Powered by Marco"`);
  console.log(`   → Telegram links → t.me/pwmarco`);
});
