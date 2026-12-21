// 20/12/2026 (Cerrado: "aba de VGCE — o VGC efetivo, recebido. Caiu a venda, o corretor continuava no ranking"):
// tela "💵 VGC efetivo" do Painel. Conta só a comissão que entrou no caixa (parcela de comissão marcada "Recebido" no
// Financeiro), no mês em que entrou (ou no mês do contrato, se a imobiliária escolher em Metas → Editar metas).
// Mostra: números do período (efetivo × gerado), os dois no tempo, o ranking por corretor e o que falta efetivar
// (negócio sem a comissão lançada, parcela vencida há +30 dias — "a venda caiu?" — e parcelas a receber), com
// "✓ Recebido" e "Abrir" ali mesmo. Os dados vêm de bi_negocios (cada negócio traz as parcelas: receb).
(function () {
    "use strict";
    const $ = id => document.getElementById(id);
    let aba = "sem", corrSel = "";

    function desenhar(a) {
        const { grade, ctx, h, dinheiro, curto, COR } = a;
        grade.innerHTML = `<p class="pg-carregando">Carregando…</p>`;
        const Bi = window.SKLBi;
        if (!Bi || !Bi.efetivo) { grade.innerHTML = `<p class="pg-vazio">VGC efetivo indisponível nesta versão.</p>`; return; }
        Promise.all([ Bi.negocios(ctx), Bi.config(ctx) ]).then(([ todos, cfg ]) => montar(a, todos, cfg))
            .catch(e => { grade.innerHTML = `<p class="pg-vazio">${h(ctx.traduzErro ? ctx.traduzErro(e.message) : e.message)}</p>`; });
    }

    function montar(a, todos, cfg) {
        const { grade, ctx, h, dinheiro, curto, COR, parte, filtro } = a;
        const Bi = window.SKLBi, [ ini, fim ] = a.intervalo, dataEf = cfg.data || "recebimento";
        const naFin = d => filtro === "todos" || !filtro || d.finalidade === filtro;
        const f = d => Bi.fator(d, parte);
        const deals = todos.filter(naFin);
        const pedacos = Bi.efetivo(deals, dataEf);
        const noPer = x => x.dia >= ini && x.dia <= fim;
        const efPer = pedacos.filter(noPer), gerPer = deals.filter(noPer);
        const totEf = efPer.reduce((s, x) => s + x.com * f(x), 0);
        const totGer = gerPer.reduce((s, d) => s + d.com * f(d), 0);
        const jaRec = gerPer.reduce((s, d) => s + d.com * f(d) * Bi.fracRecebida(d), 0);
        const pctEf = totGer > 0 ? jaRec / totGer * 100 : 0;
        const semParc = gerPer.filter(d => !d.receb.qtd && d.com > 0);
        const pct = v => Number(v || 0).toLocaleString("pt-BR", { maximumFractionDigits: 0 }) + "%";
        const qualData = dataEf === "contrato" ? "no mês do contrato (depois de recebido)" : "no mês em que o dinheiro entrou";
        const gere = ctx.podeGerir && ctx.podeGerir();

        grade.innerHTML = `
          <section class="pg-cartao pg-c-largo pg-vgce-topo" id="pgEfTopo"><header><h2>💵 VGC efetivo: a comissão que já entrou no caixa</h2>
              <small class="pg-sub">${h(a.rotulo)}${parte !== "ambos" ? " · " + h(Bi.ROT_PARTE[parte]) : ""}</small></header>
            <div class="pg-vgce-kpis">
              <div><span>VGC efetivo</span><strong>${h(curto(totEf))}</strong><small>${h(dinheiro(totEf))} recebido no período</small></div>
              <div><span>VGC gerado</span><strong>${h(curto(totGer))}</strong><small>negócios fechados no período</small></div>
              <div><span>Já efetivado</span><strong>${h(pct(pctEf))}</strong><small>do VGC gerado no período</small></div>
              <div><span>Falta efetivar</span><strong>${h(curto(Math.max(totGer - jaRec, 0)))}</strong><small>${semParc.length ? `${semParc.length} negócio(s) sem a comissão lançada` : "do VGC gerado no período"}</small></div>
            </div>
            <p class="pg-nota pg-vgce-regra">Conta só a comissão marcada como <b>Recebido</b> no Financeiro, ${h(qualData)}. Parcelada conta aos poucos. Negócio sem parcela de comissão lançada conta zero até lançar e marcar.
              <b>Venda que caiu:</b> cancele o contrato ou marque o negócio como perdido, senão ela continua no VGC gerado.
              ${ctx.veTudo && ctx.veTudo() ? `<button type="button" class="pg-tab" data-pg-ir="comissoes" title="Comissões → Metas → Editar metas">⚙ mudar a regra</button>` : ""}</p>
          </section>
          <section class="pg-cartao pg-c-largo" id="pgEfTempo"><header><h2>VGC gerado × efetivo no tempo</h2></header><div class="pg-corpo"></div></section>
          <section class="pg-cartao pg-c-largo" id="pgEfCorr"><header><h2>Ranking pelo VGC efetivo</h2><small class="pg-sub">toque no nome para ver o que entrou</small></header>
            <div class="pg-corpo"></div><div id="pgEfCorrLista" class="pg-corr-lista"></div></section>
          <section class="pg-cartao pg-c-largo" id="pgEfPend"><header><h2>O que falta efetivar</h2>
              <div class="pg-abas" role="tablist">
                <button type="button" data-ef-aba="sem" aria-pressed="${aba === "sem"}">Sem comissão lançada</button>
                <button type="button" data-ef-aba="venc" aria-pressed="${aba === "venc"}">Vencidas há +30 dias</button>
                <button type="button" data-ef-aba="rec" aria-pressed="${aba === "rec"}">A receber</button></div></header>
            <div class="pg-corpo"></div></section>`;

        grade.querySelectorAll("[data-pg-ir]").forEach(b => b.addEventListener("click", () => { a.fechar(); if (ctx.showPage) ctx.showPage(b.dataset.pgIr); }));

        // gerado × efetivo no tempo
        const ex = a.eixo(ini, fim, deals);
        const serie = (arr, v) => ex.chaves.map(k => arr.filter(x => ex.de(x.dia) === k).reduce((s, x) => s + v(x), 0));
        const sGer = serie(gerPer, d => d.com * f(d)), sEf = serie(efPer, x => x.com * f(x));
        a.linhas($("pgEfTempo").querySelector(".pg-corpo"), ex.chaves.map(ex.rotulo),
            [ { nome: "VGC gerado", cor: COR.s3, valores: sGer }, { nome: "VGC efetivo", cor: COR.s2, valores: sEf } ], curto);

        // ranking
        desenharRanking(a, efPer, gerPer);

        // o que falta efetivar
        desenharPendencias(a, deals, gere);
        grade.querySelectorAll("[data-ef-aba]").forEach(b => b.addEventListener("click", () => {
            aba = b.dataset.efAba;
            grade.querySelectorAll("[data-ef-aba]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
            desenharPendencias(a, deals, gere);
        }));
    }

    function desenharRanking(a, efPer, gerPer) {
        const { h, dinheiro, curto, COR, parte } = a, Bi = window.SKLBi;
        const box = $("pgEfCorr").querySelector(".pg-corpo"), lista = $("pgEfCorrLista");
        const ef = Bi.pessoas(efPer, parte), ger = new Map(Bi.pessoas(gerPer, parte).map(p => [ p.chave, p ]));
        const todos = ef.slice();
        ger.forEach((p, k) => { if (!todos.some(x => x.chave === k)) todos.push({ chave: k, nome: p.nome, tipo: p.tipo, vgc: 0, vgv: 0, negocios: new Set(), itens: [] }); });
        const pct = v => Number(v || 0).toLocaleString("pt-BR", { maximumFractionDigits: 0 }) + "%";
        const top = ef.filter(p => p.vgc > 0).slice(0, 10);
        a.barras(box, top.map(p => (p.tipo === "parceiro" ? "🤝 " : "") + p.nome.split(" ").slice(0, 2).join(" ")), top.map(p => p.vgc), COR.s2, null, curto, top.map(p => p.nome), {
            vazio: "Nenhuma comissão recebida neste período.",
            cores: top.map(p => corrSel && p.chave === corrSel ? COR.s1 : COR.s2),
            aoClicar: i => { corrSel = corrSel === top[i].chave ? "" : top[i].chave; desenharRanking(a, efPer, gerPer); },
            dica: i => `<b>${h(top[i].nome)}</b><br>VGC efetivo: <b>${h(dinheiro(top[i].vgc))}</b><br>toque para ver o que entrou`
        });
        if (!todos.length) { lista.innerHTML = ""; return; }
        const esc = corrSel && todos.find(p => p.chave === corrSel);
        if (!esc) {
            const tEf = todos.reduce((s, p) => s + p.vgc, 0), tGer = [ ...ger.values() ].reduce((s, p) => s + p.vgc, 0);
            lista.innerHTML = `<div class="pg-tabela pg-corr-tab"><table><thead><tr><th>#</th><th>Nome</th><th>VGC efetivo</th><th>VGC gerado no período</th><th>Efetivado</th></tr></thead><tbody>
                ${todos.sort((x, y) => y.vgc - x.vgc || x.nome.localeCompare(y.nome, "pt-BR")).map((p, i) => { const g = ger.get(p.chave), gv = g ? g.vgc : 0;
                  return `<tr class="pg-corr-linha" data-ef-corr="${h(p.chave)}" tabindex="0"><td>${i + 1}º</td><td>${p.tipo === "parceiro" ? "🤝 " : ""}<b>${h(p.nome)}</b></td>
                    <td><b>${h(dinheiro(p.vgc))}</b></td><td>${h(dinheiro(gv))}</td><td>${gv > 0 ? h(pct(Math.min(p.vgc / gv * 100, 999))) : "—"}</td></tr>`; }).join("")}
              </tbody><tfoot><tr><td></td><td><b>Total</b></td><td><b>${h(dinheiro(tEf))}</b></td><td>${h(dinheiro(tGer))}</td><td>${tGer > 0 ? h(pct(tEf / tGer * 100)) : "—"}</td></tr></tfoot></table></div>
              <p class="pg-nota">"Efetivado" compara o que entrou no período com o que foi fechado no mesmo período (pode passar de 100% quando entra comissão de negócio fechado antes).</p>`;
            lista.querySelectorAll("[data-ef-corr]").forEach(tr => {
                const ir = () => { corrSel = tr.dataset.efCorr; desenharRanking(a, efPer, gerPer); };
                tr.addEventListener("click", ir);
                tr.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ir(); } });
            });
            return;
        }
        const itens = esc.itens.slice().sort((x, y) => String(y.d.dia).localeCompare(String(x.d.dia)));
        lista.innerHTML = `<div class="pg-corr-topo"><button type="button" class="pg-tab" data-ef-voltar>← Todos</button>
              <div class="pg-corr-resumo"><span><b>${h(esc.nome)}</b></span><span>VGC efetivo <b>${h(dinheiro(esc.vgc))}</b></span></div></div>
            ${itens.length ? `<div class="pg-tabela pg-corr-tab"><table><thead><tr><th>Entrou em</th><th>Código</th><th>Imóvel</th><th>Tipo</th><th>Parte recebida</th><th>VGC efetivo</th></tr></thead><tbody>
              ${itens.map(it => { const x = it.d; return `<tr><td>${h(a.dataBr(x.dia))}</td><td>${h(x.codigo || "—")}</td><td>${h(x.imovel || "—")}${x.contrato_numero ? `<br><small>Contrato nº ${h(x.contrato_numero)}</small>` : ""}</td>
                <td>${x.finalidade === "venda" ? "Venda" : "Locação"}</td><td>${h(pct((x.fr || 0) * 100))}</td><td><b>${h(dinheiro(it.vgc))}</b></td></tr>`; }).join("")}
            </tbody></table></div>` : `<p class="pg-vazio">Nada recebido no período.</p>`}`;
        lista.querySelector("[data-ef-voltar]").addEventListener("click", () => { corrSel = ""; desenharRanking(a, efPer, gerPer); });
    }

    function nomeDeal(d) {
        return [ d.codigo, d.imovel, d.contrato_numero ? "Contrato nº " + d.contrato_numero : "" ].filter(Boolean).join(" · ") || (d.finalidade === "venda" ? "Venda" : "Locação");
    }
    const quem = d => d.casa.map(c => c.nome).filter(Boolean).join(", ") || "—";

    function desenharPendencias(a, deals, gere) {
        const { h, dinheiro, ctx } = a, box = $("pgEfPend").querySelector(".pg-corpo");
        const hoje = a.hojeIso(), lim30 = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
        const ano = new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10), tres = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
        let linhas = [];
        if (aba === "sem") {
            linhas = deals.filter(d => !d.receb.qtd && !d.receb.importado && d.com > 0 && d.dia >= ano && d.dia <= tres)
                .sort((x, y) => String(y.dia).localeCompare(String(x.dia)))
                .map(d => ({ d, data: d.dia, valor: d.com, txt: `fechado em ${a.dataBr(d.dia)} · ${quem(d)}`, acao: "abrir" }));
        } else {
            deals.forEach(d => (d.receb.abertas || []).forEach(p => {
                const q = p.programado_para || p.vencimento;
                if (aba === "venc" ? p.vencimento < lim30 : true) linhas.push({ d, p, data: q, valor: p.valor, txt: `${quem(d)}${p.programado_para ? ` · programado (vence ${a.dataBr(p.vencimento)})` : ""}`, acao: "baixa" });
            }));
            linhas.sort((x, y) => String(x.data).localeCompare(String(y.data)));
        }
        const total = linhas.reduce((s, l) => s + Number(l.valor || 0), 0);
        const dicas = {
            sem: "Negócios fechados nos últimos 12 meses sem nenhuma parcela de comissão lançada: contam zero no VGC efetivo. Abra e lance a comissão a receber (Comissão no contrato ou Financeiro → Comissões a receber).",
            venc: "Parcelas vencidas há mais de 30 dias sem baixa. Recebeu? Marque como recebido. A venda caiu? Abra e cancele o contrato ou marque o negócio como perdido.",
            rec: "Todas as parcelas de comissão ainda não recebidas. Ao receber, marque aqui: entra no VGC efetivo na data informada."
        };
        box.innerHTML = `<p class="pg-nota">${h(dicas[aba])}</p>` + (linhas.length
            ? `<p class="pg-alerta">${linhas.length} ${aba === "sem" ? "negócio(s)" : "parcela(s)"} · ${h(dinheiro(total))}</p>
               <ul class="pg-pend">${linhas.slice(0, 40).map((l, i) => `<li class="${l.p && l.p.vencimento < hoje ? "vencida" : ""}">
                <span class="pg-lt-data">${h(a.dataBr(l.data))}</span>
                <span class="pg-lt-txt"><b>${h(dinheiro(l.valor))}</b><small>${h(nomeDeal(l.d))} · ${h(l.txt)}</small></span>
                <span class="pg-pend-acoes">${gere && l.acao === "baixa" ? `<button type="button" class="pg-mini ok" data-ef-baixa="${i}" title="Marcar como recebido">✓ Recebido</button>` : ""}
                  <button type="button" class="pg-mini" data-ef-abrir="${i}" title="Abrir o negócio ou o contrato">Abrir</button></span></li>`).join("")}</ul>
               ${linhas.length > 40 ? `<p class="pg-nota">+ ${linhas.length - 40} no Financeiro.</p>` : ""}`
            : `<p class="pg-vazio">${aba === "sem" ? "Todos os negócios recentes têm a comissão lançada. 👍" : aba === "venc" ? "Nenhuma parcela vencida há mais de 30 dias. 👍" : "Nenhuma parcela de comissão a receber."}</p>`);
        box.querySelectorAll("[data-ef-abrir]").forEach(b => b.addEventListener("click", () => abrirDeal(a, linhas[Number(b.dataset.efAbrir)].d)));
        box.querySelectorAll("[data-ef-baixa]").forEach(b => b.addEventListener("click", () => {
            const l = linhas[Number(b.dataset.efBaixa)], FG = window.SKLFinGestao;
            const achar = () => FG && FG.dados ? (FG.dados().recebiveis || []).find(r => r.id === l.p.id) : null;
            const ir = item => FG.abrirBaixa("recebivel", item, async () => { if (window.SKLBi) window.SKLBi.limpar(); if (FG.carregar) await FG.carregar(); a.redesenhar(); });
            const item = achar();
            if (item) return ir(item);
            if (FG && FG.carregar) FG.carregar().then(() => { const x = achar(); if (x) ir(x); else ctx.toast("Abra a parcela em Financeiro → Comissões a receber."); });
        }));
    }

    function abrirDeal(a, d) {
        const ctx = a.ctx, F = window.SKLFinanceiro;
        a.fechar();
        if (d.origem === "negocio") { if (window.SKLCRM) window.SKLCRM.abrirNegociacao(d.ref_id); return; }
        if (ctx.showPage) ctx.showPage("financeiro");
        if (!F) return;
        if (d.origem === "contrato_venda") F.abrirVendaId(d.ref_id); else F.abrirContratoId(d.ref_id);
    }

    window.SKLVgce = { desenhar };
})();
