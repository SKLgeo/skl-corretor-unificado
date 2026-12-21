// 10/12/2026 (Cerrado: "ver as vendas só do corretor, só do parceiro ou dos dois; o corretor aparece recebendo tudo"):
// cada negócio fechado (CRM ou contrato lançado direto no Financeiro) com a parte dos corretores da casa e a dos parceiros
// de fora (RPC bi_negocios). VGC da casa = comissão − parte dos parceiros, dividida entre os corretores na proporção da
// divisão do negócio. VGV de cada um = valor do imóvel × a fatia da comissão que é dele.
// Usado pelo Painel (seletor "Casa e parceiros | Só a casa | Só parceiros" e "VGC por corretor") e pelos Indicadores
// (quadro "🏆 Ranking da equipe": Total | Venda | Aluguel | Captação). As metas continuam com a regra delas (Comissões → Metas).
(function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const h = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const dinheiro = v => "R$ " + Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const PARTES = [ [ "ambos", "🏠🤝 Casa e parceiros" ], [ "casa", "🏠 Só corretores da casa" ], [ "parceiros", "🤝 Só parceiros" ] ];
    const ROT_PARTE = { ambos: "casa e parceiros", casa: "só corretores da casa", parceiros: "só parceiros" };
    let cache = null, cacheCarteira = null, cacheEm = 0;
    // 15/12/2026 (Cerrado, conferência com o B.I.): VGV de cada corretor = valor INTEIRO do imóvel em cada negócio de que
    // participou (como no Power BI deles) ou proporcional à parte da comissão. Escolha guardada no aparelho; padrão inteiro.
    // O total da tabela conta cada negócio uma vez só (no B.I. o total somava o imóvel uma vez por corretor).
    const CHAVE_VGV = "sklu_alug_vgv_corretor";
    const MODOS_VGV = [ [ "integral", "VGV: valor inteiro do imóvel (como no B.I.)" ], [ "proporcional", "VGV: proporcional à parte de cada um" ] ];
    function modoVgv() { try { return localStorage.getItem(CHAVE_VGV) === "proporcional" ? "proporcional" : "integral"; } catch (e) { return "integral"; } }
    function definirModoVgv(v) { try { localStorage.setItem(CHAVE_VGV, v === "proporcional" ? "proporcional" : "integral"); } catch (e) { /* sem armazenamento */ } }
    // liga um <select> à escolha do modo; aoMudar redesenha a tela
    function ligarSeletorVgv(sel, aoMudar) {
        if (!sel) return;
        sel.innerHTML = MODOS_VGV.map(([ v, t ]) => `<option value="${v}">${t}</option>`).join("");
        sel.value = modoVgv();
        sel.onchange = () => { definirModoVgv(sel.value); if (aoMudar) aoMudar(); };
    }
    const notaVgv = () => modoVgv() === "integral"
        ? "VGV = valor inteiro do imóvel em cada negócio de que a pessoa participou (como no B.I.); o total conta cada negócio uma vez só."
        : "VGV = valor do imóvel na mesma proporção da comissão de cada um.";
    // VGV total das pessoas mostradas: cada negócio uma vez só
    function totalVgv(ps, parte) {
        if (ps.length === 1) return ps[0].vgv;
        const vistos = new Map();
        // no VGC efetivo cada parcela recebida é um pedaço do negócio (mesma chave, datas diferentes): conta cada pedaço uma vez
        ps.forEach(p => p.itens.forEach(it => vistos.set(it.d.chave + (it.d.fr != null ? "|" + it.d.peca : ""), it.d)));
        const integral = modoVgv() === "integral";
        return [ ...vistos.values() ].reduce((s, d) => s + d.valor * (integral ? 1 : fator(d, parte)), 0);
    }

    const chaveDe = d => d.origem === "negocio" ? d.ref_id : (d.origem === "contrato_venda" ? "cv-" : "cl-") + d.ref_id;
    function agrupar(lista) {
        const m = new Map();
        (lista || []).forEach(p => {
            const nome = String(p.nome || "Parceiro").trim() || "Parceiro", k = nome.toLowerCase();
            const r = m.get(k) || { nome, valor: 0 };
            r.valor += Number(p.valor || 0);
            m.set(k, r);
        });
        return [ ...m.values() ];
    }
    function normalizar(d) {
        const com = Number(d.comissao_total || 0), parc = Math.min(Number(d.parceiro_valor || 0), com);
        const r = d.receb || {};
        const receb = { total: Number(r.total || 0), qtd: Number(r.qtd || 0), recebido: Number(r.recebido || 0), importado: !!r.importado,
            recebidos: (r.recebidos || []).map(x => ({ ...x, dia: String(x.dia || "").slice(0, 10), valor: Number(x.valor || 0) })),
            abertas: (r.abertas || []).map(x => ({ ...x, valor: Number(x.valor || 0) })) };
        return { ...d, com, parc, valor: Number(d.valor || 0), fracParc: com > 0 ? parc / com : 0, parceiros: agrupar(d.parceiros), casa: d.casa || [], chave: chaveDe(d), receb };
    }
    // 15/12/2026: os negócios importados do histórico (planilha/Power BI) têm só o NOME do corretor, sem a conta. Para a mesma
    // pessoa não aparecer em duas linhas ("Roberta Vilalba" e "Roberta Vilalba Reis"), o nome sem conta é ligado à conta cujo
    // nome bate: igual, ou todas as palavras de um contidas no outro (sem acento, sem "de/da/dos"), só se houver UMA conta assim.
    // Só agrupa na tela; nada é gravado.
    const PALAVRAS_FORA = new Set([ "de", "da", "do", "das", "dos", "e" ]);
    const palavras = n => String(n || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(x => x && !PALAVRAS_FORA.has(x));
    function ligarNomes(lista) {
        const contas = new Map();
        lista.forEach(d => d.casa.forEach(c => { if (c.usuario_id && c.nome) contas.set(c.usuario_id, { id: c.usuario_id, nome: c.nome, p: palavras(c.nome) }); }));
        const todas = [ ...contas.values() ], cacheNome = new Map();
        const contem = (a, b) => a.length && a.every(x => b.includes(x));
        const achar = nome => {
            if (cacheNome.has(nome)) return cacheNome.get(nome);
            const p = palavras(nome);
            let c = todas.filter(u => u.p.join(" ") === p.join(" "));
            if (!c.length) c = todas.filter(u => contem(p, u.p) || contem(u.p, p));
            const r = c.length === 1 ? c[0] : null;
            cacheNome.set(nome, r);
            return r;
        };
        lista.forEach(d => d.casa.forEach(c => {
            if (c.usuario_id || !c.nome) return;
            const u = achar(c.nome);
            if (u) { c.nome_original = c.nome; c.usuario_id = u.id; c.nome = u.nome; }
        }));
        return lista;
    }
    // todos os negócios da carteira (o filtro de período é feito na tela); guarda 60 s
    function negocios(ctx, forcar) {
        if (!ctx || !ctx.sb) return Promise.resolve([]);
        const cart = ctx.carteiraId();
        if (forcar || !cache || cacheCarteira !== cart || Date.now() - cacheEm > 60000) {
            cacheCarteira = cart; cacheEm = Date.now();
            cache = ctx.sb.rpc("bi_negocios", { p_carteira: cart, p_ini: null, p_fim: null })
                .then(r => { if (r.error) { cache = null; throw r.error; } return ligarNomes((r.data || []).map(normalizar)); });
        }
        return cache;
    }
    // quanto do negócio conta para a parte escolhida (1 = inteiro)
    function fator(d, parte) {
        if (!d) return parte === "parceiros" ? 0 : 1;
        return parte === "casa" ? 1 - d.fracParc : parte === "parceiros" ? d.fracParc : 1;
    }
    // pessoas (corretores da casa e/ou parceiros) com a parte de cada um, do maior VGC para o menor
    function pessoas(lista, parte, modo) {
        const m = new Map(), integral = (modo || modoVgv()) === "integral";
        const somar = (chave, nome, tipo, d, vgc, vgv) => {
            const p = m.get(chave) || { chave, nome, tipo, vgc: 0, vgv: 0, negocios: new Set(), itens: [] };
            p.vgc += vgc; p.vgv += vgv; p.negocios.add(d.chave); p.itens.push({ d, vgc, vgv });
            m.set(chave, p);
        };
        lista.forEach(d => {
            if (parte !== "parceiros") d.casa.forEach(c => {
                const vgc = Number(c.vgc || 0);
                const vgv = integral ? d.valor : d.com > 0 ? d.valor * vgc / d.com : (d.casa.length ? d.valor * (1 - d.fracParc) / d.casa.length : 0);
                somar(c.usuario_id || "n:" + String(c.nome || "").toLowerCase(), c.nome || "Sem nome", "casa", d, vgc, vgv);
            });
            if (parte !== "casa") d.parceiros.forEach(p => {
                const vgc = Math.min(p.valor, d.com || p.valor);
                somar("p:" + p.nome.toLowerCase(), p.nome, "parceiro", d, vgc, integral ? d.valor : d.com > 0 ? d.valor * vgc / d.com : 0);
            });
        });
        return [ ...m.values() ].sort((a, b) => b.vgc - a.vgc || a.nome.localeCompare(b.nome, "pt-BR"));
    }

    // ------------------------------------------------------------------ VGC efetivo (20/12/2026, Cerrado)
    // VGC efetivo = só a comissão que entrou no caixa (parcela de comissão marcada "Recebido" no Financeiro). Cada parcela
    // recebida vira um "pedaço" do negócio com a fração recebida (parcela ÷ total das parcelas) e a data em que entrou —
    // ou, se a imobiliária escolheu (Metas → Editar metas), a data do contrato. Sem parcela lançada, o negócio conta zero.
    let cfg = null, cfgCarteira = null;
    function config(ctx, forcar) {
        if (!ctx || !ctx.sb) return Promise.resolve({ data: "recebimento", metas_base: "gerado", avisos: true });
        const cart = ctx.carteiraId();
        if (forcar || !cfg || cfgCarteira !== cart) {
            cfgCarteira = cart;
            cfg = ctx.sb.rpc("vgce_config", { p_carteira: cart })
                .then(r => r.error || !r.data ? { data: "recebimento", metas_base: "gerado", avisos: true } : r.data);
        }
        return cfg;
    }
    function escalar(d, fr, dia, peca) {
        return { ...d, dia, fr, peca: peca || dia, valor: d.valor * fr, com: d.com * fr, parc: d.parc * fr,
            parceiros: d.parceiros.map(p => ({ ...p, valor: p.valor * fr })), casa: d.casa.map(c => ({ ...c, vgc: Number(c.vgc || 0) * fr })) };
    }
    function efetivo(lista, modoData) {
        const out = [];
        (lista || []).forEach(d => {
            const r = d.receb || {}, tot = Math.max(r.total || 0, r.recebido || 0);
            if (!(tot > 0)) return;
            if (modoData === "contrato") { const fr = Math.min((r.recebido || 0) / tot, 1); if (fr > 0) out.push(escalar(d, fr, d.dia)); return; }
            (r.recebidos || []).forEach(x => { const fr = x.valor / tot; if (fr > 0 && x.dia) out.push(escalar(d, fr, x.dia, x.id)); });
        });
        return out;
    }
    // fração já recebida de um negócio (0 a 1)
    const fracRecebida = d => { const r = d.receb || {}, tot = Math.max(r.total || 0, r.recebido || 0); return tot > 0 ? Math.min((r.recebido || 0) / tot, 1) : 0; };
    const CHAVE_BASE = "sklu_alug_vgc_base";
    function baseVgc() { try { return localStorage.getItem(CHAVE_BASE) === "efetivo" ? "efetivo" : "gerado"; } catch (e) { return "gerado"; } }
    function ligarSeletorBase(sel, aoMudar) {
        if (!sel) return;
        sel.innerHTML = `<option value="gerado">VGC gerado (no fechamento)</option><option value="efetivo">💵 VGC efetivo (recebido)</option>`;
        sel.value = baseVgc();
        sel.onchange = () => { try { localStorage.setItem(CHAVE_BASE, sel.value); } catch (e) { /* sem armazenamento */ } if (aoMudar) aoMudar(); };
    }

    // ------------------------------------------------------------------ Indicadores → 🏆 Ranking da equipe
    let aba = "total", parteRank = "ambos", ultimo = null;
    const abaAtual = () => aba;
    function montarRanking() {
        const art = $("painelRankingBloco");
        if (!art || art.dataset.montado) return;
        art.dataset.montado = "1";
        art.querySelectorAll("[data-rk-aba]").forEach(b => b.addEventListener("click", () => {
            aba = b.dataset.rkAba;
            art.querySelectorAll("[data-rk-aba]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
            desenharRanking();
        }));
        const sel = $("painelRankParte");
        sel.innerHTML = PARTES.map(([ v, t ]) => `<option value="${v}">${t}</option>`).join("");
        sel.addEventListener("change", () => { parteRank = sel.value; desenharRanking(); });
        ligarSeletorVgv($("painelRankVgv"), desenharRanking);
        ligarSeletorBase($("painelRankBase"), desenharRanking);
    }
    // chamado pelo crm-painel.js a cada redesenho dos Indicadores
    async function renderRanking(op) {
        const art = $("painelRankingBloco");
        if (!art) return;
        art.hidden = !op.central;
        if (!op.central) return;
        montarRanking();
        ultimo = op;
        $("painelRanking").innerHTML = `<p class="muted-text">Carregando…</p>`;
        try { [ op.lista, op.cfg ] = await Promise.all([ negocios(op.ctx), config(op.ctx) ]); }
        catch (e) { $("painelRanking").innerHTML = `<p class="muted-text">${h(op.ctx.traduzErro ? op.ctx.traduzErro(e.message) : e.message)}</p>`; return; }
        if (ultimo !== op) return;
        desenharRanking();
    }
    function desenharRanking() {
        const op = ultimo;
        if (!op) return;
        const captacao = aba === "captacao";
        $("painelRanking").hidden = captacao;
        $("painelRankParte").hidden = captacao;
        if ($("painelRankVgv")) $("painelRankVgv").hidden = captacao;
        if ($("painelRankBase")) $("painelRankBase").hidden = captacao;
        const ef = baseVgc() === "efetivo", dataEf = (op.cfg && op.cfg.data) || "recebimento";
        const cap = $("painelCaptacaoBloco");
        if (cap) cap.hidden = !captacao;
        $("painelRankNota").textContent = captacao
            ? "Imóveis aprovados no período, por quem captou."
            : (ef ? `💵 VGC efetivo: só a comissão já marcada como recebida, contada no mês ${dataEf === "contrato" ? "do contrato" : "em que o dinheiro entrou"}. Negócio sem parcela de comissão lançada conta zero. ` : "")
            + `Negócios ${ef ? "com comissão recebida" : "fechados"} no período (${op.rotulo}), ${ROT_PARTE[parteRank]}. VGC = a parte da comissão de cada um. ${notaVgv()} Negócio com parceiro: a parte do parceiro sai da comissão antes de dividir entre os corretores da casa.`;
        if (captacao || !op.lista) return;
        const desde = op.desde.getTime(), ate = op.ate.getTime();
        const fin = aba === "venda" ? "venda" : aba === "aluguel" ? "locacao" : null;
        const lista = (ef ? efetivo(op.lista, dataEf) : op.lista).filter(d => {
            const t = new Date(d.dia + "T12:00:00").getTime();
            return t >= desde && t <= ate && (!fin || d.finalidade === fin);
        });
        let ps = pessoas(lista, parteRank);
        if (op.corretor) ps = ps.filter(p => p.chave === op.corretor);
        const totVgc = ps.reduce((s, p) => s + p.vgc, 0), totVgv = totalVgv(ps, parteRank);
        const med = n => n === 1 ? "🥇" : n === 2 ? "🥈" : n === 3 ? "🥉" : n + "º";
        $("painelRanking").innerHTML = ps.length ? `<div class="painel-tabela"><table class="rk-tabela"><thead><tr><th>Posição</th><th>Pessoa</th><th>Negócios</th><th>VGV</th><th>${ef ? "VGC efetivo" : "VGC"}</th><th>% do VGC</th></tr></thead><tbody>
            ${ps.map((p, i) => `<tr><td><span class="painel-captacao-pos">${med(i + 1)}</span></td><td>${p.tipo === "parceiro" ? "🤝 " : ""}<b>${h(p.nome)}</b>${p.tipo === "parceiro" ? ` <small class="muted-text">parceiro</small>` : ""}</td>
              <td>${p.negocios.size}</td><td>${h(dinheiro(p.vgv))}</td><td><b>${h(dinheiro(p.vgc))}</b></td><td>${totVgc ? Math.round(p.vgc * 1000 / totVgc) / 10 : 0}%</td></tr>`).join("")}
            </tbody><tfoot><tr><td></td><td><b>Total</b></td><td>${new Set(ps.flatMap(p => [ ...p.negocios ])).size}</td><td>${h(dinheiro(totVgv))}</td><td><b>${h(dinheiro(totVgc))}</b></td><td></td></tr></tfoot></table></div>`
            : `<p class="muted-text">${ef ? "Nenhuma comissão recebida" : "Nenhum negócio fechado"} ${fin ? (fin === "venda" ? "de venda " : "de aluguel ") : ""}no período.</p>`;
        if (op.csv) op.csv([ [ `Ranking (${aba}, ${ROT_PARTE[parteRank]}${ef ? ", VGC efetivo" : ""})`, "Pessoa", "Tipo", "Negócios", "VGV", ef ? "VGC efetivo" : "VGC" ],
            ...ps.map((p, i) => [ `${i + 1}º`, p.nome, p.tipo === "parceiro" ? "Parceiro" : "Corretor da casa", String(p.negocios.size), p.vgv.toFixed(2).replace(".", ","), p.vgc.toFixed(2).replace(".", ",") ]), [] ]);
    }

    window.SKLBi = { negocios, config, efetivo, fracRecebida, baseVgc, ligarSeletorBase, fator, pessoas, chaveDe, modoVgv, ligarSeletorVgv, notaVgv, totalVgv, PARTES, ROT_PARTE, renderRanking, abaRanking: abaAtual, limpar: () => { cache = null; cfg = null; } };
})();
