// 10/12/2026 (Cerrado: "buscar pelo código do contrato e ver todo o histórico: valores, datas, quem ganhou o quê, quando
// foi pago e quando pagar"). Campo "Nº do contrato" no Painel e nos Indicadores. Junta, só para leitura:
// dados do contrato (Financeiro), divisão casa × parceiros (bi_negocios), forma de pagamento, recebimentos da comissão
// (crm_comissao_recebiveis), repasses a corretores e parceiros (comissoes_aluguel), parte do gestor (gestor_painel, se houver),
// cobranças e histórico (locação). Os números de locação e de compra e venda são separados: se os dois existirem, mostra os dois.
(function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const h = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const dinheiro = v => v == null || v === "" || !isFinite(Number(v)) ? "—" : "R$ " + Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const dataBr = d => d ? new Date(String(d).slice(0, 10) + "T12:00:00").toLocaleDateString("pt-BR") : "—";
    const pctTxt = v => v == null || v === "" ? "—" : Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "%";
    const hoje = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
    const SIT_VENDA = { em_andamento: "Em andamento", concluido: "Concluído", cancelado: "Cancelado" };
    const SIT_LOC = { ativo: "Ativo", encerrado: "Encerrado", cancelado: "Cancelado" };
    const SIT_REP = { pendente: "A pagar", aprovada: "Aprovada (a pagar)", paga: "Paga", cancelada: "Cancelada" };
    let ctx = null, html = "";

    function iniciar(contexto) { ctx = contexto; }
    const pode = () => !!ctx && (ctx.pode ? ctx.pode("ver_financeiro") : ctx.veTudo());
    function dialogo() {
        let d = $("ctHistDialog");
        if (d) return d;
        d = document.createElement("dialog");
        d.id = "ctHistDialog"; d.className = "ct-hist-dialog";
        d.innerHTML = `<div class="dialog-card ct-hist-card">
            <button class="dialog-close" type="button" data-ct-fechar aria-label="Fechar">×</button>
            <span class="eyebrow">HISTÓRICO DO CONTRATO</span>
            <div class="ct-hist-busca"><input id="ctHistNumero" type="search" inputmode="numeric" placeholder="Nº do contrato" autocomplete="off" aria-label="Número do contrato" />
              <button id="ctHistBuscar" type="button" class="secondary-button">🔎 Buscar</button></div>
            <div id="ctHistCorpo"></div>
          </div>`;
        document.body.appendChild(d);
        d.querySelector("[data-ct-fechar]").addEventListener("click", () => d.close());
        const ir = () => abrir($("ctHistNumero").value);
        $("ctHistBuscar").addEventListener("click", ir);
        $("ctHistNumero").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); ir(); } });
        return d;
    }

    async function abrir(numero) {
        if (!ctx) return;
        if (!pode()) { ctx.toast("Só quem vê o Financeiro consulta os contratos."); return; }
        const n = parseInt(String(numero || "").replace(/\D/g, ""), 10);
        const d = dialogo();
        $("ctHistNumero").value = n || "";
        if (!d.open) d.showModal();
        if (!n) { $("ctHistCorpo").innerHTML = `<p class="muted-text">Digite o número do contrato (o mesmo que aparece em Financeiro → Contratos).</p>`; return; }
        $("ctHistCorpo").innerHTML = `<p class="muted-text">Procurando o contrato nº ${n}…</p>`;
        const F = window.SKLFinanceiro;
        try { if (F && F.carregar && !(F.contratos() || []).length && !(F.vendas() || []).length) await F.carregar(true); } catch (e) { /* segue com o que tiver */ }
        const achados = [
            ...((F && F.vendas ? F.vendas() : []) || []).filter(c => Number(c.numero) === n).map(c => ({ c, tipo: "venda" })),
            ...((F && F.contratos ? F.contratos() : []) || []).filter(c => Number(c.numero) === n).map(c => ({ c, tipo: "locacao" }))
        ];
        if (!achados.length) { $("ctHistCorpo").innerHTML = `<p class="muted-text">Nenhum contrato nº ${n} nesta imobiliária.</p>`; return; }
        const partes = [];
        for (const a of achados) partes.push(await montar(a.c, a.tipo));
        html = partes.join("");
        $("ctHistCorpo").innerHTML = (achados.length > 1 ? `<p class="ct-hist-aviso">Há ${achados.length} contratos com o nº ${n} (a numeração de locação e a de compra e venda são separadas). Os dois aparecem abaixo.</p>` : "") + html;
        $("ctHistCorpo").querySelectorAll("[data-abrir-ct]").forEach(b => b.addEventListener("click", () => {
            d.close();
            if (window.SKLPainel) window.SKLPainel.fechar();
            const [ tipo, id ] = b.dataset.abrirCt.split(":");
            if (ctx.showPage) ctx.showPage("financeiro");
            if (tipo === "venda") F.abrirVendaId(id); else F.abrirContratoId(id);
        }));
        $("ctHistCorpo").querySelectorAll("[data-imprimir-ct]").forEach(b => b.addEventListener("click", () => {
            if (window.SKLPainel) window.SKLPainel.fechar();
            F.imprimir(`<div class="fin-doc ct-hist-doc"><header><div><strong>${h(ctx.carteiraNome ? ctx.carteiraNome() : "")}</strong><span>Histórico do contrato nº ${n}</span></div><small>Emitido em ${h(new Date().toLocaleDateString("pt-BR"))}</small></header>${html}</div>`, { nome: `Historico contrato ${n}` });
        }));
    }

    const nomeEquipe = id => { const u = (ctx.equipe() || []).find(x => x.id === id); return u ? u.display_name : "—"; };
    const cliente = (c, papel) => { const F = window.SKLFinanceiro, x = c[papel + "_id"] && F && F.cliente ? F.cliente(c[papel + "_id"]) : null; return x ? x.nome : (c[papel + "_nome"] || "—"); };
    function imovel(c) {
        if (c.imovel_avulso && !c.construcao_id) return [ c.imovel_avulso.descricao, c.imovel_avulso.bairro ].filter(Boolean).join(" · ") || "Imóvel não cadastrado";
        const i = (ctx.imoveis() || []).find(x => x.id === c.construcao_id);
        return i ? `${i.codigo ? i.codigo + " · " : ""}${i.nome || ""}${i.bairro ? " · " + i.bairro : ""}` : "—";
    }
    const linhas = pares => `<table class="ct-hist-dados">${pares.filter(p => p).map(([ a, b ]) => `<tr><th>${h(a)}</th><td>${b}</td></tr>`).join("")}</table>`;
    const tabela = (cab, ls, vazio) => ls.length ? `<div class="pg-tabela ct-hist-tab"><table><thead><tr>${cab.map(c => `<th>${h(c)}</th>`).join("")}</tr></thead><tbody>${ls.map(l => `<tr>${l.map(v => `<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : `<p class="muted-text">${h(vazio)}</p>`;

    async function montar(c, tipo) {
        const venda = tipo === "venda", sb = ctx.sb;
        const filtroRec = [ venda ? `contrato_venda_id.eq.${c.id}` : `contrato_aluguel_id.eq.${c.id}`, c.negociacao_id ? `negociacao_id.eq.${c.negociacao_id}` : "" ].filter(Boolean).join(",");
        let qRep = sb.from("comissoes_aluguel").select("id, corretor_id, corretor_nome, beneficiario_nome, valor_comissao, competencia, status, parcela, parcelas, pago_em, base_tipo");
        qRep = venda ? qRep.or([ `contrato_venda_id.eq.${c.id}`, c.negociacao_id ? `negociacao_id.eq.${c.negociacao_id}` : "" ].filter(Boolean).join(","))
                     : qRep.or([ `contrato_id.eq.${c.id}`, c.negociacao_id ? `negociacao_id.eq.${c.negociacao_id}` : "" ].filter(Boolean).join(","));
        const [ rRec, rRep, rEv, bi, ges ] = await Promise.all([
            sb.from("crm_comissao_recebiveis").select("id, parcela, vencimento, valor, recebido_em, recebido_sem_data, programado_para, observacao").or(filtroRec).order("vencimento"),
            qRep.order("competencia"),
            venda ? Promise.resolve({ data: [] }) : sb.from("aluguel_contrato_eventos").select("descricao, created_at").eq("contrato_id", c.id).order("created_at", { ascending: false }).limit(40),
            window.SKLBi ? window.SKLBi.negocios(ctx).catch(() => []) : Promise.resolve([]),
            sb.rpc("gestor_painel", { p_carteira: ctx.carteiraId() }).then(r => r.data || null, () => null)
        ]);
        const rec = rRec.data || [], rep = rRep.data || [], ev = rEv.data || [];
        const deal = (bi || []).find(x => c.negociacao_id && !(window.SKLFechamentos && window.SKLFechamentos.contratoConta(c)) ? (x.origem === "negocio" && x.ref_id === c.negociacao_id) : (x.ref_id === c.id && x.origem === (venda ? "contrato_venda" : "contrato_locacao")));
        const ges1 = ges && ges.linhas ? ges.linhas.filter(l => (c.negociacao_id ? l.origem === "negocio" && l.ref_id === c.negociacao_id : l.ref_id === c.id)) : [];
        const nomesGestor = new Map(((ges && ges.regras) || []).map(r => [ r.usuario_id, r.nome ]));
        const valor = venda ? c.valor_venda : c.valor_aluguel;
        const comissao = venda ? (c.comissao_valor != null ? Number(c.comissao_valor) : (c.valor_venda && c.comissao_pct ? c.valor_venda * c.comissao_pct / 100 : null))
                               : (c.valor_aluguel ? c.valor_aluguel * (c.taxa_intermediacao_pct != null ? c.taxa_intermediacao_pct : 100) / 100 : null);
        const sit = venda ? (SIT_VENDA[c.status] || c.status) : (SIT_LOC[c.status] || c.status);
        const equipe = [ c.corretor_id ? `${h(nomeEquipe(c.corretor_id))} <small>(fechou)</small>` : "" ]
            .concat((c.participantes || []).map(p => p.tipo === "corretor" ? h(nomeEquipe(p.usuario_id)) : `🤝 ${h(p.nome || "Parceiro")}`)).filter(Boolean).join(", ") || "—";
        const dados = linhas([
            [ "Tipo", venda ? "Compra e venda" : "Locação" ],
            [ "Situação", h(sit) + (c.cancelamento_motivo ? ` — ${h(c.cancelamento_motivo)}` : "") + (c.encerramento_motivo ? ` — ${h(c.encerramento_motivo)}` : "") ],
            [ "Imóvel", h(imovel(c)) ],
            [ venda ? "Vendedor" : "Proprietário", h(cliente(c, venda ? "vendedor" : "proprietario")) ],
            [ venda ? "Comprador" : "Inquilino", h(cliente(c, venda ? "comprador" : "inquilino")) ],
            [ "Quem trabalhou", equipe ],
            [ venda ? "Valor da venda" : "Aluguel", h(dinheiro(valor)) ],
            venda ? [ "Sinal / entrada", h(dinheiro(c.sinal_valor)) ] : [ "Prazo", `${h(c.prazo_meses || "—")} meses · ${h(dataBr(c.inicio))} a ${h(dataBr(c.fim))}` ],
            [ "Comissão da imobiliária", `${h(dinheiro(comissao))}${venda && c.comissao_pct != null ? ` (${h(pctTxt(c.comissao_pct))})` : !venda ? ` (${h(pctTxt(c.taxa_intermediacao_pct ?? 100))} do 1º aluguel)` : ""}` ],
            [ venda ? "Data do contrato" : "Início", h(dataBr(venda ? c.data_contrato : c.inicio)) ],
            venda ? [ "Prazo da escritura", h(dataBr(c.prazo_escritura)) ] : [ "Administração", c.administrado === false ? "Só intermediação (sem cobranças mensais)" : "Administrado (cobranças mensais)" ],
            venda && c.concluido_em ? [ "Concluído em", h(dataBr(c.concluido_em)) ] : null,
            !venda && c.encerrado_em ? [ "Encerrado em", h(dataBr(c.encerrado_em)) ] : null,
            [ "Lançado em", h(dataBr(c.created_at)) ],
            c.observacoes ? [ "Observações", h(c.observacoes) ] : null
        ]);
        // divisão casa × parceiros
        const div = deal ? `<h4>Quem ganhou o quê (divisão da comissão)</h4>${tabela([ "Pessoa", "Parte da comissão (VGC)", "Parte do VGV" ],
            [ ...deal.casa.map(x => [ `🏠 ${h(x.nome || "—")}`, h(dinheiro(x.vgc)), h(dinheiro(deal.com > 0 ? deal.valor * x.vgc / deal.com : 0)) ]),
              ...deal.parceiros.map(p => [ `🤝 ${h(p.nome)} <small>(parceiro)</small>`, h(dinheiro(p.valor)), h(dinheiro(deal.com > 0 ? deal.valor * p.valor / deal.com : 0)) ]) ],
            "Sem divisão lançada.")}` : "";
        // forma de pagamento
        const pg = c.pagamento && (c.pagamento.parcelas || []).length ? `<h4>Forma de pagamento${c.pagamento.forma ? " — " + h(c.pagamento.forma) : ""}</h4>${tabela([ "Parcela", "Vencimento", "Valor", "Situação" ],
            c.pagamento.parcelas.map((p, i) => [ `${i + 1}ª`, h(dataBr(p.vencimento)), h(dinheiro(p.valor)), h(p.status || "—") ]), "")}` : "";
        // recebimentos da comissão
        const t = hoje();
        const recHtml = `<h4>Comissão: quando a imobiliária recebe</h4>${tabela([ "Parcela", "Vencimento", "Valor", "Situação" ],
            rec.map((r, i) => [ `${r.parcela || i + 1}ª`, h(dataBr(r.vencimento)) + (r.programado_para ? `<br><small>programado ${h(dataBr(r.programado_para))}</small>` : ""), h(dinheiro(r.valor)),
                r.recebido_em || r.recebido_sem_data ? `<span class="ct-ok">✓ Recebido${r.recebido_em ? " em " + h(dataBr(r.recebido_em)) : ""}</span>` : r.vencimento < t ? `<span class="ct-atraso">Atrasado</span>` : "A receber" ]),
            "Nenhum recebimento de comissão lançado.")}
          ${rec.length ? `<p class="muted-text">Recebido: <b>${h(dinheiro(rec.filter(r => r.recebido_em || r.recebido_sem_data).reduce((s, r) => s + Number(r.valor || 0), 0)))}</b> · a receber: <b>${h(dinheiro(rec.filter(r => !(r.recebido_em || r.recebido_sem_data)).reduce((s, r) => s + Number(r.valor || 0), 0)))}</b></p>` : ""}`;
        // repasses
        const repHtml = `<h4>Repasses: quem recebe da imobiliária e quando</h4>${tabela([ "Quem", "Valor", "Pagar em", "Situação" ],
            rep.filter(r => r.base_tipo !== "taxa_administracao").map(r => [ `${r.corretor_id ? "🏠 " : "🤝 "}${h(r.corretor_nome || r.beneficiario_nome || nomeEquipe(r.corretor_id))}${r.parcelas ? ` <small>${r.parcela}/${r.parcelas}</small>` : ""}`,
                h(dinheiro(r.valor_comissao)), h(dataBr(r.competencia)), r.status === "paga" ? `<span class="ct-ok">✓ Paga${r.pago_em ? " em " + h(dataBr(String(r.pago_em).slice(0, 10))) : ""}</span>` : h(SIT_REP[r.status] || r.status) ]),
            "Nenhum repasse lançado.")}`;
        const gesHtml = ges1.length ? `<h4>Parte do gestor</h4>${tabela([ "Gestor", "Recebimento", "Base", "%", "Valor", "Situação" ],
            ges1.map(l => [ h(nomesGestor.get(l.usuario_id) || "Gestor"), h(dataBr(l.recebido_em || l.vencimento)), h(dinheiro(l.base_valor)), h(pctTxt(l.pct_aplicado)), `<b>${h(dinheiro(l.valor_gestor))}</b>`,
                l.situacao === "a_pagar" ? "A pagar (comissão já recebida)" : "Previsto" ]), "")}<p class="muted-text">O que já foi pago ao gestor fica em Financeiro Gestor (por mês).</p>` : "";
        // cobranças da locação administrada
        const F = window.SKLFinanceiro;
        const cobs = !venda && F && F.cobrancas ? F.cobrancas().filter(b => b.contrato_id === c.id) : [];
        const cobHtml = cobs.length ? `<h4>Cobranças do aluguel</h4>${tabela([ "Parcela", "Vencimento", "Valor", "Situação" ],
            cobs.sort((a, b) => String(a.vencimento).localeCompare(String(b.vencimento))).map(b => [ `${b.parcela}ª`, h(dataBr(b.vencimento)), h(dinheiro(b.valor_pago || b.valor_total)),
                b.status === "paga" ? `<span class="ct-ok">✓ Paga em ${h(dataBr(b.pago_em))}</span>` : b.status === "cancelada" ? "Cancelada" : b.vencimento < t ? `<span class="ct-atraso">Em atraso</span>` : "Em aberto" ]), "")}` : "";
        const evHtml = ev.length ? `<h4>Histórico</h4><ul class="ct-hist-ev">${ev.map(e => `<li><small>${h(new Date(e.created_at).toLocaleString("pt-BR"))}</small> ${h(e.descricao)}</li>`).join("")}</ul>` : "";
        return `<section class="ct-hist-sec">
            <div class="ct-hist-topo"><h3>${venda ? "Compra e venda" : "Locação"} nº ${h(c.numero)} <span class="ct-hist-sit">${h(sit)}</span></h3>
              <div class="ct-hist-acoes"><button type="button" class="secondary-button fin-mini" data-imprimir-ct>🖨 Imprimir / PDF</button>
                <button type="button" class="primary-button fin-mini" data-abrir-ct="${venda ? "venda" : "locacao"}:${h(c.id)}">Abrir o contrato</button></div></div>
            ${dados}${div}${pg}${recHtml}${repHtml}${gesHtml}${cobHtml}${evHtml}
          </section>`;
    }

    window.SKLContratoHist = { iniciar, abrir };
})();
