// 10/12/2026 (Cerrado): "Financeiro Gestor" — item próprio no menu, logo abaixo do Financeiro.
// Comissão do gestor por faixas do mês: a faixa é escolhida pelo total do mês do negócio (VGV ou VGC, à escolha) e o % vale
// sobre cada comissão que a imobiliária RECEBE (proporcional a cada parcela). Nas vendas/locações do próprio gestor o % cai
// N pontos (padrão 1). Negócio com parceiro de fora: "integral" (conta o negócio inteiro) ou "só a parte da casa".
// O cálculo é do banco (_gestor_linhas → gestor_painel); aqui só mostra, filtra por mês/trimestre/ano e registra o que foi pago.
// Quem vê: Central, administrador e financeiro (tudo, e editam as regras); o gestor com regra vê só o dele.
(function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const h = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const dinheiro = v => "R$ " + Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const numBr = v => Number(v || 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
    // "150.000" = cento e cinquenta mil; "2,25" = dois vírgula vinte e cinco; "3.5" = três e meio (ponto com 1 ou 2 casas = decimal)
    const brNum = v => { let t = String(v == null ? "" : v).trim().replace(/[^\d.,-]/g, ""); if (!t) return null;
        if (t.includes(",")) t = t.replace(/\./g, "").replace(",", "."); else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
        const n = Number(t); return isFinite(n) ? n : null; };
    const dataBr = d => d ? new Date(String(d).slice(0, 10) + "T12:00:00").toLocaleDateString("pt-BR") : "—";
    const MESES = [ "jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez" ];
    const MESES_LONGOS = [ "janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro" ];
    const rotMes = m => { const [ a, n ] = String(m).split("-"); return `${MESES[Number(n) - 1]}/${a}`; };
    const hojeIso = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
    // faixas pedidas pela Cerrado (10/12/2026) — sugestão ao adicionar um gestor
    const FAIXAS_PADRAO = [ { ate: 150000, pct: 2.25 }, { ate: 200000, pct: 2.5 }, { ate: 250000, pct: 2.75 }, { ate: 500000, pct: 3 }, { ate: null, pct: 3.5 } ];

    let ctx = null, dados = null, carregando = null, montado = false;
    let pessoa = "", modo = "mes", ref = hojeIso().slice(0, 7), fin = "todos";

    function iniciar(contexto) {
        ctx = contexto;
        if (!montado) { montar(); montado = true; }
        dados = null;
        return carregar().catch(() => {});
    }
    function montar() {
        const pg = $("page-gestor");
        if (!pg) return;
        pg.addEventListener("click", e => {
            const b = e.target.closest("[data-gs]");
            if (!b) return;
            const a = b.dataset.gs;
            if (a === "modo") { modo = b.dataset.v; render(); }
            else if (a === "ant" || a === "prox") { ref = mover(ref, a === "ant" ? -1 : 1); render(); }
            else if (a === "fin") { fin = b.dataset.v; render(); }
            else if (a === "nova-regra") editarRegra(null);
            else if (a === "editar-regra") editarRegra((dados.regras || []).find(r => r.id === b.dataset.id));
            else if (a === "pagar") registrarPagamento(b.dataset.usuario, b.dataset.mes, Number(b.dataset.valor || 0));
            else if (a === "excluir-pg") excluirPagamento(b.dataset.id);
            else if (a === "como") { const d = $("gestorComo"); if (d) d.open = !d.open; }
        });
        pg.addEventListener("change", e => { if (e.target.id === "gestorPessoa") { pessoa = e.target.value; render(); } });
    }
    async function carregar() {
        if (!ctx) return;
        carregando = ctx.sb.rpc("gestor_painel", { p_carteira: ctx.carteiraId() });
        const { data, error } = await carregando;
        const nav = $("navGestor");
        if (error) { dados = null; if (nav) nav.hidden = true; return; }
        dados = data || {};
        const ve = !!dados.funcao_ligada && (!!dados.pode_gerir || (dados.regras || []).length > 0);
        if (nav) nav.hidden = !ve;
        if (!dados.pode_gerir) pessoa = (dados.regras || [])[0] ? dados.regras[0].usuario_id : "";
        else if (pessoa && !(dados.regras || []).some(r => r.usuario_id === pessoa)) pessoa = "";
        if (!pessoa && (dados.regras || []).length) pessoa = dados.regras[0].usuario_id;
        const pg = $("page-gestor");
        if (pg && pg.classList.contains("active-page")) render();
    }
    function aoMostrar() { render(); carregar(); }

    // ------------------------------------------------------------------ período
    function mover(r, passo) {
        let [ a, m ] = r.split("-").map(Number);
        if (modo === "ano" || modo === "tudo") a += passo;
        else { m += modo === "trimestre" ? passo * 3 : passo; while (m > 12) { m -= 12; a++; } while (m < 1) { m += 12; a--; } }
        return `${a}-${String(m).padStart(2, "0")}`;
    }
    function intervalo() {
        const [ a, m ] = ref.split("-").map(Number);
        if (modo === "tudo") return [ "2000-01", "2100-12" ];
        if (modo === "ano") return [ `${a}-01`, `${a}-12` ];
        if (modo === "trimestre") { const t = Math.floor((m - 1) / 3); return [ `${a}-${String(t * 3 + 1).padStart(2, "0")}`, `${a}-${String(t * 3 + 3).padStart(2, "0")}` ]; }
        return [ ref, ref ];
    }
    function rotuloPeriodo() {
        const [ a, m ] = ref.split("-").map(Number);
        if (modo === "tudo") return "Todo o período";
        if (modo === "ano") return String(a);
        if (modo === "trimestre") return `${Math.floor((m - 1) / 3) + 1}º trimestre de ${a}`;
        return `${MESES_LONGOS[m - 1]} de ${a}`;
    }

    // ------------------------------------------------------------------ tela
    function render() {
        const box = $("gestorConteudo");
        if (!box || !ctx) return;
        if (!dados) { box.innerHTML = `<p class="muted-text">Carregando…</p>`; return; }
        if (!dados.funcao_ligada) { box.innerHTML = `<p class="muted-text">O Financeiro Gestor está desligado em Configurações → Funções da imobiliária.</p>`; return; }
        const regras = dados.regras || [];
        const regra = regras.find(r => r.usuario_id === pessoa) || null;
        const gerir = !!dados.pode_gerir;
        const [ ini, fim ] = intervalo();
        const doGestor = (dados.linhas || []).filter(l => l.usuario_id === pessoa);
        const linhas = doGestor.filter(l => { const c = String(l.competencia).slice(0, 7); return c >= ini && c <= fim && (fin === "todos" || l.finalidade === fin); });
        const pagos = (dados.pagamentos || []).filter(p => p.usuario_id === pessoa && String(p.competencia).slice(0, 7) >= ini && String(p.competencia).slice(0, 7) <= fim);
        const soma = (ls, f) => ls.reduce((s, l) => s + Number(f(l) || 0), 0);
        const aPagar = soma(linhas.filter(l => l.situacao === "a_pagar"), l => l.valor_gestor);
        const previsto = soma(linhas.filter(l => l.situacao === "previsto"), l => l.valor_gestor);
        const pago = fin === "todos" ? soma(pagos, p => p.valor) : null;

        // por mês (competência = mês em que a imobiliária recebeu a comissão)
        const meses = new Map();
        doGestor.filter(l => { const c = String(l.competencia).slice(0, 7); return c >= ini && c <= fim && (fin === "todos" || l.finalidade === fin); }).forEach(l => {
            const k = String(l.competencia).slice(0, 7), x = meses.get(k) || { k, aPagar: 0, previsto: 0, pago: 0, faixas: new Map() };
            if (l.situacao === "a_pagar") x.aPagar += Number(l.valor_gestor || 0); else x.previsto += Number(l.valor_gestor || 0);
            x.faixas.set(String(l.mes_negocio).slice(0, 7), { vgv: Number(l.vgv_mes || 0), pct: l.faixa_pct });
            meses.set(k, x);
        });
        if (fin === "todos") pagos.forEach(p => { const k = String(p.competencia).slice(0, 7), x = meses.get(k) || { k, aPagar: 0, previsto: 0, pago: 0, faixas: new Map() }; x.pago += Number(p.valor || 0); meses.set(k, x); });
        const listaMeses = [ ...meses.values() ].sort((a, b) => b.k.localeCompare(a.k));
        const porRot = regra && regra.faixa_por === "vgc" ? "VGC" : "VGV";

        box.innerHTML = `
          <div class="gs-topo">
            ${gerir && regras.length ? `<label class="gs-pessoa"><span>Gestor</span><select id="gestorPessoa">${regras.map(r => `<option value="${h(r.usuario_id)}"${r.usuario_id === pessoa ? " selected" : ""}>${h(r.nome)}${r.ativo ? "" : " (pausado)"}</option>`).join("")}</select></label>` : ""}
            <div class="gs-chips" role="group" aria-label="Período">${[ [ "mes", "Mês" ], [ "trimestre", "Trimestre" ], [ "ano", "Ano" ], [ "tudo", "Tudo" ] ].map(([ v, t ]) => `<button type="button" data-gs="modo" data-v="${v}" aria-pressed="${modo === v}">${t}</button>`).join("")}</div>
            ${modo !== "tudo" ? `<div class="gs-nav"><button type="button" data-gs="ant" aria-label="Anterior">‹</button><b>${h(rotuloPeriodo().replace(/^./, x => x.toUpperCase()))}</b><button type="button" data-gs="prox" aria-label="Próximo">›</button></div>` : ""}
            <div class="gs-chips" role="group" aria-label="Tipo">${[ [ "todos", "Tudo" ], [ "venda", "Venda" ], [ "locacao", "Aluguel" ] ].map(([ v, t ]) => `<button type="button" data-gs="fin" data-v="${v}" aria-pressed="${fin === v}">${t}</button>`).join("")}</div>
            ${gerir ? `<button type="button" class="secondary-button" data-gs="nova-regra">+ Adicionar gestor</button>` : ""}
          </div>
          ${!regras.length ? `<div class="panel gs-vazio"><h3>Nenhum gestor cadastrado</h3><p>Toque em <b>+ Adicionar gestor</b> para criar a regra de comissão (faixas do mês, desconto nas vendas próprias e o que fazer quando há parceiro).</p></div>` : `
          <div class="gs-cards">
            <div class="gs-card"><span>A pagar ao gestor</span><strong>${h(dinheiro(aPagar))}</strong><small>comissões que a imobiliária já recebeu</small></div>
            <div class="gs-card"><span>Previsto</span><strong>${h(dinheiro(previsto))}</strong><small>quando a imobiliária receber as parcelas</small></div>
            ${pago != null ? `<div class="gs-card"><span>Já pago</span><strong>${h(dinheiro(pago))}</strong><small>registrado nesta tela</small></div>
            <div class="gs-card gs-saldo"><span>Saldo</span><strong>${h(dinheiro(aPagar - pago))}</strong><small>a pagar − já pago</small></div>` : ""}
          </div>
          ${regra ? `<details id="gestorComo" class="panel gs-regra"><summary><b>Regra de ${h(regra.nome)}</b> — ${h(resumoRegra(regra))}${gerir ? ` <button type="button" class="secondary-button fin-mini" data-gs="editar-regra" data-id="${h(regra.id)}">Editar regra</button>` : ""}</summary>${explicacaoRegra(regra)}</details>` : ""}
          <article class="panel"><h3>Mês a mês</h3>
            ${listaMeses.length ? `<div class="pg-tabela"><table class="gs-tab"><thead><tr><th>Mês</th><th>Faixa (${porRot} do mês do negócio)</th><th>A pagar</th><th>Previsto</th>${fin === "todos" ? "<th>Pago</th><th>Saldo</th>" : ""}${gerir ? "<th></th>" : ""}</tr></thead><tbody>
              ${listaMeses.map(x => `<tr><td><b>${h(rotMes(x.k))}</b></td><td>${[ ...x.faixas.entries() ].sort().map(([ m, f ]) => `<small>${h(rotMes(m))}: ${h(dinheiro(f.vgv))} → <b>${h(numBr(f.pct))}%</b></small>`).join("<br>") || "—"}</td>
                <td>${h(dinheiro(x.aPagar))}</td><td>${h(dinheiro(x.previsto))}</td>${fin === "todos" ? `<td>${h(dinheiro(x.pago))}</td><td><b>${h(dinheiro(x.aPagar - x.pago))}</b></td>` : ""}
                ${gerir ? `<td>${fin === "todos" && x.aPagar - x.pago > 0.004 ? `<button type="button" class="primary-button fin-mini" data-gs="pagar" data-usuario="${h(pessoa)}" data-mes="${x.k}-01" data-valor="${(x.aPagar - x.pago).toFixed(2)}">Registrar pagamento</button>` : ""}</td>` : ""}</tr>`).join("")}
            </tbody></table></div>
            <p class="muted-text">O mês é o do <b>recebimento</b> da comissão pela imobiliária. A faixa é a do mês em que o negócio foi fechado (${porRot} somado de todos os negócios do mês).</p>` : `<p class="muted-text">Nada neste período.</p>`}
          </article>
          <article class="panel"><h3>Comissões que geram valor para o gestor</h3>
            ${linhas.length ? `<div class="pg-tabela"><table class="gs-tab"><thead><tr><th>Recebimento</th><th>Negócio</th><th>Tipo</th><th>Comissão recebida</th><th>Base</th><th>%</th><th>Gestor</th><th>Situação</th></tr></thead><tbody>
              ${linhas.slice().sort((a, b) => String(b.recebido_em || b.vencimento).localeCompare(String(a.recebido_em || a.vencimento))).map(l => `<tr>
                <td>${h(dataBr(l.recebido_em || l.vencimento))}${l.parcela ? `<br><small>${l.parcela}ª parcela</small>` : ""}</td>
                <td>${h(l.codigo || "—")} ${h(l.imovel || "")}${l.contrato_numero ? `<br><small>Contrato nº ${h(l.contrato_numero)}</small>` : ""}${Number(l.parceiro_valor) > 0 ? `<br><small>🤝 com parceiro</small>` : ""}</td>
                <td>${l.finalidade === "venda" ? "Venda" : "Aluguel"}</td>
                <td>${h(dinheiro(l.valor_recebido))}</td><td>${h(dinheiro(l.base_valor))}</td>
                <td>${h(numBr(l.pct_aplicado))}%${Number(l.proprio) > 0 ? `<br><small>${Number(l.proprio) >= 0.9999 ? "venda própria" : `${Math.round(l.proprio * 100)}% própria`}</small>` : ""}</td>
                <td><b>${h(dinheiro(l.valor_gestor))}</b></td>
                <td>${l.situacao === "a_pagar" ? "A pagar" : "Previsto"}</td></tr>`).join("")}
            </tbody></table></div>` : `<p class="muted-text">Nenhuma comissão neste período.</p>`}
          </article>
          ${fin === "todos" ? `<article class="panel"><h3>Pagamentos registrados</h3>
            ${pagos.length ? `<div class="pg-tabela"><table class="gs-tab"><thead><tr><th>Referente a</th><th>Pago em</th><th>Valor</th><th>Observação</th>${gerir ? "<th></th>" : ""}</tr></thead><tbody>
              ${pagos.map(p => `<tr><td>${h(rotMes(String(p.competencia).slice(0, 7)))}</td><td>${h(dataBr(p.pago_em))}</td><td><b>${h(dinheiro(p.valor))}</b></td><td>${h(p.observacao || "")}</td>${gerir ? `<td><button type="button" class="danger-button fin-mini" data-gs="excluir-pg" data-id="${h(p.id)}">Excluir</button></td>` : ""}</tr>`).join("")}
            </tbody></table></div>` : `<p class="muted-text">Nenhum pagamento registrado neste período.</p>`}
          </article>` : ""}`}`;
    }
    const faixaTxt = (f, i, fx) => f.ate == null ? `acima de ${dinheiro(i ? fx[i - 1].ate : 0)}: ${numBr(f.pct)}%` : `até ${dinheiro(f.ate)}: ${numBr(f.pct)}%`;
    function resumoRegra(r) {
        return `${(r.faixas || []).length} faixas por ${r.faixa_por === "vgc" ? "VGC" : "VGV"} do mês · ${r.base === "valor" ? "% sobre o valor do negócio" : "% sobre a comissão da imobiliária"} · vendas próprias −${numBr(r.desconto_proprias)} ponto(s) · parceiro: ${r.parceiro === "casa" ? "só a parte da casa" : "integral"}${r.ativo ? "" : " · PAUSADA"}`;
    }
    function explicacaoRegra(r) {
        const fx = r.faixas || [];
        return `<div class="gs-explica">
          <p><b>Faixas</b> (pelo ${r.faixa_por === "vgc" ? "VGC — total de comissões" : "VGV — valor total dos imóveis"} dos negócios fechados no mês):</p>
          <ul>${fx.map((f, i) => `<li>${h(faixaTxt(f, i, fx))}</li>`).join("")}</ul>
          <p><b>Sobre o quê:</b> ${r.base === "valor" ? "o % vale sobre o valor do negócio, na proporção de cada parcela de comissão recebida." : "o % vale sobre a comissão que a imobiliária recebe, a cada parcela recebida."}</p>
          <p><b>Vendas e locações do próprio gestor:</b> o % cai ${h(numBr(r.desconto_proprias))} ponto(s) (ex.: 3% vira ${h(numBr(Math.max(3 - Number(r.desconto_proprias || 0), 0)))}%). Se ele dividiu o negócio com outro corretor, o desconto vale só na parte dele.</p>
          <p><b>Negócio com parceiro de fora:</b> ${r.parceiro === "casa" ? "conta só a parte que ficou com a imobiliária (a parte do parceiro sai antes)." : "conta o negócio inteiro (integral), mesmo com parceiro."}</p>
          <p><b>Vale para:</b> ${[ r.venda ? "vendas" : "", r.locacao ? "locações" : "" ].filter(Boolean).join(" e ")}, a partir de ${h(dataBr(r.vale_desde))}.${r.observacao ? ` ${h(r.observacao)}` : ""}</p>
        </div>`;
    }

    // ------------------------------------------------------------------ regra (editar / adicionar gestor)
    function dialogo(id, html) {
        let d = $(id);
        if (!d) { d = document.createElement("dialog"); d.id = id; d.className = "gs-dialog"; document.body.appendChild(d); }
        d.innerHTML = `<div class="dialog-card">${html}</div>`;
        d.querySelectorAll("[data-fechar]").forEach(b => b.addEventListener("click", () => d.close()));
        if (!d.open) d.showModal();
        return d;
    }
    function editarRegra(r) {
        const novo = !r;
        const usados = new Set((dados.regras || []).map(x => x.usuario_id));
        const equipe = (ctx.equipe() || []).filter(p => p.active !== false && (!novo || !usados.has(p.id)));
        const fx = (r ? r.faixas : FAIXAS_PADRAO).map(f => ({ ...f }));
        const d = dialogo("gestorRegraDialog", `
          <button class="dialog-close" type="button" data-fechar aria-label="Fechar">×</button>
          <span class="eyebrow">FINANCEIRO GESTOR</span><h3>${novo ? "Adicionar gestor" : "Regra de " + h(r.nome)}</h3>
          ${novo ? `<label><span>Pessoa da equipe</span><select id="gsUsuario"><option value="">Escolha…</option>${equipe.map(p => `<option value="${h(p.id)}">${h(p.display_name || p.email || "Sem nome")}</option>`).join("")}</select></label>` : ""}
          <label><span>Faixa pelo total do mês de</span><select id="gsFaixaPor"><option value="vgv">VGV — valor dos imóveis vendidos/alugados no mês</option><option value="vgc">VGC — comissões geradas no mês</option></select></label>
          <div class="gs-faixas"><span>Faixas (deixe "até" vazio na última = "acima de")</span><div id="gsFaixas"></div><button type="button" class="secondary-button fin-mini" id="gsMaisFaixa">+ Faixa</button></div>
          <label><span>% calculado sobre</span><select id="gsBase"><option value="comissao">A comissão que a imobiliária recebe</option><option value="valor">O valor do negócio (imóvel)</option></select></label>
          <label><span>Vendas/locações do próprio gestor: diminuir quantos pontos?</span><input id="gsDesconto" inputmode="decimal" /></label>
          <label><span>Negócio com parceiro de fora</span><select id="gsParceiro"><option value="integral">Integral — conta o negócio inteiro</option><option value="casa">Só a parte da casa — tira a parte do parceiro</option></select></label>
          <div class="gs-checks"><label><input type="checkbox" id="gsVenda" /> Vendas</label><label><input type="checkbox" id="gsLocacao" /> Locações</label><label><input type="checkbox" id="gsAtivo" /> Regra ativa</label></div>
          <label><span>Vale a partir de</span><input type="date" id="gsDesde" /></label>
          <label><span>Observação (opcional)</span><input id="gsObs" maxlength="300" /></label>
          <p class="muted-text">Exemplo: comissão recebida de R$ 10.000 num mês na faixa de 3% → R$ 300 para o gestor. Se a venda for dele, 2% → R$ 200.</p>
          <div class="dialog-actions">${!novo ? `<button type="button" class="danger-button" id="gsExcluir">Excluir regra</button>` : ""}<button type="button" class="secondary-button" data-fechar>Cancelar</button><button type="button" class="primary-button" id="gsSalvar">Salvar</button></div>`);
        const v = (id, x) => { $(id).value = x; };
        v("gsFaixaPor", r ? r.faixa_por || "vgv" : "vgv");
        v("gsBase", r ? r.base : "comissao");
        v("gsDesconto", numBr(r ? r.desconto_proprias : 1));
        v("gsParceiro", r ? r.parceiro : "integral");
        $("gsVenda").checked = r ? r.venda : true; $("gsLocacao").checked = r ? r.locacao : true; $("gsAtivo").checked = r ? r.ativo : true;
        v("gsDesde", r ? String(r.vale_desde).slice(0, 10) : hojeIso().slice(0, 8) + "01");
        v("gsObs", r ? r.observacao || "" : "");
        const desenharFaixas = () => {
            $("gsFaixas").innerHTML = fx.map((f, i) => `<div class="gs-faixa"><label><span>Até R$</span><input data-fx="ate" data-i="${i}" inputmode="decimal" value="${f.ate == null ? "" : h(numBr(f.ate))}" placeholder="acima de" /></label>
              <label><span>%</span><input data-fx="pct" data-i="${i}" inputmode="decimal" value="${h(numBr(f.pct))}" /></label>
              <button type="button" class="danger-button fin-mini" data-fx-del="${i}" aria-label="Tirar faixa">×</button></div>`).join("");
            $("gsFaixas").querySelectorAll("[data-fx]").forEach(inp => inp.addEventListener("input", () => { fx[inp.dataset.i][inp.dataset.fx] = inp.value; }));
            $("gsFaixas").querySelectorAll("[data-fx-del]").forEach(b => b.addEventListener("click", () => { fx.splice(Number(b.dataset.fxDel), 1); desenharFaixas(); }));
        };
        desenharFaixas();
        $("gsMaisFaixa").addEventListener("click", () => { fx.push({ ate: null, pct: "" }); desenharFaixas(); });
        $("gsSalvar").addEventListener("click", async () => {
            const usuario = novo ? $("gsUsuario").value : r.usuario_id;
            if (!usuario) { ctx.toast("Escolha a pessoa da equipe."); return; }
            const corpo = { usuario_id: usuario, faixas: fx.map(f => ({ ate: brNum(f.ate), pct: brNum(f.pct) })),
                faixa_por: $("gsFaixaPor").value, base: $("gsBase").value, desconto_proprias: brNum($("gsDesconto").value) ?? 0, parceiro: $("gsParceiro").value,
                venda: $("gsVenda").checked, locacao: $("gsLocacao").checked, ativo: $("gsAtivo").checked, vale_desde: $("gsDesde").value, observacao: $("gsObs").value };
            const b = $("gsSalvar"); b.disabled = true;
            const { error } = await ctx.sb.rpc("gestor_regra_salvar", { p_carteira: ctx.carteiraId(), p_dados: corpo });
            b.disabled = false;
            if (error) { ctx.toast(ctx.traduzErro(error.message)); return; }
            pessoa = usuario; d.close(); ctx.toast("Regra do gestor salva."); carregar();
        });
        if (!novo) $("gsExcluir").addEventListener("click", async () => {
            if (!confirm(`Excluir a regra de ${r.nome}? Os pagamentos já registrados continuam guardados.`)) return;
            const { error } = await ctx.sb.rpc("gestor_regra_excluir", { p_id: r.id });
            if (error) { ctx.toast(ctx.traduzErro(error.message)); return; }
            d.close(); pessoa = ""; ctx.toast("Regra excluída."); carregar();
        });
    }

    // ------------------------------------------------------------------ pagamentos
    function registrarPagamento(usuario, mes, valor) {
        const nome = ((dados.regras || []).find(r => r.usuario_id === usuario) || {}).nome || "gestor";
        const d = dialogo("gestorPagDialog", `
          <button class="dialog-close" type="button" data-fechar aria-label="Fechar">×</button>
          <span class="eyebrow">FINANCEIRO GESTOR</span><h3>Pagamento a ${h(nome)}</h3>
          <p>Referente a <b>${h(rotMes(mes.slice(0, 7)))}</b>.</p>
          <label><span>Valor pago</span><input id="gsPgValor" inputmode="decimal" value="${h(numBr(valor))}" /></label>
          <label><span>Pago em</span><input id="gsPgData" type="date" value="${hojeIso()}" /></label>
          <label><span>Observação (opcional)</span><input id="gsPgObs" maxlength="300" placeholder="Ex.: PIX, transferência…" /></label>
          <div class="dialog-actions"><button type="button" class="secondary-button" data-fechar>Cancelar</button><button type="button" class="primary-button" id="gsPgSalvar">Registrar</button></div>`);
        $("gsPgSalvar").addEventListener("click", async () => {
            const v = brNum($("gsPgValor").value);
            if (!v || v <= 0) { ctx.toast("Informe o valor pago."); return; }
            const b = $("gsPgSalvar"); b.disabled = true;
            const { error } = await ctx.sb.rpc("gestor_pagamento_registrar", { p_carteira: ctx.carteiraId(), p_usuario: usuario, p_mes: mes, p_valor: v, p_pago_em: $("gsPgData").value || null, p_obs: $("gsPgObs").value || null });
            b.disabled = false;
            if (error) { ctx.toast(ctx.traduzErro(error.message)); return; }
            d.close(); ctx.toast("Pagamento registrado."); carregar();
        });
    }
    async function excluirPagamento(id) {
        if (!confirm("Excluir este pagamento registrado?")) return;
        const { error } = await ctx.sb.rpc("gestor_pagamento_excluir", { p_id: id });
        if (error) { ctx.toast(ctx.traduzErro(error.message)); return; }
        ctx.toast("Pagamento excluído."); carregar();
    }

    window.SKLFinGestor = { iniciar, aoMostrar, recarregar: carregar };
})();
