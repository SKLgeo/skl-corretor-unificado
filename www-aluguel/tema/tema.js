// Visual novo (12/2026): temas Dia e Noite. Só liga quando a marca pede: window.SKL_MARCA.visual === "novo" (marca.js).
// Cliente sem essa chave continua exatamente com o visual de antes (nenhum arquivo daqui age).
// Escolha por aparelho: dia (padrão) | noite | auto (segue o aparelho). Carregado no <head>, antes de a tela aparecer.
(function () {
    "use strict";
    const raiz = document.documentElement, marca = window.SKL_MARCA || {};
    if (marca.visual !== "novo") return;
    const CHAVE = "tema_visual", escuro = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : null;
    let documento = false, imprimindo = false;
    const ler = () => { try { const v = localStorage.getItem(CHAVE); return /^(dia|noite|auto)$/.test(v) ? v : "dia"; } catch { return "dia"; } };
    const atual = () => { const v = ler(); return v === "auto" ? (escuro && escuro.matches ? "noite" : "dia") : v; };

    // recibos, contratos, propostas, relatórios e PDF: enquanto abertos, a tela volta às cores originais (papel é sempre claro)
    function aplicar() {
        if (documento || imprimindo) { raiz.removeAttribute("data-tema"); raiz.removeAttribute("data-visual"); return; }
        const t = atual();
        raiz.dataset.visual = "novo"; raiz.dataset.tema = t;
        const m = document.querySelector('meta[name="theme-color"]'); if (m && marca.cor_barra !== false) m.content = (marca.cor_barra && marca.cor_barra[t]) || (t === "noite" ? "#070f1c" : "#0d4fc0");
        document.querySelectorAll("[data-tema-botao]").forEach(b => { b.title = b.ariaLabel = t === "noite" ? "Mudar para o Dia" : "Mudar para a Noite"; });
        document.querySelectorAll("[data-tema-op]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.temaOp === ler())));
    }
    function definir(v) {
        try { localStorage.setItem(CHAVE, v); } catch {}
        aplicar();
        window.dispatchEvent(new CustomEvent("skl-tema", { detail: atual() }));
    }
    aplicar();
    if (escuro && escuro.addEventListener) escuro.addEventListener("change", () => { if (ler() === "auto") definir("auto"); });
    window.addEventListener("storage", e => { if (e.key === CHAVE) aplicar(); });
    window.addEventListener("beforeprint", () => { imprimindo = true; aplicar(); });
    window.addEventListener("afterprint", () => { imprimindo = false; aplicar(); });

    const SOL = '<svg class="ico ico-sol" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>';
    const LUA = '<svg class="ico ico-lua" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.2A8.6 8.6 0 0 1 9.8 3.5a8.6 8.6 0 1 0 10.7 10.7z"/></svg>';
    function montar() {
        const ver = () => {
            const rel = document.getElementById("rm-overlay"); // pré-visualização dos relatórios de Vendas
            if (rel && !rel.dataset.temaVe) { rel.dataset.temaVe = "1"; new MutationObserver(ver).observe(rel, { attributes: true, attributeFilter: [ "class" ] }); }
            const d = !!(rel && rel.classList.contains("aberto")) || /(^|\s)(fin-imprimindo|ind-imprimindo|imprimindo-fiscal|imprimindo)(\s|$)/.test(document.body.className);
            if (d !== documento) { documento = d; aplicar(); }
        };
        new MutationObserver(ver).observe(document.body, { attributes: true, attributeFilter: [ "class" ], childList: true });
        const login = document.getElementById("loginView") || document.getElementById("authView");
        const escolha = document.getElementById("chooserView"); // entrada do Unificado: escolha de linha
        for (const area of [ document.querySelector(".connection-area") || document.querySelector(".header-actions") || document.getElementById("sinoBotao") || document.querySelector("[data-tema-lugar]"), login, escolha ]) {
            if (!area) continue;
            const b = document.createElement("button");
            b.type = "button"; b.className = (area.id === "sinoBotao" ? "sino" : area.matches(".header-actions") ? "header-button" : "secondary-button") + " tema-botao" + (area === login || area === escolha ? " tema-entrada" : ""); b.dataset.temaBotao = "1"; b.innerHTML = SOL + LUA;
            b.addEventListener("click", () => definir(atual() === "noite" ? "dia" : "noite"));
            if (area.id === "sinoBotao") area.before(b); // SKL Processos: ao lado do sino
            else if (area.hasAttribute("data-tema-lugar")) area.append(b); // páginas públicas: no fim do topo
            else area.insertBefore(b, area === login || area === escolha ? null : area.firstChild);
        }
        const painel = () => `<div class="tema-opcoes" role="group" aria-label="Aparência">
                  <button type="button" data-tema-op="dia"><i class="tema-amostra dia"></i>${SOL}Dia</button>
                  <button type="button" data-tema-op="noite"><i class="tema-amostra noite"></i>${LUA}Noite</button>
                  <button type="button" data-tema-op="auto"><i class="tema-amostra auto"></i>Automático</button></div>`;
        window.SKLTema.painel = painel; window.SKLTema.aplicar = aplicar;
        // Configurações da Central; no corretor de Vendas, a janela "Minha conta" (lotes e prédio)
        for (const grade of document.querySelectorAll("#page-settings .settings-grid, #accountDialog .dialog-body, #vtAccountDialog .dialog-body, #commercialDialog .dialog-body")) {
            const conta = !grade.matches(".settings-grid"), p = document.createElement(conta ? "section" : "div");
            if (!conta) p.id = "temaPanel"; p.className = conta ? "admin-card tema-cartao" : "panel form-panel";
            p.innerHTML = `<span class="eyebrow">APARÊNCIA</span><h2>Dia ou Noite</h2><p>Escolha como a tela aparece neste aparelho. Documentos e impressões saem sempre claros.</p>
                ${painel()}`;
            p.addEventListener("click", e => { const b = e.target.closest("[data-tema-op]"); if (b) definir(b.dataset.temaOp); });
            const depois = conta && grade.querySelector("section"); // na conta, logo depois da foto
            if (depois) depois.after(p); else grade.insertBefore(p, conta ? null : grade.firstChild);
        }
        aplicar();
    }
    // cor da marca sem o tema, para documentos montados enquanto a tela está no Dia/Noite
    function corOriginal(nome) {
        const t = raiz.dataset.tema, v = raiz.dataset.visual;
        raiz.removeAttribute("data-tema"); raiz.removeAttribute("data-visual");
        const c = getComputedStyle(raiz).getPropertyValue(nome);
        if (v) { raiz.dataset.visual = v; raiz.dataset.tema = t; }
        return c;
    }
    window.SKLTema = { corOriginal, atual, definir, escolha: ler };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", montar); else montar();
})();
