// Learning Traces – Impressum (für alle drei Oberflächen). Der Text liegt in der Datenbank und ist öffentlich lesbar.
(function () {
  const C = window.LS_CONFIG;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const link = (t) => esc(t).replace(/(https?:\/\/[^\s<]+[^\s<.,;)])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/([\w.+-]+@[\w-]+(\.[\w-]+)+)/g, '<a href="mailto:$1">$1</a>');
  let dlg;
  async function open(e) {
    e?.preventDefault();
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.style.cssText = "max-width:min(620px,92vw);width:100%;border:1px solid #E4DED4;border-radius:16px;padding:26px 26px 20px;background:#fff;color:#1F2A30;font:400 16px/1.55 Inter,system-ui,Arial,sans-serif";
      dlg.innerHTML = '<h2 style="margin:0 0 14px;font-size:24px">Impressum</h2><div id="ltImpBody" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:62vh;overflow:auto"></div><form method="dialog" style="margin-top:18px;text-align:right"><button class="btn ghost">Schließen</button></form>';
      document.body.appendChild(dlg);
    }
    const b = dlg.querySelector("#ltImpBody"); b.textContent = "Lade …"; dlg.showModal();
    try {
      const r = await fetch(C.SUPABASE_URL + "/rest/v1/esm_imprint?id=eq.1&select=body,updated_at", { headers: { apikey: C.SUPABASE_KEY } });
      const j = await r.json(); const t = (j[0]?.body || "").trim();
      b.innerHTML = t ? link(t) + '<p style="color:#5C6771;font-size:13px;margin:18px 0 0">Stand: ' + new Date(j[0].updated_at).toLocaleDateString("de-AT") + "</p>" : "Das Impressum wurde noch nicht hinterlegt.";
    } catch { b.textContent = "Das Impressum konnte nicht geladen werden. Bitte später erneut versuchen."; }
  }
  window.ltImprint = open;
  document.addEventListener("click", (e) => { if (e.target.closest?.("[data-imprint]")) open(e); });
  if (document.body.dataset.imprintFooter !== "off") {
    const p = document.createElement("p");
    p.style.cssText = "text-align:center;font:400 13px Inter,system-ui,Arial,sans-serif;margin:8px 0 0;padding:6px 0 " + (document.body.dataset.imprintPad || "22") + "px";
    p.innerHTML = '<a href="#" data-imprint style="color:#5C6771">Impressum</a>';
    document.body.appendChild(p);
  }
})();
