// Painel visual da imobiliária (botão "📊 Painel" no topo, só Central/admin/gestor/financeiro). Abre por cima do app,
// em tela cheia, e mostra os números do período em cartões: VGV, negócios, comissões por mês, calendário de vencimentos,
// margem, metas da equipe, venda × locação, VGC por corretor, pendências (com baixa e data programada ali mesmo),
// despesas por plano de contas (barras ou pizza), funil de conversão com meta e segmento que mais fecha.
// Cada quadro tem os próprios botões de período (semana, mês, trimestre, ano...); o seletor do topo muda todos.
// Os números vêm das mesmas funções do Financeiro e das Metas (fin_indicadores_imobiliaria, metas_painel) e dos
// negócios carregados pelo CRM. Gráficos em SVG desenhados aqui (sem biblioteca), com dica ao passar o mouse e tabela.
(function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const h = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    // cores da marca do cliente (as mesmas do app: --navy = principal, --gold = destaque); s3 = a principal mais clara
    const COR = { s1: "#003E67", s2: "#FF7433", s3: "#4F86B0" };
    function hex(c) { const m = String(c || "").trim().match(/^#([0-9a-f]{6})$/i); return m ? "#" + m[1] : null; }
    function clarear(c, t) { const n = parseInt(c.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, f = x => Math.round(x + (255 - x) * t).toString(16).padStart(2, "0"); return "#" + f(r) + f(g) + f(b); }
    function coresDaMarca() {
        const css = getComputedStyle(document.documentElement);
        const p = hex(css.getPropertyValue("--navy")) || COR.s1, d = hex(css.getPropertyValue("--gold")) || COR.s2;
        COR.s1 = p; COR.s2 = d; COR.s3 = clarear(p, 0.38);
        const raiz = $("painelGestao");
        raiz.style.setProperty("--pg-s1", COR.s1); raiz.style.setProperty("--pg-s2", COR.s2); raiz.style.setProperty("--pg-s3", COR.s3);
    }
    const MESES = [ "jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez" ];
    let ctx = null, montado = false, periodo = "ano", filtro = "todos", ultimo = null, redesenhar = null;
    let per = {};                  // período escolhido em cada quadro (sem escolha = o do topo)
    let indCache = new Map();      // fin_indicadores_imobiliaria por período
    let modoTabela = {}, modoDesp = "barras", abaPend = "receber", mesSeg = "";
    let corrPer = "trimestre", corrSel = "", corrCache = new Map();   // VGC por corretor: período, corretor escolhido, linhas
    // 10/12/2026 (Cerrado): quem entra nos números — casa e parceiros (o negócio inteiro), só a parte dos corretores da casa,
    // ou só a parte dos parceiros de fora (bi-negocios.js). Vale para VGV, negócios, VGC no tempo e VGC por corretor.
    let parte = "ambos", biMapa = new Map();
    let mk = { fonte: "fechados", fin: "locacao", vMin: null, vMax: null, tipos: "pizza" };   // escolhas do Mercado
    const PERIODOS = [ [ "semana", "Semana" ], [ "mes", "Mês" ], [ "trimestre", "Trim." ], [ "ano", "Ano" ], [ "12m", "12 m" ], [ "tudo", "Tudo" ] ];
    const PERIODOS_SEG = [ [ "12m", "12 meses" ], [ "24m", "24 meses" ], [ "tudo", "Tudo" ], [ "mesames", "Mês a mês" ] ];
    // 25/11/2026 (Cerrado: "telas separadas na lateral, menos poluído; deixar a opção completa"): cada botão do menu lateral
    // mostra só os quadros daquele assunto. "Completo" = todos, como era antes. A escolha fica guardada no aparelho.
    const TELAS = [
        { id: "completo", ico: "⌂", nome: "Completo", dica: "Todos os quadros juntos", quadros: null },
        { id: "venda", ico: "🏷️", nome: "Vendas", dica: "Todos os quadros, só com as vendas", quadros: null, filtro: "venda" },
        { id: "locacao", ico: "🔑", nome: "Locação", dica: "Todos os quadros, só com as locações", quadros: null, filtro: "locacao" },
        { id: "vgv", ico: "📈", nome: "VGV", dica: "Valor geral de vendas e negócios fechados", quadros: [ "pgVgv", "pgQtd", "pgVxl", "pgSeg", "pgParc" ] },
        { id: "vgc", ico: "💰", nome: "VGC", dica: "Comissões geradas (VGC), por corretor e metas", quadros: [ "pgVgcMes", "pgMeta", "pgAneis", "pgCorr" ] },
        { id: "vgce", ico: "💵", nome: "VGC efetivo", dica: "Só a comissão que já entrou no caixa (VGC efetivo), por corretor, e o que falta efetivar", quadros: null },
        { id: "pagar", ico: "📤", nome: "Contas a pagar", dica: "Contas a pagar, despesas e vencimentos", quadros: [ "pgPend", "pgCal", "pgDesp" ] },
        { id: "comissoes", ico: "🤝", nome: "Comissões", dica: "Comissões a receber e a pagar aos corretores", quadros: [ "pgAneis", "pgPend", "pgComCor" ] },
        { id: "mercado", ico: "📍", nome: "Mercado", dica: "Faixas de valor, bairros e tipos que mais fecham ou são procurados", quadros: null }
    ];
    const CHAVE_TELA = "sklu_alug_painel_tela";
    let tela = (() => { try { const t = localStorage.getItem(CHAVE_TELA); return TELAS.some(x => x.id === t) ? t : "completo"; } catch { return "completo"; } })();
    function escolherTela(t, inicio) {
        tela = TELAS.some(x => x.id === t) ? t : "completo";
        try { localStorage.setItem(CHAVE_TELA, tela); } catch { /* sem armazenamento: só não lembra */ }
        const raiz = $("painelGestao");
        if (!raiz) return;
        raiz.querySelectorAll("[data-pg-tela]").forEach(x => x.classList.toggle("ativo", x.dataset.pgTela === tela));
        // no celular o menu é uma faixa que desliza: deixa o botão escolhido à vista
        const at = raiz.querySelector(".pg-ico.ativo"), faixa = raiz.querySelector(".pg-lateral");
        if (at && faixa && faixa.scrollWidth > faixa.clientWidth) faixa.scrollLeft = Math.max(0, at.offsetLeft - (faixa.clientWidth - at.offsetWidth) / 2);
        // Vendas e Locação = todos os quadros, só com aquela finalidade (como era antes); as outras telas usam tudo
        filtro = (TELAS.find(x => x.id === tela) || {}).filtro || "todos";
        if (tela === "pagar") abaPend = "pagar";
        else if (tela === "comissoes") abaPend = "receber";
        const g = $("pgGrade");
        if (g) g.scrollTop = 0;
        const c = raiz.querySelector(".pg-conteudo");
        if (c) c.scrollTop = 0;
        if (!inicio && ultimo) desenhar(ultimo);
    }

    const pode = () => !!ctx && (ctx.pode ? ctx.pode("tela_painel") : ctx.veTudo());
    const dinheiro = v => "R$ " + Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    function curto(v) {
        const n = Number(v || 0), a = Math.abs(n);
        if (a >= 1e6) return "R$ " + (n / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " mi";
        if (a >= 1e3) return "R$ " + (n / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mil";
        return "R$ " + n.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
    }
    const pct = v => Number(v || 0).toLocaleString("pt-BR", { maximumFractionDigits: 0 }) + "%";
    function hojeIso() { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
    const dataBr = d => d ? new Date(String(d).slice(0, 10) + "T12:00:00").toLocaleDateString("pt-BR") : "—";
    const isoLocal = t => { const d = new Date(t); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

    // ------------------------------------------------------------------ início
    function iniciar(contexto) {
        ctx = contexto;
        if (!montado) { montar(); montado = true; }
        const b = $("painelAbrir");
        if (b) b.hidden = !pode();
        const w = $("instaladorWindows");
        if (w) w.hidden = !(ctx.veTudo() && podeBaixarWindows());
        if (!pode()) fechar();
    }
    // botão "Baixar programa para Windows": só para a Central, no navegador de um computador Windows
    // (não dentro do próprio programa) e só se o cliente tiver programa (marca.instalador_windows, do json do cliente)
    function podeBaixarWindows() {
        const url = window.SKL_MARCA && window.SKL_MARCA.instalador_windows;
        const ua = navigator.userAgent || "";
        return !!url && /Windows NT/i.test(ua) && !/Electron/i.test(ua);
    }
    function montar() {
        const area = document.querySelector(".connection-area");
        if (area && window.SKL_MARCA && window.SKL_MARCA.instalador_windows) {
            const a = document.createElement("a");
            a.id = "instaladorWindows"; a.className = "secondary-button"; a.hidden = true;
            a.href = window.SKL_MARCA.instalador_windows; a.rel = "noopener";
            a.textContent = "💻 Baixar programa para Windows";
            a.title = "Instala o sistema no computador (abre direto, sem navegador, e se atualiza sozinho)";
            area.insertBefore(a, area.firstChild);
        }
        if (area) {
            const b = document.createElement("button");
            b.id = "painelAbrir"; b.type = "button"; b.className = "secondary-button"; b.textContent = "📊 Painel"; b.hidden = true;
            b.title = "Abrir o painel com os números da imobiliária";
            b.addEventListener("click", abrir);
            area.insertBefore(b, area.firstChild);
        }
        const p = document.createElement("div");
        p.id = "painelGestao"; p.className = "pg-raiz"; p.hidden = true;
        p.setAttribute("role", "dialog"); p.setAttribute("aria-label", "Painel da imobiliária");
        p.innerHTML = `<div class="pg-moldura">
            <nav class="pg-lateral" aria-label="Filtro do painel">
              <span class="pg-marca"><img src="logo-symbol.png" alt="" /></span>
              ${TELAS.map(t => `<button type="button" class="pg-ico${t.id === tela ? " ativo" : ""}" data-pg-tela="${t.id}" title="${t.dica}">${t.ico}<span>${t.nome}</span></button>`).join("")}
              <span class="pg-espaco"></span>
              <button type="button" class="pg-ico" data-pg-fechar title="Fechar o painel">⟵<span>Fechar</span></button>
            </nav>
            <div class="pg-conteudo">
              <header class="pg-topo">
                <div class="pg-titulo"><img id="pgLogo" class="pg-logo" alt="" hidden /><div><span class="pg-sobre">PAINEL DA IMOBILIÁRIA</span><h1 id="pgTitulo">Visão geral</h1></div></div>
                <div class="pg-topo-acoes">
                  <select id="pgPeriodo" aria-label="Período">
                    <option value="semana">Esta semana</option><option value="mes">Este mês</option><option value="trimestre">Este trimestre</option>
                    <option value="ano" selected>Este ano</option><option value="12m">Últimos 12 meses</option><option value="tudo">Todo o período</option>
                    <option value="" hidden>Escolhido abaixo</option>
                  </select>
                  <select id="pgParte" aria-label="Quem entra nos números" title="Casa e parceiros = o negócio inteiro. Só a casa = tira a parte dos parceiros de fora. Só parceiros = só a parte deles.">${(window.SKLBi ? window.SKLBi.PARTES : [ [ "ambos", "Casa e parceiros" ] ]).map(([ v, t ]) => `<option value="${v}">${t}</option>`).join("")}</select>
                  <span class="pg-ct-busca"><input id="pgCtNumero" type="search" inputmode="numeric" placeholder="Nº contrato" autocomplete="off" aria-label="Número do contrato" /><button type="button" id="pgCtBuscar" class="pg-tab" title="Ver tudo de um contrato">🔎</button></span>
                  <button type="button" class="pg-fechar" data-pg-fechar aria-label="Fechar">×</button>
                </div>
              </header>
              <div id="pgFatias" class="fatias pg-fatias" aria-label="Escolher ano, trimestre ou mês"></div>
              <div id="pgGrade" class="pg-grade"><p class="pg-carregando">Carregando…</p></div>
            </div>
          </div>
          <div id="pgDica" class="pg-dica" hidden></div>`;
        document.body.appendChild(p);
        p.querySelectorAll("[data-pg-fechar]").forEach(b => b.addEventListener("click", fechar));
        p.querySelectorAll("[data-pg-tela]").forEach(b => b.addEventListener("click", () => escolherTela(b.dataset.pgTela)));
        escolherTela(tela, true);
        $("pgPeriodo").addEventListener("change", () => { if (!$("pgPeriodo").value) return; periodo = $("pgPeriodo").value; per = {}; carregar(); });
        $("pgParte").addEventListener("change", () => { parte = $("pgParte").value; if (ultimo) desenhar(ultimo); });
        const buscarCt = () => { if (window.SKLContratoHist) window.SKLContratoHist.abrir($("pgCtNumero").value); };
        $("pgCtBuscar").addEventListener("click", buscarCt);
        $("pgCtNumero").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); buscarCt(); } });
        document.addEventListener("keydown", e => { if (e.key === "Escape" && !p.hidden) fechar(); });
        let t = null;
        window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { if (!p.hidden && redesenhar) redesenhar(); }, 150); });
    }
    function abrir() {
        if (!pode()) return;
        $("painelGestao").hidden = false;
        document.documentElement.classList.add("pg-aberto");
        coresDaMarca();
        const nome = (window.SKL_MARCA && window.SKL_MARCA.nome) || (ctx.carteiraNome && ctx.carteiraNome()) || "";
        $("pgTitulo").textContent = nome || "Visão geral";
        // logo do cliente no topo (a versão para fundo claro, quando o cliente tem)
        const logo = $("pgLogo");
        logo.onload = () => { logo.hidden = false; };
        logo.onerror = () => { logo.hidden = true; };
        if (!logo.getAttribute("src")) logo.src = "logo-fundo-claro.png";
        carregar();
    }
    function fechar() {
        const p = $("painelGestao");
        if (p) p.hidden = true;
        document.documentElement.classList.remove("pg-aberto");
        dica(null);
    }

    // ------------------------------------------------------------------ dados
    const pad = n => String(n).padStart(2, "0");
    const fimMes = (ano, mes) => `${ano}-${pad(mes)}-${pad(new Date(ano, mes, 0).getDate())}`;
    function intervaloDe(p) {
        const fatia = window.SKLFatias && window.SKLFatias.intervalo(p);
        if (fatia) return fatia;
        const hoje = hojeIso(), [ a, m ] = hoje.split("-").map(Number);
        if (p === "semana") { // segunda a domingo
            const d = new Date(hoje + "T12:00:00"), dow = (d.getDay() + 6) % 7;
            const seg = new Date(d.getTime() - dow * 86400000), dom = new Date(seg.getTime() + 6 * 86400000);
            return [ isoLocal(seg), isoLocal(dom) ];
        }
        if (p === "mes") return [ `${a}-${pad(m)}-01`, fimMes(a, m) ];
        if (p === "trimestre") { const t = Math.floor((m - 1) / 3); return [ `${a}-${pad(t * 3 + 1)}-01`, fimMes(a, t * 3 + 3) ]; }
        if (p === "ano") return [ `${a}-01-01`, `${a}-12-31` ];
        if (p === "12m" || p === "24m") { const n = p === "12m" ? 12 : 24, d = new Date(a, m - n, 1); return [ `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`, fimMes(a, m) ]; }
        if (/^\d{4}-\d{2}$/.test(p)) { const [ aa, mm ] = p.split("-").map(Number); return [ `${p}-01`, fimMes(aa, mm) ]; }
        return [ "2000-01-01", "2100-12-31" ];
    }
    const perDe = id => per[id] || periodo;
    const rotuloPer = p => ({ semana: "esta semana", mes: "este mês", trimestre: "este trimestre", ano: "este ano", "12m": "últimos 12 meses", "24m": "últimos 24 meses", tudo: "todo o período" })[p]
        || (window.SKLFatias && window.SKLFatias.rotulo(p)) || "";
    async function indicadores(p) {
        const [ ini, fim ] = intervaloDe(p), k = ini + "|" + fim;
        if (!indCache.has(k)) {
            indCache.set(k, ctx.sb.rpc("fin_indicadores_imobiliaria", { p_carteira: ctx.carteiraId(), p_ini: ini, p_fim: fim })
                .then(r => { if (r.error) { indCache.delete(k); throw r.error; } return r.data || {}; }));
        }
        return indCache.get(k);
    }
    async function carregar() {
        const grade = $("pgGrade");
        grade.innerHTML = `<p class="pg-carregando">Carregando…</p>`;
        indCache = new Map(); corrCache = new Map();
        const ref =window.SKLFatias ? window.SKLFatias.trimestre(periodo) : { ano: new Date().getFullYear(), tri: Math.floor(new Date().getMonth() / 3) + 1 };
        const tri = ref.tri;
        montarFatias();
        let ind;
        try { ind = await indicadores(periodo); } catch (e) { grade.innerHTML = `<p class="pg-carregando">${h(ctx.traduzErro(e.message))}</p>`; return; }
        const met = await ctx.sb.rpc("metas_painel", { p_carteira: ctx.carteiraId(), p_ano: ref.ano, p_trimestre: tri });
        if (window.SKLFinGestao && window.SKLFinGestao.carregar) await window.SKLFinGestao.carregar();
        // contratos do Financeiro (entram no VGV, negócios fechados e gráficos): garante que estão carregados
        if (window.SKLFinanceiro && window.SKLFinanceiro.carregar && (!ctx.pode || ctx.pode("ver_financeiro"))) {
            try { await window.SKLFinanceiro.carregar(true); } catch (e) { /* sem o financeiro, o painel segue só com os negócios */ }
        }
        if (window.SKLBi) {
            try { biMapa = new Map((await window.SKLBi.negocios(ctx, true)).map(x => [ x.chave, x ])); } catch (e) { biMapa = new Map(); }
        }
        ultimo = { ind, metas: met.data || null, tri, ano: ref.ano };
        desenhar(ultimo);
    }
    // botões de ano / trimestre / mês acima dos quadros: o escolhido vale para todos (como o seletor do topo)
    function montarFatias() {
        if (!window.SKLFatias) return;
        const primeiro = negocios().map(n => n.dia).sort()[0];
        window.SKLFatias.montar($("pgFatias"), {
            codigo: periodo, anoInicial: primeiro ? Number(primeiro.slice(0, 4)) : null,
            aoEscolher: cod => { periodo = cod; per = {}; $("pgPeriodo").value = ""; carregar(); }
        });
    }
    // negócios ganhos (do CRM) com finalidade, comissão total (a da divisão ou a estimada, igual ao banco) e imóvel
    function negocios() {
        const I = window.SKLCRM && window.SKLCRM.interno;
        if (!I) return [];
        const regra = window.SKLComissoes && (window.SKLComissoes.regras() || []).find(r => r.padrao);
        const hon = regra && regra.honorarios_venda_pct != null ? Number(regra.honorarios_venda_pct) : 6;
        const lista = [ ...I.negs.values() ].filter(n => n.situacao === "ganha" && n.fechado_em && (!window.SKLFechamentos || window.SKLFechamentos.conta(n))).map(n => {
            const f = I.funil(n.funil_id), fin = f && f.finalidade;
            const vgc = n.comissao_total != null ? Number(n.comissao_total) : fin === "venda" ? Number(n.valor || 0) * hon / 100 : Number(n.valor || 0);
            return { id: n.id, fin, dia: isoLocal(n.fechado_em), valor: Number(n.valor || 0), vgc, neg: n };
        }).filter(n => n.fin === "venda" || n.fin === "locacao");
        return lista.concat(contratosSemNegocio(hon));
    }
    // 10/11/2026 (Cerrado): contratos lançados direto no Financeiro (sem negócio no CRM) também contam no Painel.
    // Venda: data do contrato, valor de venda e a comissão do contrato (R$, senão %, senão os honorários da regra).
    // Locação: início, aluguel e o 1º aluguel × intermediação. Cancelados ficam de fora. Com negócio ligado, o negócio já conta.
    function contratosSemNegocio(hon) {
        const F = window.SKLFinanceiro;
        if (!F || !F.contratos || (ctx.pode && !ctx.pode("ver_financeiro"))) return [];
        const I = window.SKLCRM && window.SKLCRM.interno;
        const funilDe = fin => I && (I.funis() || []).find(f => f.finalidade === fin);
        const num = v => v == null || v === "" ? null : Number(v);
        const out = [];
        (F.vendas ? F.vendas() : []).forEach(c => {
            if ((window.SKLFechamentos ? !window.SKLFechamentos.contratoConta(c) : c.negociacao_id) || c.status === "cancelado" || !c.data_contrato) return;
            const valor = num(c.valor_venda) || 0;
            const vgc = num(c.comissao_valor) != null ? num(c.comissao_valor) : num(c.comissao_pct) != null ? valor * num(c.comissao_pct) / 100 : valor * hon / 100;
            out.push({ id: "cv-" + c.id, fin: "venda", dia: String(c.data_contrato).slice(0, 10), valor, vgc, contrato: true,
                neg: { construcao_id: c.construcao_id, valor, funil_id: (funilDe("venda") || {}).id, corretor_id: c.corretor_id } });
        });
        (F.contratos() || []).forEach(c => {
            if ((window.SKLFechamentos ? !window.SKLFechamentos.contratoConta(c) : c.negociacao_id) || c.status === "cancelado" || !c.inicio) return;
            const valor = num(c.valor_aluguel) || 0;
            const vgc = valor * (num(c.taxa_intermediacao_pct) != null ? num(c.taxa_intermediacao_pct) : 100) / 100;
            out.push({ id: "cl-" + c.id, fin: "locacao", dia: String(c.inicio).slice(0, 10), valor, vgc, contrato: true,
                neg: { construcao_id: c.construcao_id, valor, funil_id: (funilDe("locacao") || {}).id, corretor_id: c.corretor_id } });
        });
        return out;
    }
    function mesesDoPeriodo(ini, fim, lista) {
        let [ a, m ] = ini.split("-").map(Number);
        if (ini === "2000-01-01") { // todo o período: do primeiro negócio até hoje
            const prim = lista.map(n => n.dia).sort()[0] || hojeIso();
            [ a, m ] = prim.split("-").map(Number);
        }
        const [ af, mf ] = (fim > hojeIso() ? hojeIso() : fim).split("-").map(Number);
        const out = [];
        while ((a < af || (a === af && m <= mf)) && out.length < 60) { out.push(`${a}-${pad(m)}`); m++; if (m > 12) { m = 1; a++; } }
        return out.length ? out : [ hojeIso().slice(0, 7) ];
    }
    // eixo do tempo: dias na semana e no mês, meses nos períodos maiores
    function eixo(p, ini, fim, lista) {
        if (p === "semana" || p === "mes" || /^\d{4}-\d{2}$/.test(p)) {
            const dias = [];
            for (let t = new Date(ini + "T12:00:00"); isoLocal(t) <= fim && dias.length < 31; t = new Date(t.getTime() + 86400000)) dias.push(isoLocal(t));
            const sem = [ "dom", "seg", "ter", "qua", "qui", "sex", "sáb" ];
            return { chaves: dias, rotulo: k => p === "semana" ? sem[new Date(k + "T12:00:00").getDay()] : String(Number(k.slice(8))), de: dia => dia };
        }
        const meses = mesesDoPeriodo(ini, fim, lista);
        return { chaves: meses, rotulo: mm => { const [ a, m ] = mm.split("-").map(Number); return MESES[m - 1] + (meses.length > 12 || a !== new Date().getFullYear() ? "/" + String(a).slice(2) : ""); }, de: dia => dia.slice(0, 7) };
    }

    // ------------------------------------------------------------------ desenho
    function chips(id, opcoes, atual) {
        return `<div class="pg-per" role="group" aria-label="Período deste quadro">${opcoes.map(([ v, r ]) =>
            `<button type="button" data-per-card="${id}" data-per="${v}" aria-pressed="${v === atual}">${h(r)}</button>`).join("")}</div>`;
    }
    function cartao(id, classe, titulo, extra, comPeriodo) {
        return `<section class="pg-cartao ${classe || ""}" id="${id}"><header><h2>${h(titulo)}</h2>${extra || ""}</header>${comPeriodo ? chips(id, PERIODOS, perDe(id)) : ""}<div class="pg-corpo"></div></section>`;
    }
    function botaoTabela(id) { return `<button type="button" class="pg-tab" data-tabela="${id}" aria-pressed="${modoTabela[id] ? "true" : "false"}">${modoTabela[id] ? "◔ gráfico" : "≡ tabela"}</button>`; }
    const corpo = id => $(id) && $(id).querySelector(".pg-corpo");
    let desenhos = {}, tabelas = {};
    function mostrarTabela(id) {
        const c = corpo(id), t = tabelas[id];
        if (!c || !t) return;
        c.innerHTML = `<div class="pg-tabela"><table><thead><tr>${t[0].map(x => `<th>${h(x)}</th>`).join("")}</tr></thead><tbody>${t.slice(1).map(l => `<tr>${l.map(x => `<td>${h(x)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    function desenharCartao(id) {
        if (!desenhos[id]) return;
        desenhos[id]();
        if (modoTabela[id]) mostrarTabela(id);
    }
    function desenhar(d) {
        $("pgGrade").dataset.tela = tela;
        if (tela === "mercado") return desenharMercado();
        if (tela === "vgce") return desenharEfetivo();
        const grade = $("pgGrade");
        const segP = per.pgSeg || "12m";
        const def = TELAS.find(t => t.id === tela) || TELAS[0];
        const so = def.quadros;             // null = todos
        const tituloPend = tela === "pagar" ? "Contas a pagar" : tela === "comissoes" ? "Comissões a receber" : "Pendências e recebimentos";
        const abasPend = tela === "pagar" || tela === "comissoes" ? "" : `<div class="pg-abas" role="tablist">
                <button type="button" data-pend="receber" aria-pressed="${abaPend === "receber"}">A receber</button>
                <button type="button" data-pend="pagar" aria-pressed="${abaPend === "pagar"}">A pagar</button></div>`;
        const pecas = [
            cartao("pgVgv", "pg-c-kpi", filtro === "todos" ? "VGV" : filtro === "venda" ? "VGV de vendas" : "VGV de locações", "", true),
            cartao("pgQtd", "pg-c-kpi", "Negócios fechados", "", true),
            cartao("pgVgcMes", "pg-c-largo", "Comissões (VGC) no tempo", botaoTabela("pgVgcMes"), true),
            cartao("pgCal", "pg-c-cal", "Vencimentos do mês"),
            cartao("pgAneis", "pg-c-aneis", "Indicadores", "", true),
            cartao("pgPend", "pg-c-largo", tituloPend, abasPend),
            cartao("pgMeta", "pg-c-meta", `Metas — ${d.tri}º trimestre${d.ano && d.ano !== new Date().getFullYear() ? " de " + d.ano : ""}`),
            `<section class="pg-cartao pg-c-largo" id="pgCorr"><header><h2>VGC por corretor</h2><small class="pg-sub">toque no corretor para ver os negócios dele</small></header>
              <div class="pg-corr-barra">
                <div class="pg-per" role="group" aria-label="Período deste quadro">${[ [ "trimestre", `${d.tri}º trimestre` ], [ "ano", String(d.ano || new Date().getFullYear()) ], [ "tudo", "Tudo" ] ]
                    .map(([ v, r ]) => `<button type="button" data-corr-per="${v}" aria-pressed="${v === corrPer}">${h(r)}</button>`).join("")}</div>
                <select id="pgCorrSel" aria-label="Corretor"><option value="">Todos os corretores (ranking)</option></select>
                <select id="pgCorrVgv" aria-label="Como contar o VGV de cada um"></select>
              </div>
              <div class="pg-corpo"></div><div id="pgCorrLista" class="pg-corr-lista"></div></section>`,
            cartao("pgVxl", "pg-c-largo", "Negócios no tempo: venda × locação", botaoTabela("pgVxl"), true),
            cartao("pgFunil", "pg-c-largo", "Funil de conversão", `<button type="button" class="pg-tab" data-pg-ir="settings" title="Metas de conversão por etapa">⚙ metas</button>`, true),
            cartao("pgDesp", "pg-c-largo", "Despesas pagas por plano de contas", `<div class="pg-abas" role="group">
                <button type="button" data-desp="barras" aria-pressed="${modoDesp === "barras"}">▬ barras</button>
                <button type="button" data-desp="pizza" aria-pressed="${modoDesp === "pizza"}">◔ pizza</button></div>`, true),
            `<section class="pg-cartao pg-c-seg" id="pgSeg"><header><h2>Segmento que mais fecha</h2><small class="pg-sub">tipo de imóvel e faixa de preço</small></header>
              ${chips("pgSeg", PERIODOS_SEG, segP === "mesames" || /^\d{4}-\d{2}$/.test(segP) ? "mesames" : segP)}
              <input id="pgSegMes" type="month" class="pg-mes" ${segP === "mesames" || /^\d{4}-\d{2}$/.test(segP) ? "" : "hidden"} value="${h(mesSeg || hojeIso().slice(0, 7))}" aria-label="Mês" />
              <div class="pg-corpo"></div></section>`,
            cartao("pgParc", "pg-c-largo", "Parcerias que mais fecham", `<small class="pg-sub">imobiliárias e corretores parceiros</small>`, true),
            cartao("pgComCor", "pg-c-largo", "Comissões a pagar aos corretores", `<button type="button" class="pg-tab" data-pg-ir="comissoes" title="Abrir a tela Comissões">Abrir Comissões</button>`)
        ];
        // só os quadros da tela escolhida, na ordem da tela
        const idDe = html => (html.match(/id="([^"]+)"/) || [])[1];
        const escolhidas = so ? so.map(id => pecas.find(x => idDe(x) === id)).filter(Boolean) : pecas;
        grade.innerHTML = escolhidas.join("");
        grade.dataset.tela = tela;
        const fazer = {
            pgVgv: () => kpiVgv(), pgQtd: () => kpiQtd(), pgVgcMes: () => vgcTempo(), pgCal: () => calendario(corpo("pgCal"), dadosFin()),
            pgAneis: () => aneis(), pgMeta: () => metas(d), pgPend: () => pendencias(corpo("pgPend")), pgVxl: () => vxl(),
            pgCorr: () => corretores(d), pgFunil: () => funilConversao(), pgDesp: () => despesasCartao(), pgSeg: () => segmento(), pgParc: () => parcerias(),
            pgComCor: () => comissoesCorretores()
        };
        // só desenha o que está na tela (quadro escondido não existe no HTML)
        Object.keys(fazer).forEach(id => { if (!$(id)) delete fazer[id]; });
        desenhos = fazer; tabelas = {};
        Object.keys(fazer).forEach(desenharCartao);
        redesenhar = () => [ "pgVgv", "pgVgcMes", "pgVxl", "pgCorr", "pgParc" ].filter(id => fazer[id]).forEach(desenharCartao);

        grade.querySelectorAll("[data-per-card]").forEach(b => b.addEventListener("click", () => {
            const id = b.dataset.perCard, v = b.dataset.per;
            if (id === "pgSeg" && v === "mesames") { mesSeg = mesSeg || hojeIso().slice(0, 7); per.pgSeg = mesSeg; $("pgSegMes").hidden = false; }
            else { per[id] = v; if (id === "pgSeg") $("pgSegMes").hidden = true; }
            $(id).querySelectorAll("[data-per-card]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
            desenharCartao(id);
        }));
        grade.querySelectorAll("[data-corr-per]").forEach(b => b.addEventListener("click", () => {
            corrPer = b.dataset.corrPer;
            grade.querySelectorAll("[data-corr-per]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
            desenharCartao("pgCorr");
        }));
        if ($("pgSegMes")) $("pgSegMes").addEventListener("change", () => { mesSeg = $("pgSegMes").value; if (mesSeg) { per.pgSeg = mesSeg; desenharCartao("pgSeg"); } });
        grade.querySelectorAll("[data-tabela]").forEach(b => b.addEventListener("click", () => {
            const id = b.dataset.tabela;
            modoTabela[id] = !modoTabela[id];
            b.setAttribute("aria-pressed", modoTabela[id] ? "true" : "false");
            b.textContent = modoTabela[id] ? "◔ gráfico" : "≡ tabela";
            desenharCartao(id);
        }));
        grade.querySelectorAll("[data-pend]").forEach(b => b.addEventListener("click", () => {
            abaPend = b.dataset.pend;
            grade.querySelectorAll("[data-pend]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
            desenharCartao("pgPend");
        }));
        grade.querySelectorAll("[data-desp]").forEach(b => b.addEventListener("click", () => {
            modoDesp = b.dataset.desp;
            grade.querySelectorAll("[data-desp]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
            desenharCartao("pgDesp");
        }));
        grade.querySelectorAll("[data-pg-ir]").forEach(b => b.addEventListener("click", () => { fechar(); if (ctx.showPage) ctx.showPage(b.dataset.pgIr); }));
    }
    const dadosFin = () => window.SKLFinGestao && window.SKLFinGestao.dados ? window.SKLFinGestao.dados() : { recebiveis: [], lancamentos: [], plano: [] };
    // parte escolhida no topo: cada negócio conta só pela fatia da casa ou dos parceiros
    function naParte(lista) {
        if (parte === "ambos" || !window.SKLBi) return lista;
        return lista.map(n => { const f = window.SKLBi.fator(biMapa.get(n.id), parte); return f > 0 ? { ...n, valor: n.valor * f, vgc: n.vgc * f } : null; }).filter(Boolean);
    }
    function doCartao(id) {
        const p = perDe(id), [ ini, fim ] = intervaloDe(p);
        const todos = naParte(negocios().filter(n => n.dia >= ini && n.dia <= fim));
        return { p, ini, fim, todos, lista: filtro === "todos" ? todos : todos.filter(n => n.fin === filtro) };
    }
    function porTempo(ex, arr, f) { return ex.chaves.map(k => arr.filter(n => ex.de(n.dia) === k).reduce((s, n) => s + f(n), 0)); }

    // 1. VGV com linha de tendência
    function kpiVgv() {
        const { p, ini, fim, todos, lista } = doCartao("pgVgv");
        const ex = eixo(p, ini, fim, todos), serie = porTempo(ex, lista, n => n.valor), vgv = lista.reduce((s, n) => s + n.valor, 0);
        corpo("pgVgv").innerHTML = `<strong class="pg-heroi">${h(curto(vgv))}</strong><small>${h(dinheiro(vgv))} · ${h(rotuloPer(p))}${parte !== "ambos" && window.SKLBi ? " · " + h(window.SKLBi.ROT_PARTE[parte]) : ""}</small><div class="pg-faisca"></div>`;
        faisca(corpo("pgVgv").querySelector(".pg-faisca"), ex.chaves.map(ex.rotulo), serie, COR.s3);
    }
    // 2. contagem venda | locação
    async function kpiQtd() {
        const { p, todos, lista } = doCartao("pgQtd");
        const nv = todos.filter(n => n.fin === "venda").length, nl = todos.filter(n => n.fin === "locacao").length;
        const vgc = lista.reduce((s, n) => s + n.vgc, 0);
        corpo("pgQtd").innerHTML = `<div class="pg-duplo"><div><strong>${nv}</strong><span>vendas</span><i style="background:${COR.s1}"></i></div>
            <div><strong>${nl}</strong><span>locações</span><i style="background:${COR.s2}"></i></div></div>
            <p class="pg-nota">VGC ${h(curto(vgc))} · ${h(rotuloPer(p))}<span class="pg-parc"></span></p>`;
        try { const r = await indicadores(p); const sp = corpo("pgQtd").querySelector(".pg-parc"); if (sp) sp.textContent = ` · ${r.com_parceiros || 0} com parceiro de fora`; } catch (e) { /* só o detalhe */ }
    }
    // 3. VGC no tempo
    function vgcTempo() {
        const { p, ini, fim, todos, lista } = doCartao("pgVgcMes");
        const ex = eixo(p, ini, fim, todos), serie = porTempo(ex, lista, n => n.vgc);
        tabelas.pgVgcMes = [ [ ex.chaves[0] && ex.chaves[0].length > 7 ? "Dia" : "Mês", "VGC" ], ...ex.chaves.map((k, i) => [ ex.rotulo(k), dinheiro(serie[i]) ]) ];
        linhas(corpo("pgVgcMes"), ex.chaves.map(ex.rotulo), [ { nome: "VGC", cor: COR.s1, valores: serie } ], curto);
    }
    // 5. anéis (margem e a receber) — do banco, no período do quadro
    async function aneis() {
        const p = perDe("pgAneis"), c = corpo("pgAneis");
        c.innerHTML = `<p class="pg-carregando">Carregando…</p>`;
        let r;
        try { r = await indicadores(p); } catch (e) { c.innerHTML = `<p class="pg-vazio">${h(ctx.traduzErro(e.message))}</p>`; return; }
        if (perDe("pgAneis") !== p) return;
        const margem = Number(r.vgc) > 0 ? Number(r.vlc) / Number(r.vgc) * 100 : 0;
        const totRec = Number(r.receber_aberto || 0) + Number(r.recebido_sem_data || 0) + Number(r.recebido_periodo || 0);
        const pRec = totRec > 0 ? (Number(r.recebido_sem_data || 0) + Number(r.recebido_periodo || 0)) / totRec * 100 : 0;
        c.innerHTML = `<div class="pg-aneis">
            ${anel(margem, COR.s2, curto(r.vlc), "Fica para a imobiliária", `${pct(margem)} do VGC (VLC)`)}
            ${anel(pRec, COR.s3, curto(Number(r.receber_aberto || 0)), "Comissões a receber", `${pct(pRec)} já recebido`)}
          </div><p class="pg-nota">${h(rotuloPer(p))}</p>`;
    }
    // 6. metas do trimestre
    function metas(d) {
        const ps = (d.metas && d.metas.pessoas) || [];
        const comMeta = ps.filter(p => p.meta_prop != null);
        const bateram = comMeta.filter(p => Number(p.vgc) > Number(p.meta_prop)).length;
        const pMeta = comMeta.length ? bateram / comMeta.length * 100 : 0;
        corpo("pgMeta").innerHTML = comMeta.length ? `<div class="pg-meta">${anelGrande(pMeta, COR.s1)}
              <p><strong>${bateram} de ${comMeta.length}</strong> corretores já bateram a meta${d.metas.meta != null ? ` de ${h(curto(d.metas.meta))}` : ""}.</p>
              <button type="button" class="pg-botao" data-pg-ir="comissoes">Ver metas</button></div>`
            : `<p class="pg-vazio">Sem meta definida para este trimestre.</p><button type="button" class="pg-botao" data-pg-ir="comissoes">Definir metas</button>`;
        corpo("pgMeta").querySelectorAll("[data-pg-ir]").forEach(b => b.addEventListener("click", () => { fechar(); if (ctx.showPage) ctx.showPage(b.dataset.pgIr); }));
    }
    // 7. venda × locação (contagem, mesma escala)
    function vxl() {
        const { p, ini, fim, todos } = doCartao("pgVxl");
        const ex = eixo(p, ini, fim, todos);
        const v = porTempo(ex, todos.filter(n => n.fin === "venda"), () => 1), l = porTempo(ex, todos.filter(n => n.fin === "locacao"), () => 1);
        tabelas.pgVxl = [ [ "Período", "Vendas", "Locações" ], ...ex.chaves.map((k, i) => [ ex.rotulo(k), v[i], l[i] ]) ];
        linhas(corpo("pgVxl"), ex.chaves.map(ex.rotulo), [ { nome: "Vendas", cor: COR.s1, valores: v }, { nome: "Locações", cor: COR.s2, valores: l } ], x => String(Math.round(x)), true);
    }
    // 8. VGC por corretor, com a meta como referência (no trimestre). 26/11/2026 (Cerrado, "como no Power BI"): escolher o
    // corretor (na lista ou tocando na barra) mostra os negócios dele logo abaixo; "Todos" mostra o ranking da equipe.
    // As linhas vêm de metas_vgc_negocios (mesma conta das metas: a soma de cada pessoa é o VGC do gráfico).
    const chaveCorr = r => r.usuario_id || "n:" + String(r.nome || "").trim().toLowerCase();
    const pctTxt = v => v == null || !isFinite(v) ? "—" : Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "%";
    function intervaloCorr(d) {
        const ano = d.ano || new Date().getFullYear();
        if (corrPer === "ano") return [ `${ano}-01-01`, `${ano}-12-31` ];
        if (corrPer === "tudo") return [ "2000-01-01", "2100-12-31" ];
        return [ `${ano}-${pad(d.tri * 3 - 2)}-01`, fimMes(ano, d.tri * 3) ];
    }
    function linhasCorr(ini, fim) {
        const k = ini + "|" + fim;
        if (!corrCache.has(k)) {
            corrCache.set(k, ctx.sb.rpc("metas_vgc_negocios", { p_carteira: ctx.carteiraId(), p_ini: ini, p_fim: fim })
                .then(r => { if (r.error) { corrCache.delete(k); throw r.error; } return r.data || []; }));
        }
        return corrCache.get(k);
    }
    async function corretores(d) {
        const box = corpo("pgCorr"), lista = $("pgCorrLista"), sel = $("pgCorrSel");
        if (!box) return;
        const [ ini, fim ] = intervaloCorr(d), perAtual = corrPer, parteAtual = parte;
        if (!box.firstChild) box.innerHTML = `<p class="pg-carregando">Carregando…</p>`;
        // 10/12/2026: o VGC de cada um vem da divisão real do negócio (bi_negocios): a parte do parceiro de fora sai antes.
        // metas_vgc_negocios continua dando a "comissão do corretor" lançada na divisão; a % da meta segue a conta das metas.
        let todas, deals;
        try { [ todas, deals ] = await Promise.all([ linhasCorr(ini, fim), window.SKLBi ? window.SKLBi.negocios(ctx) : Promise.resolve([]) ]); }
        catch (e) { box.innerHTML = `<p class="pg-vazio">${h(ctx.traduzErro(e.message))}</p>`; lista.innerHTML = ""; return; }
        if (!$("pgCorr") || corrPer !== perAtual || parte !== parteAtual) return;
        const dealsPer = deals.filter(x => x.dia >= ini && x.dia <= fim && (filtro === "todos" || x.finalidade === filtro));
        const pessoas = window.SKLBi ? window.SKLBi.pessoas(dealsPer, parte) : [];
        const mapa = new Map(pessoas.map(p => [ p.chave, p ]));
        const comissaoDe = new Map();   // origem|ref|usuario → linha das metas (comissão e % do corretor lançados)
        todas.forEach(l => comissaoDe.set(`${l.origem}|${l.ref_id}|${l.usuario_id}`, l));
        pessoas.forEach(p => {
            p.comissao = 0; p.temCom = false;
            if (p.tipo === "casa") p.itens.forEach(it => {
                const l = comissaoDe.get(`${it.d.origem}|${it.d.ref_id}|${p.chave}`);
                it.linha = l || null;
                if (l && l.comissao_corretor != null) { p.comissao += Number(l.comissao_corretor); p.temCom = true; }
            });
        });
        if (corrSel && !mapa.has(corrSel)) corrSel = "";
        const comMeta = corrPer === "trimestre" && filtro === "todos";
        const metaDe = new Map(((d.metas && d.metas.pessoas) || []).map(p => [ chaveCorr(p), p ]));
        const ref = null;
        sel.innerHTML = `<option value="">Todos (ranking)</option>` +
            pessoas.map(p => `<option value="${h(p.chave)}"${p.chave === corrSel ? " selected" : ""}>${p.tipo === "parceiro" ? "🤝 " : ""}${h(p.nome)}</option>`).join("");
        sel.onchange = () => { corrSel = sel.value; corretores(d); };
        if (window.SKLBi && window.SKLBi.ligarSeletorVgv) window.SKLBi.ligarSeletorVgv($("pgCorrVgv"), () => corretores(d));
        const titulo = $("pgCorr").querySelector("h2");
        titulo.textContent = `VGC por ${parte === "parceiros" ? "parceiro" : "corretor"} — ${corrPer === "tudo" ? "todo o período" : corrPer === "ano" ? (d.ano || new Date().getFullYear()) : d.tri + "º trimestre" + (d.ano && d.ano !== new Date().getFullYear() ? " de " + d.ano : "")}${filtro === "venda" ? " · vendas" : filtro === "locacao" ? " · locações" : ""}`;
        let top = pessoas.filter(p => p.vgc > 0).slice(0, 10);
        const escolhido = corrSel ? mapa.get(corrSel) : null;
        if (escolhido && !top.includes(escolhido)) top = top.slice(0, 9).concat(escolhido);
        barras(box, top.map(p => (p.tipo === "parceiro" ? "🤝 " : "") + p.nome.split(" ").slice(0, 2).join(" ")), top.map(p => p.vgc), COR.s3, ref, curto, top.map(p => p.nome), {
            vazio: "Nenhum negócio neste período.",
            cores: top.map(p => corrSel && p.chave === corrSel ? COR.s2 : p.tipo === "parceiro" ? COR.s1 : COR.s3),
            aoClicar: i => { corrSel = corrSel === top[i].chave ? "" : top[i].chave; corretores(d); },
            dica: i => `<b>${h(top[i].nome)}</b>${top[i].tipo === "parceiro" ? " (parceiro)" : ""}<br>VGC: <b>${h(dinheiro(top[i].vgc))}</b><br>${top[i].negocios.size} negócio(s)<br><i>toque para ver os negócios</i>`
        });
        if (!pessoas.length) { lista.innerHTML = ""; return; }
        if (!escolhido) {
            const totVgc = pessoas.reduce((s, p) => s + p.vgc, 0), totVgv = window.SKLBi && window.SKLBi.totalVgv ? window.SKLBi.totalVgv(pessoas, parte) : pessoas.reduce((s, p) => s + p.vgv, 0);
            lista.innerHTML = `<div class="pg-tabela pg-corr-tab"><table><thead><tr><th>#</th><th>Nome</th><th>Negócios</th><th>VGV</th><th>VGC</th>${comMeta ? "<th>Meta</th><th>% da meta*</th>" : ""}</tr></thead><tbody>
                ${pessoas.map((p, i) => { const m = metaDe.get(p.chave), mp = m && m.meta_prop != null ? Number(m.meta_prop) : null;
                    return `<tr class="pg-corr-linha" data-corr="${h(p.chave)}" tabindex="0" title="Ver os negócios de ${h(p.nome)}"><td>${i + 1}º</td><td>${p.tipo === "parceiro" ? "🤝 " : ""}<b>${h(p.nome)}</b></td><td>${p.negocios.size}</td><td>${h(dinheiro(p.vgv))}</td><td><b>${h(dinheiro(p.vgc))}</b></td>${comMeta ? `<td>${mp != null ? h(dinheiro(mp)) : "—"}</td><td>${mp && m ? h(pctTxt(Number(m.vgc || 0) / mp * 100)) : "—"}</td>` : ""}</tr>`; }).join("")}
                </tbody><tfoot><tr><td></td><td><b>Total</b></td><td>${new Set(pessoas.flatMap(p => [ ...p.negocios ])).size}</td><td>${h(dinheiro(totVgv))}</td><td><b>${h(dinheiro(totVgc))}</b></td>${comMeta ? "<td></td><td></td>" : ""}</tr></tfoot></table></div>
              <p class="pg-nota">VGC = a parte da comissão de cada um; com parceiro de fora, a parte do parceiro sai antes de dividir entre os corretores da casa. ${h(window.SKLBi && window.SKLBi.notaVgv ? window.SKLBi.notaVgv() : "VGV = valor do imóvel na mesma proporção.")}${comMeta ? " * A % da meta segue a regra das metas (Comissões → Metas)." : ""} Mostrando: ${h((window.SKLBi && window.SKLBi.ROT_PARTE[parte]) || "")}.</p>`;
            lista.querySelectorAll("[data-corr]").forEach(tr => {
                const ir = () => { corrSel = tr.dataset.corr; corretores(d); };
                tr.addEventListener("click", ir);
                tr.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ir(); } });
            });
            return;
        }
        const itens = escolhido.itens.slice().sort((a, b) => String(b.d.dia).localeCompare(String(a.d.dia)));
        const tipo = x => x.finalidade === "venda" ? "Venda" : "Locação";
        const nCt = x => x.contrato_numero ? `Contrato nº ${x.contrato_numero}` : "";
        const pctCom = x => x.valor > 0 && x.com ? x.com / x.valor * 100 : null;
        const parc = x => x.parceiros.length ? `<br><small>🤝 ${h(x.parceiros.map(p => p.nome).join(", "))}: ${h(dinheiro(x.parc))}</small>` : "";
        lista.innerHTML = `<div class="pg-corr-topo"><button type="button" class="pg-tab" data-corr-voltar>← Todos</button>
              <div class="pg-corr-resumo"><span><b>${h(escolhido.nome)}</b>${escolhido.tipo === "parceiro" ? " (parceiro)" : ""}</span><span>${escolhido.negocios.size} negócio(s)</span><span>VGV <b>${h(dinheiro(escolhido.vgv))}</b></span><span>VGC <b>${h(dinheiro(escolhido.vgc))}</b></span>${escolhido.temCom ? `<span>Comissão do corretor <b>${h(dinheiro(escolhido.comissao))}</b></span>` : ""}</div></div>
            <div class="pg-tabela pg-corr-tab"><table><thead><tr><th>Código</th><th>Imóvel</th><th>Tipo</th><th>Data</th><th>Valor do imóvel</th><th>% comissão</th><th>Comissão total</th><th>VGV (parte)</th><th>VGC (parte)</th><th>Comissão do corretor</th></tr></thead><tbody>
              ${itens.map(it => { const x = it.d, l = it.linha;
                return `<tr><td>${h(x.codigo || "—")}</td><td>${h(x.imovel || "—")}${nCt(x) ? `<br><small>${h(nCt(x))}</small>` : ""}${parc(x)}</td><td>${tipo(x)}</td><td>${h(dataBr(x.dia))}</td><td>${h(dinheiro(x.valor))}</td><td>${h(pctTxt(pctCom(x)))}</td><td>${h(dinheiro(x.com))}</td><td>${h(dinheiro(it.vgv))}</td><td><b>${h(dinheiro(it.vgc))}</b></td><td>${l && l.comissao_corretor != null ? h(dinheiro(l.comissao_corretor)) + (l.pct_corretor != null ? `<br><small>${h(pctTxt(l.pct_corretor))}</small>` : "") : "—"}</td></tr>`; }).join("")}
            </tbody><tfoot><tr><td></td><td><b>Total</b></td><td></td><td></td><td></td><td></td><td></td><td>${h(dinheiro(escolhido.vgv))}</td><td><b>${h(dinheiro(escolhido.vgc))}</b></td><td>${escolhido.temCom ? h(dinheiro(escolhido.comissao)) : "—"}</td></tr></tfoot></table></div>
            <p class="pg-nota">“Comissão do corretor” aparece quando a divisão da comissão foi lançada no negócio. Para ver tudo de um contrato, use “🔎 Contrato” no topo.</p>`;
        lista.querySelector("[data-corr-voltar]").addEventListener("click", () => { corrSel = ""; corretores(d); });
    }
    // 9. pendências: vencidas e próximos 30 dias, com baixa e data programada ali mesmo
    function pendencias(box) {
        const f = dadosFin(), hoje = hojeIso(), ate = isoLocal(Date.now() + 30 * 86400000);
        const gere = ctx.podeGerir && ctx.podeGerir();
        const FG = window.SKLFinGestao;
        const quando = x => x.programado_para || x.vencimento;
        const rec = abaPend === "receber";
        const itens = rec
            ? (f.recebiveis || []).filter(r => !r.recebido_em && !r.recebido_sem_data && r.vencimento && quando(r) <= ate)
            : (f.lancamentos || []).filter(l => l.natureza === "despesa" && !l.pago_em && !l.pago_sem_data && l.vencimento && quando(l) <= ate);
        itens.sort((a, b) => quando(a).localeCompare(quando(b)));
        const vencidas = itens.filter(x => quando(x) < hoje);
        const nome = x => rec ? (FG && FG.nomeRecebivel ? FG.nomeRecebivel(x) : FG && FG.nomeNegocio ? FG.nomeNegocio(x.negociacao_id) : "Negócio") + ` · ${x.parcela}ª parcela` : x.descricao;
        const total = arr => arr.reduce((s, x) => s + Number(x.valor || 0), 0);
        box.innerHTML = (vencidas.length ? `<p class="pg-alerta">⚠ ${vencidas.length} ${rec ? "parcela(s) vencida(s) sem baixa" : "conta(s) vencida(s) sem pagamento"}: ${h(dinheiro(total(vencidas)))}</p>` : "")
            + (itens.length ? `<ul class="pg-pend">${itens.slice(0, 12).map(x => `<li class="${quando(x) < hoje ? "vencida" : ""}">
                <span class="pg-lt-data">${h(dataBr(quando(x)))}</span>
                <span class="pg-lt-txt"><b>${h(x.valor == null ? "sem valor" : dinheiro(x.valor))}</b><small>${h(nome(x))}${x.programado_para ? ` · programado (vence ${h(dataBr(x.vencimento))})` : ""}</small></span>
                ${gere ? `<span class="pg-pend-acoes"><button type="button" class="pg-mini ok" data-baixa="${h(x.id)}" title="${rec ? "Recebido" : "Pago"}">✓ ${rec ? "Recebido" : "Pago"}</button>
                  <button type="button" class="pg-mini" data-prog="${h(x.id)}" title="Programar data">📅</button></span>` : ""}
              </li>`).join("")}</ul>${itens.length > 12 ? `<p class="pg-nota">+ ${itens.length - 12} no Financeiro.</p>` : ""}`
              : `<p class="pg-vazio">Nada ${rec ? "a receber" : "a pagar"} nos próximos 30 dias.</p>`);
        const tipo = rec ? "recebivel" : "lancamento";
        const achar = id => itens.find(x => x.id === id);
        const depois = async () => { indCache = new Map(); if (FG && FG.carregar) await FG.carregar(); [ "pgPend", "pgCal", "pgAneis" ].forEach(desenharCartao); };
        box.querySelectorAll("[data-baixa]").forEach(b => b.addEventListener("click", () => FG.abrirBaixa(tipo, achar(b.dataset.baixa), depois)));
        box.querySelectorAll("[data-prog]").forEach(b => b.addEventListener("click", () => FG.abrirProgramar(tipo, achar(b.dataset.prog), depois)));
    }
    // 9b. comissões a pagar aos corretores e parceiros (pendentes e aprovadas): o que já venceu/vence este mês e o que vem depois
    async function comissoesCorretores() {
        const box = corpo("pgComCor");
        box.innerHTML = `<p class="pg-carregando">Carregando…</p>`;
        const { data, error } = await ctx.sb.from("comissoes_aluguel")
            .select("corretor_nome, beneficiario_nome, valor_comissao, competencia, status")
            .eq("carteira_id", ctx.carteiraId()).in("status", [ "pendente", "aprovada" ]);
        if (!$("pgComCor")) return;
        if (error) { box.innerHTML = `<p class="pg-vazio">${h(ctx.traduzErro(error.message))}</p>`; return; }
        const fimMesAtual = hojeIso().slice(0, 7) + "-31";
        const agora = c => !c.competencia || String(c.competencia).slice(0, 10) <= fimMesAtual;
        const pessoas = new Map();
        let totAgora = 0, totDepois = 0;
        (data || []).forEach(c => {
            const nome = c.corretor_nome || c.beneficiario_nome || "Sem nome";
            const v = Number(c.valor_comissao || 0);
            const r = pessoas.get(nome) || { nome, agora: 0, depois: 0 };
            if (agora(c)) { r.agora += v; totAgora += v; } else { r.depois += v; totDepois += v; }
            pessoas.set(nome, r);
        });
        const lista = [ ...pessoas.values() ].sort((a, b) => (b.agora - a.agora) || (b.depois - a.depois));
        tabelas.pgComCor = [ [ "Pessoa", "A pagar (até este mês)", "Previsto (meses seguintes)" ], ...lista.map(r => [ r.nome, dinheiro(r.agora), dinheiro(r.depois) ]) ];
        if (!lista.length) { box.innerHTML = `<p class="pg-vazio">Nenhuma comissão pendente para pagar.</p>`; return; }
        box.innerHTML = `<div class="pg-duplo"><div><strong>${h(curto(totAgora))}</strong><span>a pagar até este mês</span><i style="background:${COR.s2}"></i></div>
              <div><strong>${h(curto(totDepois))}</strong><span>previsto nos próximos meses</span><i style="background:${COR.s3}"></i></div></div>
            <div class="pg-tabela"><table><thead><tr><th>Pessoa</th><th>A pagar</th><th>Previsto</th></tr></thead><tbody>
            ${lista.slice(0, 12).map(r => `<tr><td>${h(r.nome)}</td><td>${h(dinheiro(r.agora))}</td><td>${h(dinheiro(r.depois))}</td></tr>`).join("")}
            </tbody></table></div>${lista.length > 12 ? `<p class="pg-nota">+ ${lista.length - 12} pessoa(s) na tela Comissões.</p>` : ""}
            <p class="pg-nota">Comissões pendentes e aprovadas. Para marcar como paga, abra a tela Comissões.</p>`;
    }
    // 10. funil de conversão (meta de cada etapa editável em Configurações)
    async function funilConversao() {
        const p = perDe("pgFunil"), [ ini, fim ] = intervaloDe(p), box = corpo("pgFunil");
        box.innerHTML = `<p class="pg-carregando">Carregando…</p>`;
        const { data, error } = await ctx.sb.rpc("crm_funil_conversao", { p_carteira: ctx.carteiraId(), p_de: ini === "2000-01-01" ? null : ini, p_ate: fim });
        if (perDe("pgFunil") !== p) return;
        if (error) { box.innerHTML = `<p class="pg-vazio">${h(ctx.traduzErro(error.message))}</p>`; return; }
        const funis = (data || []).filter(f => filtro === "todos" || f.finalidade === filtro);
        const comDados = funis.filter(f => f.etapas.length && f.etapas[0].chegaram);
        if (!comDados.length) { box.innerHTML = `<p class="pg-vazio">Nenhum contato novo no CRM ${h(rotuloPer(p))}. O histórico importado não entra no funil (não tem as etapas).</p>`; return; }
        box.innerHTML = comDados.map(f => {
            const base = f.etapas[0].chegaram;
            return `<div class="pg-funil"><h3><i style="background:${h(f.cor || "#fff")}"></i>${h(f.funil)} <small>${base} contato(s) · ${h(rotuloPer(p))}</small></h3>
              ${f.etapas.map((e, i) => {
                  const ant = i ? f.etapas[i - 1].chegaram : null;
                  const real = i && ant ? Math.round(e.chegaram * 1000 / ant) / 10 : null;
                  const meta = i && e.meta != null ? Number(e.meta) : null;
                  const cls = meta == null || real == null ? "" : real >= meta ? "ok" : "abaixo";
                  return `<div class="pg-funil-linha"><span class="pg-funil-nome">${h(e.nome)}</span>
                    <span class="pg-funil-barra"><i style="width:${base ? Math.max(3, e.chegaram / base * 100) : 0}%"></i></span>
                    <b>${e.chegaram}</b>
                    <small class="${cls}">${real != null ? real.toLocaleString("pt-BR") + "%" : ""}${meta != null ? ` <span>meta ${meta.toLocaleString("pt-BR")}%</span>` : ""}</small></div>`;
              }).join("")}</div>`;
        }).join("");
    }
    // 11. despesas por plano de contas: barras (parte do todo) ou pizza
    async function despesasCartao() {
        const p = perDe("pgDesp"), box = corpo("pgDesp");
        let r;
        try { r = await indicadores(p); } catch (e) { box.innerHTML = `<p class="pg-vazio">${h(ctx.traduzErro(e.message))}</p>`; return; }
        if (perDe("pgDesp") !== p) return;
        despesas(box, (r.por_plano || []).filter(x => x.natureza === "despesa"), rotuloPer(p));
    }
    // 12. segmento: tipo de imóvel e faixa de preço que mais fecham
    function segmento() {
        const p = per.pgSeg || "12m", [ ini, fim ] = intervaloDe(p === "mesames" ? (mesSeg || hojeIso().slice(0, 7)) : p);
        const I = window.SKLCRM && window.SKLCRM.interno;
        const imoveis = I && I.ctx() && I.ctx().imoveis ? I.ctx().imoveis() : [];
        const porId = new Map(imoveis.map(i => [ i.id, i ]));
        const lista = negocios().filter(n => n.dia >= ini && n.dia <= fim && (filtro === "todos" || n.fin === filtro));
        const box = corpo("pgSeg");
        if (!lista.length) { box.innerHTML = `<p class="pg-vazio">Nenhum negócio fechado ${h(rotuloPer(p === "mesames" ? mesSeg : p))}.</p>`; return; }
        const grupo = chave => {
            const m = new Map();
            lista.forEach(n => { const k = chave(n); const r = m.get(k) || { qtd: 0, vgv: 0 }; r.qtd++; r.vgv += n.valor; m.set(k, r); });
            return [ ...m.entries() ].sort((a, b) => b[1].qtd - a[1].qtd || b[1].vgv - a[1].vgv);
        };
        const tipo = n => { const im = porId.get(n.neg.construcao_id); return im ? (im.tipo_imovel || "Tipo não informado") + (im.rural ? " (rural)" : "") : "Sem imóvel ligado"; };
        const faixa = n => {
            const pd = I && I.padraoDe ? I.padraoDe(n.neg) : null;
            const nomes = { economico: "Econômico", medio: "Médio padrão", alto: "Alto padrão" };
            return (n.fin === "venda" ? "Venda · " : "Locação · ") + (pd ? nomes[pd] : "sem valor");
        };
        const bloco = (titulo, linhasG) => {
            const max = Math.max(1, ...linhasG.map(([ , r ]) => r.qtd));
            return `<div class="pg-seg-bloco"><h3>${h(titulo)}</h3>${linhasG.slice(0, 8).map(([ k, r ], i) => `<div class="pg-funil-linha">
                <span class="pg-funil-nome">${i === 0 ? "🏆 " : ""}${h(k)}</span><span class="pg-funil-barra"><i style="width:${Math.max(3, r.qtd / max * 100)}%"></i></span>
                <b>${r.qtd}</b><small>${h(curto(r.vgv))}</small></div>`).join("")}</div>`;
        };
        const tipos = grupo(tipo), faixas = grupo(faixa);
        const semImovel = lista.filter(n => !porId.has(n.neg.construcao_id)).length;
        box.innerHTML = `<div class="pg-seg">${bloco("Tipo de imóvel", tipos)}${bloco("Faixa de preço", faixas)}</div>
          <p class="pg-nota">${lista.length} negócio(s) · ${h(rotuloPer(p === "mesames" ? mesSeg : p))}. Faixas de preço: Configurações → Faixas de padrão.${semImovel ? ` ${semImovel} negócio(s) sem imóvel ligado (o histórico do Power BI não traz o tipo do imóvel).` : ""}</p>`;
    }

    // 13. parcerias: negócios fechados que vieram de corretor de outra imobiliária (ou autônomo), por imobiliária e por corretor
    function parcerias() {
        const I = window.SKLCRM && window.SKLCRM.interno;
        const parc = (I && I.parceiros) || new Map();
        const { p, lista } = doCartao("pgParc");
        const comParc = lista.filter(n => n.neg && n.neg.parceiro_id);
        const box = corpo("pgParc");
        if (!comParc.length) {
            box.innerHTML = `<p class="pg-vazio">Nenhum negócio fechado com corretor parceiro ${h(rotuloPer(p))}.</p>
              <p class="pg-nota">Para contar aqui, marque no negócio "Origem: veio de corretor parceiro?".</p>`;
            tabelas.pgParc = null;
            return;
        }
        const grupo = chave => {
            const m = new Map();
            comParc.forEach(n => { const k = chave(n); const r = m.get(k) || { qtd: 0, vgv: 0 }; r.qtd++; r.vgv += n.valor; m.set(k, r); });
            return [ ...m.entries() ].sort((a, b) => b[1].qtd - a[1].qtd || b[1].vgv - a[1].vgv);
        };
        const imob = n => { const x = parc.get(n.neg.parceiro_id); return x && (x.imobiliaria || "").trim() ? x.imobiliaria.trim() : "Sem imobiliária informada"; };
        const corr = n => { const x = parc.get(n.neg.parceiro_id); return x ? x.nome : "Parceiro"; };
        const bloco = (titulo, linhasG) => {
            const max = Math.max(1, ...linhasG.map(([ , r ]) => r.qtd));
            return `<div class="pg-seg-bloco"><h3>${h(titulo)}</h3>${linhasG.slice(0, 8).map(([ k, r ], i) => `<div class="pg-funil-linha">
                <span class="pg-funil-nome">${i === 0 ? "🏆 " : ""}${h(k)}</span><span class="pg-funil-barra"><i style="width:${Math.max(3, r.qtd / max * 100)}%"></i></span>
                <b>${r.qtd}</b><small>${h(curto(r.vgv))}</small></div>`).join("")}</div>`;
        };
        const imobs = grupo(imob), corrs = grupo(corr);
        box.innerHTML = `<div class="pg-seg">${bloco("Por imobiliária", imobs)}${bloco("Por corretor parceiro", corrs)}</div>
          <p class="pg-nota">${comParc.length} de ${lista.length} negócio(s) fechado(s) vieram de parceria · ${h(rotuloPer(p))}. Detalhes em Indicadores → Parcerias.</p>`;
        tabelas.pgParc = [ [ "Imobiliária", "Fechados", "Valor" ], ...imobs.map(([ k, r ]) => [ k, String(r.qtd), curto(r.vgv) ]) ];
    }

    // ------------------------------------------------------------------ Mercado (botão 📍 no menu lateral)
    // Mesmo cálculo do Indicadores → Mercado (mercado.js): faixas de valor, bairros (urbanos), cidades (rurais) e tipos,
    // do que FECHOU ou do que os clientes PROCURAM. Período = o do topo do painel (ou os botões do primeiro quadro).
    function mercadoDados() {
        const M = window.SKLMercado;
        if (!M || !M.resumo) return null;
        const p = perDe("pgMk"), [ ini, fim ] = intervaloDe(p);
        const R = M.resumo({ desde: new Date(ini + "T00:00:00"), ate: new Date(fim + "T23:59:59"), fonte: mk.fonte, fin: mk.fin, vMin: mk.vMin, vMax: mk.vMax });
        return R && Object.assign(R, { p, ini, fim });
    }
    function desenharMercado() {
        const grade = $("pgGrade"), M = window.SKLMercado;
        const R = mercadoDados();
        if (!R) { grade.innerHTML = `<p class="pg-vazio">Mercado indisponível nesta versão.</p>`; return; }
        const filtroAtivo = mk.vMin != null || mk.vMax != null;
        const fmtN = v => v == null ? "" : Number(v).toLocaleString("pt-BR");
        const proc = mk.fonte === "procurados";
        grade.innerHTML = [
            `<section class="pg-cartao pg-c-mkctrl" id="pgMk"><header><h2>📍 Mercado: o que ${proc ? "os clientes mais procuram" : "mais fecha"}</h2>
                <small class="pg-sub">para orientar a captação</small></header>
              ${chips("pgMk", PERIODOS, perDe("pgMk"))}
              <div class="pg-mk-chaves">
                <div class="pg-abas" role="group" aria-label="Fechados ou procurados">
                  <button type="button" data-mk-fonte="fechados" aria-pressed="${!proc}">✅ Fechados</button>
                  <button type="button" data-mk-fonte="procurados" aria-pressed="${proc}">🔎 Procurados</button></div>
                <div class="pg-abas" role="group" aria-label="Locação ou venda">
                  <button type="button" data-mk-fin="locacao" aria-pressed="${mk.fin === "locacao"}">🔑 Locação</button>
                  <button type="button" data-mk-fin="venda" aria-pressed="${mk.fin === "venda"}">🏷️ Venda</button></div>
                <div class="pg-abas" role="group" aria-label="Faixa de valor">${M.ATALHOS[mk.fin].map(([ r, a, b ]) =>
                    `<button type="button" data-mk-a="${a ?? ""}" data-mk-b="${b ?? ""}" aria-pressed="${mk.vMin === a && mk.vMax === b}">${h(r)}</button>`).join("")}
                  <button type="button" data-mk-a="" data-mk-b="" aria-pressed="${!filtroAtivo}">Todas</button></div>
                <div class="pg-mk-de"><label>De R$ <input id="pgMkMin" inputmode="decimal" autocomplete="off" placeholder="mínimo" value="${h(fmtN(mk.vMin))}" /></label>
                  <label>até R$ <input id="pgMkMax" inputmode="decimal" autocomplete="off" placeholder="máximo" value="${h(fmtN(mk.vMax))}" /></label>
                  <button type="button" class="pg-tab" id="pgMkAplicar">Filtrar</button></div>
              </div></section>`,
            cartao("pgMkQtd", "pg-c-kpi", proc ? "Clientes procurando" : "Negócios fechados"),
            cartao("pgMkMedia", "pg-c-kpi", "Valor médio"),
            cartao("pgMkMediana", "pg-c-kpi", "Valor do meio (mediana)"),
            cartao("pgMkFatia", "pg-c-kpi", "Fatia do período"),
            cartao("pgMkFaixas", "pg-c-largo", `Por faixa de valor${mk.fin === "locacao" ? " (aluguel/mês)" : ""}`, botaoTabela("pgMkFaixas")),
            cartao("pgMkTempo", "pg-c-largo", proc ? "Procura no tempo" : "Fechamentos no tempo", botaoTabela("pgMkTempo")),
            cartao("pgMkBairros", "pg-c-largo", (proc ? "Bairros mais procurados" : "Bairros que mais fecham") + " (urbanos)", botaoTabela("pgMkBairros")),
            cartao("pgMkTipos", "pg-c-largo", "Tipo de imóvel", `<div class="pg-abas" role="group">
                <button type="button" data-mk-tipos="pizza" aria-pressed="${mk.tipos === "pizza"}">◔ pizza</button>
                <button type="button" data-mk-tipos="barras" aria-pressed="${mk.tipos === "barras"}">▬ barras</button>
                <button type="button" data-mk-tipos="tabela" aria-pressed="${mk.tipos === "tabela"}">≡ tabela</button></div>`),
            cartao("pgMkCidades", "pg-c-largo", "Cidades (imóveis rurais)", botaoTabela("pgMkCidades")),
            `<section class="pg-cartao pg-c-largo" id="pgMkNota"><header><h2>Como ler</h2></header><div class="pg-corpo"></div></section>`
        ].join("");
        const fazer = {
            pgMkQtd: () => mkKpis(R), pgMkFaixas: () => mkFaixas(R), pgMkTempo: () => mkTempo(R),
            pgMkBairros: () => mkRanking("pgMkBairros", R.bairros, "Bairro", "Nenhum bairro informado nesta seleção."),
            pgMkCidades: () => mkRanking("pgMkCidades", R.cidades, "Cidade", "Nenhum imóvel rural nesta seleção."),
            pgMkTipos: () => mkTipos(R), pgMkNota: () => mkNota(R)
        };
        desenhos = fazer; tabelas = {};
        Object.keys(fazer).forEach(desenharCartao);
        redesenhar = () => [ "pgMkQtd", "pgMkFaixas", "pgMkTempo", "pgMkTipos" ].forEach(desenharCartao);

        const de = () => desenharMercado();
        const num = v => { if (String(v || "").trim() === "") return null; const n = ctx.parseValor ? ctx.parseValor(String(v)) : Number(String(v).replace(/\./g, "").replace(",", ".")); return n == null || isNaN(n) ? null : n; };
        grade.querySelectorAll("[data-per-card]").forEach(b => b.addEventListener("click", () => { per.pgMk = b.dataset.per; de(); }));
        grade.querySelectorAll("[data-mk-fonte]").forEach(b => b.addEventListener("click", () => { mk.fonte = b.dataset.mkFonte; de(); }));
        grade.querySelectorAll("[data-mk-fin]").forEach(b => b.addEventListener("click", () => { if (mk.fin !== b.dataset.mkFin) { mk.fin = b.dataset.mkFin; mk.vMin = mk.vMax = null; } de(); }));
        grade.querySelectorAll("[data-mk-a]").forEach(b => b.addEventListener("click", () => {
            mk.vMin = b.dataset.mkA === "" ? null : Number(b.dataset.mkA); mk.vMax = b.dataset.mkB === "" ? null : Number(b.dataset.mkB); de();
        }));
        grade.querySelectorAll("[data-mk-tipos]").forEach(b => b.addEventListener("click", () => { mk.tipos = b.dataset.mkTipos; de(); }));
        const aplicar = () => { mk.vMin = num($("pgMkMin").value); mk.vMax = num($("pgMkMax").value); if (mk.vMin != null && mk.vMax != null && mk.vMin > mk.vMax) [ mk.vMin, mk.vMax ] = [ mk.vMax, mk.vMin ]; de(); };
        $("pgMkAplicar").addEventListener("click", aplicar);
        [ "pgMkMin", "pgMkMax" ].forEach(id => $(id).addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); aplicar(); } }));
        grade.querySelectorAll("[data-tabela]").forEach(b => b.addEventListener("click", () => { modoTabela[b.dataset.tabela] = !modoTabela[b.dataset.tabela]; de(); }));
    }
    const mkSufixo = () => mk.fin === "locacao" ? "/mês" : "";
    function mkKpis(R) {
        const din = window.SKLMercado.dinheiro;
        const ex = eixo(R.p, R.ini, R.fim, R.filtrados), serie = ex.chaves.map(k => R.filtrados.filter(r => r.dia && ex.de(r.dia) === k).length);
        corpo("pgMkQtd").innerHTML = `<strong class="pg-heroi">${R.filtrados.length}</strong><small>${R.temFiltro ? `de ${R.todos.length} · ` : ""}${h(rotuloPer(R.p))}</small><div class="pg-faisca"></div>`;
        faisca(corpo("pgMkQtd").querySelector(".pg-faisca"), ex.chaves.map(ex.rotulo), serie, COR.s3, v => `${v} negócio(s)`);
        const comValor = R.filtrados.filter(r => r.valor != null).length;
        const mediaMes = ex.chaves.map(k => { const v = R.filtrados.filter(r => r.dia && r.valor != null && ex.de(r.dia) === k).map(r => r.valor); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; });
        corpo("pgMkMedia").innerHTML = `<strong class="pg-heroi">${h(din(R.media))}</strong><small>${mkSufixo() ? "aluguel por mês · " : ""}${comValor} com valor</small><div class="pg-faisca"></div>`;
        const comMes = mediaMes.map((v, i) => i).filter(i => mediaMes[i] > 0);   // só os meses com negócio (sem "cair a zero")
        if (comMes.length > 1) faisca(corpo("pgMkMedia").querySelector(".pg-faisca"), comMes.map(i => ex.rotulo(ex.chaves[i])), comMes.map(i => mediaMes[i]), COR.s2, v => "média " + din(v));
        const vals = R.filtrados.filter(r => r.valor != null).map(r => r.valor);
        corpo("pgMkMediana").innerHTML = `<strong class="pg-heroi">${h(din(R.mediana))}</strong><small>metade abaixo, metade acima</small>
            ${vals.length ? `<div class="pg-duplo pg-mk-extremos"><div><span>menor</span><strong>${h(din(Math.min(...vals)))}</strong></div><div><span>maior</span><strong>${h(din(Math.max(...vals)))}</strong></div></div>` : ""}`;
        const f = R.todos.length ? R.filtrados.length * 100 / R.todos.length : 0;
        corpo("pgMkFatia").innerHTML = `<div class="pg-mk-fatia">${anelGrande(f, COR.s2)}<small>${R.temFiltro ? "estão nesta faixa de valor" : "todas as faixas de valor"}</small></div>`;
    }
    function mkFaixas(R) {
        const box = corpo("pgMkFaixas");
        if (!R.todos.length) { box.innerHTML = `<p class="pg-vazio">Nada ${h(rotuloPer(R.p))}.</p>`; return; }
        const dentro = fx => (mk.vMin == null || fx[1] > mk.vMin) && (mk.vMax == null || fx[0] < mk.vMax);
        const k = v => v >= 1e6 ? (v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "mi" : v >= 1000 ? (v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "k" : String(v);
        const curtoF = fx => fx[1] === Infinity ? k(fx[0]) + "+" : !fx[0] ? "até " + k(fx[1]) : k(fx[0]) + "–" + k(fx[1]);
        tabelas.pgMkFaixas = [ [ "Faixa de valor", "Quantidade" ], ...R.faixas.map(f => [ f.rotulo, String(f.qtd) ]) ];
        const filtrar = i => { const fx = R.faixas[i].fx; mk.vMin = fx[0] || null; mk.vMax = fx[1] === Infinity ? null : fx[1]; dica(null); desenharMercado(); };
        if (box.clientWidth < 420) { // celular: barras deitadas (os rótulos não cabem embaixo)
            const max = Math.max(1, ...R.faixas.map(f => f.qtd));
            box.innerHTML = `<div class="pg-seg-bloco pg-mk-rank">${R.faixas.map((f, i) => `<button type="button" class="pg-funil-linha pg-mk-faixa${R.temFiltro && !dentro(f.fx) ? " fora" : ""}" data-mk-fx="${i}">
                <span class="pg-funil-nome">${h(curtoF(f.fx))}</span><span class="pg-funil-barra"><i style="width:${f.qtd ? Math.max(3, f.qtd / max * 100) : 0}%"></i></span><b>${f.qtd}</b><small></small></button>`).join("")}</div>
                <p class="pg-nota">Toque numa faixa para filtrar.</p>`;
            box.querySelectorAll("[data-mk-fx]").forEach(b => b.addEventListener("click", () => filtrar(Number(b.dataset.mkFx))));
            return;
        }
        barras(box, R.faixas.map(f => curtoF(f.fx)), R.faixas.map(f => f.qtd), COR.s1, null, v => String(Math.round(v)), R.faixas.map(f => f.rotulo), {
            cores: R.faixas.map(f => R.temFiltro && !dentro(f.fx) ? clarear(COR.s1, 0.72) : COR.s1), todosRotulos: true,
            dica: i => `<b>${h(R.faixas[i].rotulo)}</b><br>${R.faixas[i].qtd} negócio(s)<br><small>toque para filtrar</small>`,
            aoClicar: filtrar
        });
    }
    function mkTempo(R) {
        const ex = eixo(R.p, R.ini, R.fim, R.filtrados);
        const qtd = ex.chaves.map(k => R.filtrados.filter(r => r.dia && ex.de(r.dia) === k).length);
        tabelas.pgMkTempo = [ [ ex.chaves[0] && ex.chaves[0].length > 7 ? "Dia" : "Mês", "Quantidade" ], ...ex.chaves.map((k, i) => [ ex.rotulo(k), String(qtd[i]) ]) ];
        linhas(corpo("pgMkTempo"), ex.chaves.map(ex.rotulo), [ { nome: mk.fonte === "procurados" ? "Procuras" : "Fechados", cor: COR.s2, valores: qtd } ], x => String(Math.round(x)), true);
    }
    function mkRanking(id, itens, nomeCol, vazio) {
        const din = window.SKLMercado.dinheiro, box = corpo(id);
        tabelas[id] = [ [ nomeCol, "Quantidade", "Valor médio" ], ...itens.map(i => [ i.nome, String(i.qtd), i.nv ? din(i.soma / i.nv) + mkSufixo() : "" ]) ];
        if (!itens.length) { box.innerHTML = `<p class="pg-vazio">${h(vazio)}</p>`; return; }
        const max = Math.max(1, ...itens.map(i => i.qtd));
        box.innerHTML = `<div class="pg-seg-bloco pg-mk-rank">${itens.slice(0, 10).map((i, k) => `<div class="pg-funil-linha" data-mk-i="${k}">
            <span class="pg-funil-nome">${k === 0 ? "🏆 " : ""}${h(i.nome)}</span><span class="pg-funil-barra"><i style="width:${Math.max(3, i.qtd / max * 100)}%"></i></span>
            <b>${i.qtd}</b><small>${i.nv ? "média " + h(din(i.soma / i.nv)) + mkSufixo() : ""}</small></div>`).join("")}</div>
            ${itens.length > 10 ? `<p class="pg-nota">+${itens.length - 10} outro(s) — veja em ≡ tabela.</p>` : ""}`;
        box.querySelectorAll("[data-mk-i]").forEach(l => { const i = itens[Number(l.dataset.mkI)]; ligarDica(l, () => `<b>${h(i.nome)}</b><br>${i.qtd} negócio(s)${i.nv ? `<br>Valor médio: <b>${h(din(i.soma / i.nv))}${mkSufixo()}</b>` : ""}`); });
    }
    function mkTipos(R) {
        const din = window.SKLMercado.dinheiro, box = corpo("pgMkTipos"), itens = R.tipos;
        if (!itens.length) { box.innerHTML = `<p class="pg-vazio">Sem tipo informado nesta seleção.</p>`; return; }
        if (mk.tipos === "tabela") { tabelas.pgMkTipos = [ [ "Tipo", "Quantidade", "Valor médio" ], ...itens.map(i => [ i.nome, String(i.qtd), i.nv ? din(i.soma / i.nv) + mkSufixo() : "" ]) ]; mostrarTabela("pgMkTipos"); return; }
        const total = itens.reduce((s, i) => s + i.qtd, 0);
        const cores = [ COR.s1, COR.s2, COR.s3, clarear(COR.s2, 0.45), clarear(COR.s1, 0.62), "#7c9a5c", "#b07aa1" ];
        const top = itens.slice(0, 6), resto = itens.slice(6).reduce((s, i) => s + i.qtd, 0);
        const partes = [ ...top.map((i, k) => ({ nome: i.nome, v: i.qtd, cor: cores[k], media: i.nv ? i.soma / i.nv : null })), ...(resto ? [ { nome: "Outros", v: resto, cor: "#9aa6ab", media: null } ] : []) ];
        const dicaDe = p => `<b>${h(p.nome)}</b><br>${p.v} negócio(s) · ${h(pct(p.v / total * 100))}${p.media ? `<br>Valor médio: <b>${h(din(p.media))}${mkSufixo()}</b>` : ""}`;
        if (mk.tipos === "barras") {
            barras(box, partes.map(p => p.nome), partes.map(p => p.v), COR.s1, null, v => String(Math.round(v)), partes.map(p => p.nome), {
                cores: partes.map(p => p.cor), todosRotulos: true, dica: i => dicaDe(partes[i])
            });
            return;
        }
        const legenda = `<ul class="pg-partes">${partes.map(p => `<li><i style="background:${p.cor}"></i><span>${h(p.nome)}</span><b>${p.v}</b><small>${h(pct(p.v / total * 100))}</small></li>`).join("")}</ul>`;
        const RR = 70, cx = 80, cy = 80;
        let ang = -Math.PI / 2;
        const fatias = partes.map((p, k) => {
            const a0 = ang, a1 = ang + p.v / total * 2 * Math.PI; ang = a1;
            if (partes.length === 1) return `<circle cx="${cx}" cy="${cy}" r="${RR}" fill="${p.cor}" data-parte="${k}"/>`;
            const x0 = cx + RR * Math.cos(a0), y0 = cy + RR * Math.sin(a0), x1 = cx + RR * Math.cos(a1), y1 = cy + RR * Math.sin(a1);
            return `<path d="M${cx},${cy}L${x0.toFixed(2)},${y0.toFixed(2)}A${RR},${RR} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1.toFixed(2)},${y1.toFixed(2)}Z" fill="${p.cor}" stroke="#fff" stroke-width="2" data-parte="${k}"/>`;
        }).join("");
        box.innerHTML = `<div class="pg-pizza"><svg viewBox="0 0 160 160" width="160" height="160" role="img" aria-label="Tipos de imóvel">${fatias}</svg>${legenda}</div>`;
        box.querySelectorAll("[data-parte]").forEach(sp => { const p = partes[Number(sp.dataset.parte)]; ligarDica(sp, () => dicaDe(p)); });
    }
    function mkNota(R) {
        const proc = mk.fonte === "procurados";
        corpo("pgMkNota").innerHTML = `<ul class="pg-mk-nota">${[
            proc ? "Procurados = negócios abertos no período (inclui contatos do site e dos portais): o que o cliente procura ou o imóvel em que se interessou. Cada bairro pedido conta uma vez."
                : "Fechados = negócios ganhos no período + contratos lançados no Financeiro sem negócio.",
            "Toque numa barra das faixas de valor para ver só aquela faixa nos outros quadros (\"Todas\" volta).",
            R.semLocal ? `${R.semLocal} sem bairro ou cidade: entram nas faixas de valor${R.historico ? ` (${R.historico} são do histórico do Power BI, que não traz o imóvel)` : ""}.` : "",
            proc ? "Para a procura ficar completa, preencha \"O que o cliente procura\" nas negociações." : "Os bairros aparecem nos negócios com imóvel ligado e nos contratos com bairro preenchido."
        ].filter(Boolean).map(t => `<li>${h(t)}</li>`).join("")}</ul>`;
    }

    // ------------------------------------------------------------------ dica (tooltip)
    function dica(html, x, y) {
        const el = $("pgDica");
        if (!el) return;
        if (!html) { el.hidden = true; return; }
        el.innerHTML = html; el.hidden = false;
        const w = el.offsetWidth, hh = el.offsetHeight;
        el.style.left = Math.min(Math.max(8, x + 14), window.innerWidth - w - 8) + "px";
        el.style.top = Math.min(Math.max(8, y - hh - 12), window.innerHeight - hh - 8) + "px";
    }
    function ligarDica(el, conteudo) {
        el.addEventListener("mousemove", e => dica(conteudo(), e.clientX, e.clientY));
        el.addEventListener("mouseleave", () => dica(null));
        el.addEventListener("click", e => { const r = el.getBoundingClientRect(); dica(conteudo(), r.left + r.width / 2, r.top); e.stopPropagation(); });
    }

    // ------------------------------------------------------------------ gráficos (SVG)
    const NS = "http://www.w3.org/2000/svg";
    function svg(w, hgt) { const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", `0 0 ${w} ${hgt}`); s.setAttribute("width", w); s.setAttribute("height", hgt); return s; }
    function el(nome, attrs, pai) { const e = document.createElementNS(NS, nome); Object.entries(attrs).forEach(([ k, v ]) => e.setAttribute(k, v)); if (pai) pai.appendChild(e); return e; }
    function escala(max) { // topo "redondo" para a grade
        if (!(max > 0)) return 1;
        const p = Math.pow(10, Math.floor(Math.log10(max))), f = max / p;
        return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
    }
    function faisca(box, rotulos, valores, cor, fmt) {
        if (!box) return;
        box.innerHTML = "";
        const w = Math.max(box.clientWidth, 160), hgt = 56, max = Math.max(...valores, 1), n = valores.length;
        const s = svg(w, hgt);
        const px = i => n === 1 ? w / 2 : 6 + i * (w - 12) / (n - 1), py = v => hgt - 8 - v / max * (hgt - 16);
        el("path", { d: valores.map((v, i) => `${i ? "L" : "M"}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(""), fill: "none", stroke: cor, "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, s);
        const i = valores.length - 1;
        el("circle", { cx: px(i), cy: py(valores[i]), r: 4, fill: cor, stroke: "#fff", "stroke-width": 2 }, s);
        box.appendChild(s);
        const alvo = el("rect", { x: 0, y: 0, width: w, height: hgt, fill: "transparent" }, s);
        alvo.addEventListener("mousemove", e => {
            const r = s.getBoundingClientRect(); const k = Math.max(0, Math.min(n - 1, Math.round((e.clientX - r.left - 6) / ((w - 12) / Math.max(n - 1, 1)))));
            dica(`<b>${h(rotulos[k])}</b><br>${h(fmt ? fmt(valores[k]) : dinheiro(valores[k]))}`, e.clientX, e.clientY);
        });
        alvo.addEventListener("mouseleave", () => dica(null));
    }
    // linhas com eixo único, grade discreta, legenda (2+ séries), mira vertical e dica com todas as séries do mês
    function linhas(box, rotulos, series, fmt, area) {
        box.innerHTML = "";
        if (series.length > 1) box.insertAdjacentHTML("beforeend", `<div class="pg-legenda">${series.map(s => `<span><i style="background:${s.cor}"></i>${h(s.nome)}</span>`).join("")}</div>`);
        const w = Math.max(box.clientWidth, 260), hgt = 210, esq = 56, dir = 14, topo = 12, base = 26;
        const bruto = Math.max(1, ...series.flatMap(s => s.valores));
        // contagens pequenas: grade em números inteiros (sem 1, 2, 2, 2 repetidos)
        const inteiro = series.every(s => s.valores.every(v => Number.isInteger(v)));
        const max = inteiro && bruto <= 4 ? bruto : escala(bruto);
        const nTicks = inteiro && bruto <= 4 ? bruto : 4;
        const n = rotulos.length, larg = w - esq - dir, alt = hgt - topo - base;
        const px = i => esq + (n === 1 ? larg / 2 : i * larg / (n - 1)), py = v => topo + alt - v / max * alt;
        const s = svg(w, hgt);
        for (let k = 0; k <= nTicks; k++) {
            const v = max * k / nTicks, y = py(v);
            el("line", { x1: esq, x2: w - dir, y1: y, y2: y, stroke: "#e3eef0", "stroke-width": 1 }, s);
            el("text", { x: esq - 8, y: y + 4, "text-anchor": "end", class: "pg-eixo" }, s).textContent = fmt(v);
        }
        const passo = Math.ceil(n / Math.max(1, Math.floor(larg / 46)));
        rotulos.forEach((r, i) => { if (i % passo === 0 || i === n - 1) el("text", { x: px(i), y: hgt - 8, "text-anchor": "middle", class: "pg-eixo" }, s).textContent = r; });
        series.forEach(se => {
            const d = se.valores.map((v, i) => `${i ? "L" : "M"}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join("");
            if (area) el("path", { d: `${d}L${px(n - 1).toFixed(1)},${py(0)}L${px(0).toFixed(1)},${py(0)}Z`, fill: se.cor, opacity: 0.1 }, s);
            el("path", { d, fill: "none", stroke: se.cor, "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" }, s);
            // marca no maior valor (rótulo seletivo, não em todo ponto)
            const iMax = se.valores.indexOf(Math.max(...se.valores));
            if (se.valores[iMax] > 0) {
                el("circle", { cx: px(iMax), cy: py(se.valores[iMax]), r: 4.5, fill: se.cor, stroke: "#fff", "stroke-width": 2 }, s);
                el("text", { x: px(iMax), y: py(se.valores[iMax]) - 9, "text-anchor": "middle", class: "pg-rotulo" }, s).textContent = fmt(se.valores[iMax]);
            }
        });
        const mira = el("line", { x1: 0, x2: 0, y1: topo, y2: topo + alt, stroke: "#9fb6bd", "stroke-width": 1, "stroke-dasharray": "3 3", visibility: "hidden" }, s);
        const pontos = series.map(se => el("circle", { r: 4.5, fill: se.cor, stroke: "#fff", "stroke-width": 2, visibility: "hidden" }, s));
        const alvo = el("rect", { x: esq, y: topo, width: larg, height: alt, fill: "transparent" }, s);
        const mover = (cx, cy) => {
            const r = s.getBoundingClientRect(), x = (cx - r.left) * (w / r.width);
            const i = Math.max(0, Math.min(n - 1, Math.round(n === 1 ? 0 : (x - esq) / (larg / (n - 1)))));
            mira.setAttribute("x1", px(i)); mira.setAttribute("x2", px(i)); mira.setAttribute("visibility", "visible");
            pontos.forEach((p, k) => { p.setAttribute("cx", px(i)); p.setAttribute("cy", py(series[k].valores[i])); p.setAttribute("visibility", "visible"); });
            dica(`<b>${h(rotulos[i])}</b>${series.map(se => `<br><i class="pg-dot" style="background:${se.cor}"></i>${h(se.nome)}: <b>${h(fmt(se.valores[i]))}</b>`).join("")}`, cx, cy);
        };
        alvo.addEventListener("mousemove", e => mover(e.clientX, e.clientY));
        alvo.addEventListener("touchstart", e => { const t = e.touches[0]; mover(t.clientX, t.clientY); }, { passive: true });
        alvo.addEventListener("mouseleave", () => { mira.setAttribute("visibility", "hidden"); pontos.forEach(p => p.setAttribute("visibility", "hidden")); dica(null); });
        box.appendChild(s);
    }
    // barras de uma série (cantos arredondados no topo, 2px de folga), com a meta como linha de referência
    function barras(box, rotulos, valores, cor, ref, fmt, nomes, op) {
        op = op || {};
        box.innerHTML = "";
        if (!valores.length) { box.innerHTML = `<p class="pg-vazio">${h(op.vazio || "Nenhum negócio de corretor neste trimestre.")}</p>`; return; }
        const w = Math.max(box.clientWidth, 260), hgt = 220, esq = 56, dir = 10, topo = 16, base = 40;
        const max = escala(Math.max(...valores, ref || 0, 1)), n = valores.length, larg = w - esq - dir, alt = hgt - topo - base;
        const banda = larg / n, bw = Math.min(42, banda - 6), py = v => topo + alt - v / max * alt;
        const s = svg(w, hgt);
        for (let k = 0; k <= 4; k++) {
            const v = max * k / 4, y = py(v);
            el("line", { x1: esq, x2: w - dir, y1: y, y2: y, stroke: "#e3eef0", "stroke-width": 1 }, s);
            el("text", { x: esq - 8, y: y + 4, "text-anchor": "end", class: "pg-eixo" }, s).textContent = fmt(v);
        }
        valores.forEach((v, i) => {
            const x = esq + i * banda + (banda - bw) / 2, y = py(v), hb = Math.max(py(0) - y, 1), r = Math.min(4, bw / 2, hb);
            el("path", { d: `M${x},${py(0)}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${py(0)}Z`, fill: op.cores ? op.cores[i] : cor }, s);
            const t = el("text", { x: x + bw / 2, y: hgt - base + 14, "text-anchor": "middle", class: "pg-eixo" }, s);
            const cabe = Math.max(3, Math.min(11, Math.floor(banda / 7)));   // celular: barras estreitas, nome mais curto
            t.textContent = rotulos[i].length > cabe ? rotulos[i].slice(0, cabe - 1) + "…" : rotulos[i];
            const alvo = el("rect", { x: esq + i * banda, y: topo, width: banda, height: alt + 20, fill: "transparent" }, s);
            if (op.aoClicar) { alvo.style.cursor = "pointer"; alvo.addEventListener("click", () => op.aoClicar(i)); }
            ligarDica(alvo, () => op.dica ? op.dica(i) : `<b>${h(nomes[i])}</b><br>VGC: <b>${h(dinheiro(v))}</b>${ref != null ? `<br>${v > ref ? "bateu a meta" : "abaixo da meta"} (${h(curto(ref))})` : ""}`);
        });
        if (op.todosRotulos) valores.forEach((v, i) => { if (v > 0) el("text", { x: esq + i * banda + banda / 2, y: py(v) - 6, "text-anchor": "middle", class: "pg-rotulo" }, s).textContent = fmt(v); });
        else el("text", { x: esq + banda * 0 + (banda - bw) / 2 + bw / 2, y: py(valores[0]) - 6, "text-anchor": "middle", class: "pg-rotulo" }, s).textContent = fmt(valores[0]);
        if (ref != null) {
            const y = py(ref);
            el("line", { x1: esq, x2: w - dir, y1: y, y2: y, stroke: "#52514e", "stroke-width": 1.5, "stroke-dasharray": "5 4" }, s);
            el("text", { x: w - dir, y: y - 5, "text-anchor": "end", class: "pg-rotulo" }, s).textContent = "meta " + fmt(ref);
        }
        box.appendChild(s);
    }
    function anel(p, cor, valor, titulo, sub) {
        const r = 36, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, p));
        return `<div class="pg-anel"><svg viewBox="0 0 96 96" width="96" height="96" aria-hidden="true">
            <circle cx="48" cy="48" r="${r}" fill="none" stroke="#e6eef2" stroke-width="9"/>
            ${v > 0 ? `<circle cx="48" cy="48" r="${r}" fill="none" stroke="${cor}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${(c * v / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 48 48)"/>` : ""}
          </svg><strong>${h(valor)}</strong><span>${h(titulo)}</span><small>${h(sub)}</small></div>`;
    }
    function anelGrande(p, cor) {
        const r = 62, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, p));
        return `<div class="pg-anel-g"><svg viewBox="0 0 150 150" width="150" height="150" aria-hidden="true">
            <circle cx="75" cy="75" r="${r}" fill="none" stroke="#e6eef2" stroke-width="12"/>
            ${v > 0 ? `<circle cx="75" cy="75" r="${r}" fill="none" stroke="${cor}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(c * v / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 75 75)"/>` : ""}
          </svg><b>${h(pct(v))}</b></div>`;
    }
    function calendario(box, f) {
        const hoje = new Date(), a = hoje.getFullYear(), m = hoje.getMonth();
        const mm = `${a}-${String(m + 1).padStart(2, "0")}`;
        const rec = (f.recebiveis || []).filter(r => !r.recebido_em && !r.recebido_sem_data && String(r.vencimento).startsWith(mm));
        const des = (f.lancamentos || []).filter(l => !l.pago_em && !l.pago_sem_data && String(l.vencimento).startsWith(mm));
        const dias = new Date(a, m + 1, 0).getDate(), ini = new Date(a, m, 1).getDay();
        const nomeMes = hoje.toLocaleDateString("pt-BR", { month: "long" });
        let html = `<div class="pg-cal-mes">${h(nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1) + " de " + a)}</div>
          <div class="pg-legenda"><span><i style="background:${COR.s1}"></i>a receber</span><span><i style="background:${COR.s2}"></i>a pagar</span></div>
          <div class="pg-cal">${[ "D", "S", "T", "Q", "Q", "S", "S" ].map(x => `<b>${x}</b>`).join("")}${"<span></span>".repeat(ini)}`;
        for (let d = 1; d <= dias; d++) {
            const iso = `${mm}-${String(d).padStart(2, "0")}`;
            const r = rec.filter(x => x.vencimento === iso), p = des.filter(x => x.vencimento === iso);
            const cls = [ d === hoje.getDate() ? "hoje" : "", r.length ? "rec" : "", p.length ? "pag" : "" ].filter(Boolean).join(" ");
            html += `<span class="${cls}" data-dia="${iso}">${d}</span>`;
        }
        box.innerHTML = html + `</div>`;
        box.querySelectorAll("[data-dia]").forEach(sp => {
            const iso = sp.dataset.dia, r = rec.filter(x => x.vencimento === iso), p = des.filter(x => x.vencimento === iso);
            if (!r.length && !p.length) return;
            ligarDica(sp, () => `<b>${h(dataBr(iso))}</b>${r.length ? `<br><i class="pg-dot" style="background:${COR.s1}"></i>A receber: <b>${h(dinheiro(r.reduce((s, x) => s + Number(x.valor || 0), 0)))}</b> (${r.length})` : ""}${p.length ? `<br><i class="pg-dot" style="background:${COR.s2}"></i>A pagar: <b>${h(dinheiro(p.reduce((s, x) => s + Number(x.valor || 0), 0)))}</b> (${p.length})` : ""}`);
        });
    }
    function despesas(box, planos, rotulo) {
        if (!planos.length) { box.innerHTML = `<p class="pg-vazio">Nenhuma despesa paga ${h(rotulo || "no período")}.</p>`; return; }
        const total = planos.reduce((s, p) => s + Number(p.total), 0);
        const cores = [ COR.s1, COR.s2, COR.s3, clarear(COR.s2, 0.45), clarear(COR.s1, 0.62), "#7c9a5c", "#b07aa1" ];
        const nTop = modoDesp === "pizza" ? 6 : 4;
        const top = planos.slice(0, nTop), resto = planos.slice(nTop).reduce((s, p) => s + Number(p.total), 0);
        const partes = [ ...top.map((p, i) => ({ nome: p.nome, v: Number(p.total), cor: cores[i] })), ...(resto > 0 ? [ { nome: "Outros", v: resto, cor: "#9aa6ab" } ] : []) ];
        const legenda = `<ul class="pg-partes">${partes.map(p => `<li><i style="background:${p.cor}"></i><span>${h(p.nome)}</span><b>${h(dinheiro(p.v))}</b><small>${h(pct(p.v / total * 100))}</small></li>`).join("")}</ul>`;
        const rodape = `<p class="pg-nota">Total pago (${h(rotulo || "período")}): <b>${h(dinheiro(total))}</b></p>`;
        if (modoDesp === "pizza") {
            const R = 70, cx = 80, cy = 80;
            let ang = -Math.PI / 2;
            const fatias = partes.map(p => {
                const a0 = ang, a1 = ang + p.v / total * 2 * Math.PI; ang = a1;
                if (partes.length === 1) return `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${p.cor}" data-parte="${h(p.nome)}"/>`;
                const x0 = cx + R * Math.cos(a0), y0 = cy + R * Math.sin(a0), x1 = cx + R * Math.cos(a1), y1 = cy + R * Math.sin(a1);
                return `<path d="M${cx},${cy}L${x0.toFixed(2)},${y0.toFixed(2)}A${R},${R} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1.toFixed(2)},${y1.toFixed(2)}Z" fill="${p.cor}" stroke="#fff" stroke-width="2" data-parte="${h(p.nome)}"/>`;
            }).join("");
            box.innerHTML = `<div class="pg-pizza"><svg viewBox="0 0 160 160" width="160" height="160" role="img" aria-label="Despesas por plano de contas">${fatias}</svg>${legenda}</div>${rodape}`;
        } else {
            box.innerHTML = `<div class="pg-pilha">${partes.map(p => `<span style="width:${(p.v / total * 100).toFixed(2)}%;background:${p.cor}" data-parte="${h(p.nome)}"></span>`).join("")}</div>${legenda}${rodape}`;
        }
        box.querySelectorAll("[data-parte]").forEach(sp => { const p = partes.find(x => x.nome === sp.dataset.parte); ligarDica(sp, () => `<b>${h(p.nome)}</b><br>${h(dinheiro(p.v))} · ${h(pct(p.v / total * 100))}`); });
    }

    // 20/12/2026: tela "💵 VGC efetivo" (vgc-efetivo.js) — usa o período do topo e o seletor de casa/parceiros
    function desenharEfetivo() {
        const grade = $("pgGrade");
        if (!window.SKLVgce) { grade.innerHTML = `<p class="pg-vazio">VGC efetivo indisponível nesta versão.</p>`; return; }
        const [ ini, fim ] = intervaloDe(periodo);
        window.SKLVgce.desenhar({ grade, ctx, h, dinheiro, curto, COR, parte, filtro, intervalo: [ ini, fim ], rotulo: rotuloPer(periodo),
            eixo: (i, f, lista) => eixo(periodo, i, f, lista), linhas, barras, dataBr, hojeIso, fechar,
            redesenhar: () => { if (ultimo && tela === "vgce") desenhar(ultimo); } });
    }
    function abrirTela(t) { abrir(); escolherTela(t); }

    function sair() { fechar(); ultimo = null; const b = $("painelAbrir"); if (b) b.hidden = true; }

    window.SKLPainel = { iniciar, abrir, abrirTela, fechar, sair };
})();
