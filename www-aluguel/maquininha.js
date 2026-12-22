// Financeiro → aba "💳 Maquininha": lê o relatório de vendas que a imobiliária baixa no portal da maquininha (CSV ou Excel),
// dá baixa nas cobranças pagas no cartão (a baixa é a de sempre: fin_registrar_pagamento, com repasse e comissão), guarda a taxa,
// o valor líquido e a previsão de cada depósito. Depois, a aba "Extrato do banco" reconhece o depósito da maquininha.
// Leitura do arquivo e casamento em maquininha-ler.js (mesmo arquivo do SKL Processos). Nada é baixado sem a pessoa confirmar.
(function () {
    "use strict";
    let ctx = null, ligado = false, arquivo = null, analise = null;
    const $ = id => document.getElementById(id);
    const h = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const pode = () => !!ctx && ctx.podeGerir();
    const erro = e => ctx.traduzErro((e && e.message) || String(e || ""));
    const dinheiro = v => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    const dataBr = iso => iso ? new Date(String(iso).slice(0, 10) + "T12:00:00").toLocaleDateString("pt-BR") : "—";
    const mesAno = iso => iso ? new Date(String(iso).slice(0, 10) + "T12:00:00").toLocaleDateString("pt-BR", { month: "short", year: "numeric" }) : "—";
    const AVULSA = "__avulsa", IGNORAR = "__ignorar";
    const MOD = { credito: "Crédito", debito: "Débito", voucher: "Voucher", pix: "PIX" };

    function iniciar(contexto) { ctx = contexto; if (!ligado) { montar(); ligado = true; } arquivo = null; analise = null; return Promise.resolve(); }
    function sair() { arquivo = null; analise = null; }
    const temAba = a => a === "maquininha" && pode();
    function renderAba(a) {
        const ligada = temAba(a);
        $("finMaquininha").hidden = !ligada;
        const barra = document.querySelector("#page-financeiro > .fin-toolbar");
        if (barra && ligada) barra.hidden = true;
        if (ligada) { desenhar(); carregarPainel(); }
    }

    function montar() {
        $("finMaquininha").innerHTML = `<section class="panel conc-topo">
            <span class="eyebrow">RELATÓRIO DA MAQUININHA</span>
            <h2>Vendas no cartão</h2>
            <p>No portal ou aplicativo da sua maquininha (Sipag, Stone, Cielo, Rede, Getnet, PagBank, Mercado Pago, InfinitePay, SumUp…), baixe o
              <b>relatório de vendas</b> em <b>CSV</b> ou <b>Excel</b> e escolha o arquivo aqui. O sistema encontra as cobranças pagas no cartão, guarda
              bandeira, parcelas, NSU, taxa e valor líquido, e mostra quando cada depósito deve cair.</p>
            <div class="conc-acoes">
              <label class="primary-button conc-escolher">📂 Escolher relatório<input id="maqArquivo" type="file" accept=".csv,.txt,.xlsx,.xls,text/csv" hidden /></label>
              <span class="muted-text">O arquivo é lido só neste aparelho. Nada é baixado sem você confirmar, e a mesma venda nunca entra duas vezes.</span>
            </div>
            <details class="maq-dica"><summary>Onde baixo o relatório?</summary>
              <ul>
                <li><b>Sipag (Sicoob):</b> Portal Sipag ou app Sipag → Vendas → escolha o período → Exportar (Excel/CSV).</li>
                <li><b>Stone / Ton:</b> Portal Stone → Vendas → Exportar. No Ton: app → Extrato de vendas → Exportar.</li>
                <li><b>Cielo:</b> Minha Conta → Vendas → Exportar relatório.</li>
                <li><b>Rede, Getnet, PagBank, Mercado Pago, InfinitePay, SumUp:</b> área de vendas ou extrato do portal → Exportar/baixar planilha.</li>
              </ul>
              <p class="muted-text">O sistema reconhece as colunas pelo nome (data, valor bruto, taxa, valor líquido, bandeira, parcelas, NSU, autorização, previsão). Vendas canceladas ou estornadas ficam de fora.</p>
            </details>
          </section>
          <div id="maqResultado"></div>
          <section class="panel conc-hist"><h3>Depósitos previstos da maquininha</h3><div id="maqPrevistos"><p class="muted-text">Carregando…</p></div></section>
          <section class="panel conc-hist"><h3>Vendas já importadas</h3><div id="maqHistorico"><p class="muted-text">Carregando…</p></div></section>`;
        $("maqArquivo").addEventListener("change", async ev => {
            const f = ev.target.files[0]; ev.target.value = "";
            if (!f) return;
            if (f.size > 8 * 1024 * 1024) { ctx.toast("Arquivo maior que 8 MB: baixe um período menor."); return; }
            try {
                const r = await window.SKLMaquininhaLer.lerArquivo(f);
                if (r.erro) { ctx.toast(r.erro); return; }
                if (!r.vendas.length) { ctx.toast("Não encontrei vendas neste arquivo."); return; }
                arquivo = r;
                await analisar();
            } catch (e) { ctx.toast("Não foi possível ler o arquivo: " + (e.message || e)); }
        });
    }

    async function analisar() {
        if (!arquivo) return;
        $("maqResultado").innerHTML = `<p class="muted-text">Procurando as cobranças pagas no cartão…</p>`;
        const cart = ctx.carteiraId();
        const chaves = arquivo.vendas.map(v => v.chave);
        const [ rc, rk, rcl ] = await Promise.all([
            ctx.sb.from("aluguel_cobrancas").select("*").eq("carteira_id", cart).eq("status", "aberta").order("vencimento"),
            ctx.sb.from("aluguel_contratos").select("id, numero, construcao_id, imovel_avulso, inquilino_id, inquilino_nome, multa_atraso_pct, juros_mes_pct").eq("carteira_id", cart),
            ctx.sb.from("crm_clientes").select("id, nome").eq("carteira_id", cart)
        ]);
        const falha = [ rc, rk, rcl ].find(r => r.error);
        if (falha) { $("maqResultado").innerHTML = `<p class="muted-text">${h(erro(falha.error))}</p>`; return; }
        const usados = new Set();
        for (let i = 0; i < chaves.length; i += 150) {
            const { data } = await ctx.sb.from("fin_maquininha_vendas").select("chave").eq("carteira_id", cart).in("chave", chaves.slice(i, i + 150));
            (data || []).forEach(x => usados.add(x.chave));
        }
        const contratos = new Map((rk.data || []).map(c => [ c.id, c ]));
        const clientes = new Map((rcl.data || []).map(c => [ c.id, c.nome ]));
        const imoveis = new Map(ctx.imoveis().map(i => [ i.id, i ]));
        const esperado = window.SKLConciliacao && window.SKLConciliacao._puro.esperado;
        const cobrancas = (rc.data || []).map(b => {
            const ct = contratos.get(b.contrato_id) || {};
            const im = imoveis.get(ct.construcao_id);
            return { ...b, _contrato: ct, _inquilino: clientes.get(ct.inquilino_id) || ct.inquilino_nome || "",
                _imovel: im ? (im.codigo ? im.codigo + " · " : "") + im.nome : ((ct.imovel_avulso || {}).descricao || "") };
        });
        // o valor da venda pode ser o aluguel em dia, com multa e juros na data da venda, ou sem os encargos
        const abertosPara = data => cobrancas.map(b => {
            const e = esperado ? esperado(b, b._contrato || {}, data) : { total: Number(b.valor_total), base: Number(b.valor_total), dias: 0 };
            const valores = [ { valor: e.total, tipo: e.dias > 0 ? "com_encargos" : "exato" } ];
            if (e.dias > 0) valores.push({ valor: e.base, tipo: "sem_encargos" });
            return { id: b.id, vencimento: b.vencimento, valores, cob: b, esperado: e };
        });
        // as opções de cada venda saem dos valores devidos na data dela (multa e juros mudam dia a dia)
        const porData = new Map();
        arquivo.vendas.forEach(v => { if (!porData.has(v.data)) porData.set(v.data, abertosPara(v.data)); });
        const res = window.SKLMaquininhaLer.casar(arquivo.vendas, [], usados);
        res.forEach(it => {
            if (it.situacao === "usado") return;
            const r = window.SKLMaquininhaLer.casar([ it.v ], porData.get(it.v.data), new Set())[0];
            it.opcoes = r.opcoes;
        });
        // escolha automática: só quando uma cobrança serve a UMA venda e a venda só tem essa cobrança, perto da data
        const tomadas = new Map();
        res.forEach(it => it.opcoes.forEach(o => { tomadas.set(o.item.id, (tomadas.get(o.item.id) || 0) + 1); }));
        res.forEach(it => {
            if (it.situacao === "usado") return;
            if (it.opcoes.length === 1 && tomadas.get(it.opcoes[0].item.id) === 1 && Math.abs(it.opcoes[0].diff) <= 15) {
                it.escolha = it.opcoes[0]; it.auto = true; it.situacao = "encontrada";
            } else it.situacao = it.opcoes.length ? "escolher" : "sem";
            it.valor = it.escolha ? it.escolha.item.id : (it.situacao === "sem" ? AVULSA : "");
        });
        analise = { itens: res, cobrancas };
        desenhar();
    }

    const rotulo = b => `${b._inquilino || "Inquilino"} · ${mesAno(b.competencia)} · venc. ${dataBr(b.vencimento)} · ${dinheiro(b.valor_total)}`;
    function descVenda(v) {
        const p = [ v.bandeira, (MOD[v.modalidade] || "") + (v.parcelas > 1 ? ` ${v.parcelas}x` : ""), v.nsu ? "NSU " + v.nsu : "", v.autorizacao ? "Aut. " + v.autorizacao : "", v.maquininha ].filter(Boolean);
        return p.join(" · ");
    }
    function desenhar() {
        const box = $("maqResultado"); if (!box) return;
        if (!analise) { box.innerHTML = ""; return; }
        const it = analise.itens, n = s => it.filter(x => x.situacao === s).length;
        const soma = f => it.filter(x => x.situacao !== "usado").reduce((s, x) => s + Number(f(x.v) || 0), 0);
        box.innerHTML = `<section class="panel conc-res">
            <div class="conc-resumo">
              <span><b>${it.length}</b> vendas em <i>${h(arquivo.arquivo)}</i></span>
              <span class="conc-chip ok">✔ ${n("encontrada")} encontradas</span>
              <span class="conc-chip esc">? ${n("escolher")} para escolher</span>
              <span class="conc-chip sem">${n("sem")} sem cobrança</span>
              ${n("usado") ? `<span class="conc-chip usado">${n("usado")} já importadas</span>` : ""}
              ${arquivo.ignoradas && arquivo.ignoradas.canceladas ? `<span class="muted-text">${arquivo.ignoradas.canceladas} cancelada(s) ignorada(s)</span>` : ""}
            </div>
            <div class="maq-totais"><div><span>Vendido</span><strong>${dinheiro(soma(v => v.valor_bruto))}</strong></div>
              <div><span>Taxas da maquininha</span><strong>${dinheiro(soma(v => v.taxa))}</strong></div>
              <div><span>Líquido a receber</span><strong>${dinheiro(soma(v => v.valor_liquido != null ? v.valor_liquido : v.valor_bruto - (v.taxa || 0)))}</strong></div></div>
            <div class="conc-lista">${it.map((x, i) => itemHtml(x, i)).join("")}</div>
            <div class="conc-rodape"><span id="maqContagem" class="muted-text"></span><button id="maqConfirmar" type="button" class="primary-button">Confirmar</button></div>
          </section>`;
        box.querySelectorAll("[data-maq-sel]").forEach(s => s.addEventListener("change", () => {
            const x = analise.itens[Number(s.dataset.maqSel)];
            if (s.value && s.value !== AVULSA && s.value !== IGNORAR) analise.itens.forEach((y, k) => { if (y !== x && y.valor === s.value) { y.valor = ""; } });
            x.valor = s.value; desenhar();
        }));
        $("maqConfirmar").addEventListener("click", confirmar);
        contar();
    }
    function itemHtml(x, i) {
        const v = x.v;
        const selo = { encontrada: `<span class="conc-chip ok">✔ Encontrada</span>`, escolher: `<span class="conc-chip esc">? Escolha a cobrança</span>`,
            sem: `<span class="conc-chip sem">Sem cobrança</span>`, usado: `<span class="conc-chip usado">Já importada</span>` }[x.situacao];
        const outras = analise.cobrancas.filter(b => !x.opcoes.some(o => o.item.id === b.id));
        const sel = x.situacao === "usado" ? "" : `<select data-maq-sel="${i}" class="conc-sel">
            <option value="">— Deixar para depois —</option>
            ${x.opcoes.length ? `<optgroup label="Mesmo valor">${x.opcoes.map(o => `<option value="${h(o.item.id)}"${x.valor === o.item.id ? " selected" : ""}>${h(rotulo(o.item.cob))}${o.tipo === "com_encargos" ? " (com multa e juros)" : o.tipo === "sem_encargos" ? " (sem multa e juros)" : ""}</option>`).join("")}</optgroup>` : ""}
            ${outras.length ? `<optgroup label="Outras cobranças em aberto">${outras.map(b => `<option value="${h(b.id)}"${x.valor === b.id ? " selected" : ""}>${h(rotulo(b))}</option>`).join("")}</optgroup>` : ""}
            <option value="${AVULSA}"${x.valor === AVULSA ? " selected" : ""}>Guardar sem cobrança (só para conferir o depósito)</option>
            <option value="${IGNORAR}"${x.valor === IGNORAR ? " selected" : ""}>Ignorar esta venda</option>
          </select>`;
        const escolhida = x.opcoes.find(o => o.item.id === x.valor) || null;
        const aviso = escolhida && escolhida.tipo === "com_encargos" ? `Inclui multa ${dinheiro(escolhida.item.esperado.multa)} e juros ${dinheiro(escolhida.item.esperado.juros)}.`
            : escolhida && escolhida.tipo === "sem_encargos" ? "Pago depois do vencimento sem multa e juros: a baixa sai sem encargos."
            : (x.valor && x.valor !== AVULSA && x.valor !== IGNORAR && !escolhida ? "Valor diferente do devido: a baixa registra o valor da venda como valor pago." : "");
        const prev = (v.recebimentos || []).map(r => `${dataBr(r.data)} ${dinheiro(r.valor)}`);
        return `<div class="conc-item conc-${x.situacao}">
            <div class="conc-linha">
              <div class="conc-banco"><strong>${dinheiro(v.valor_bruto)}</strong><small>${dataBr(v.data)}${v.hora ? " " + h(v.hora) : ""}</small></div>
              <div class="conc-desc">${h(descVenda(v) || "Venda no cartão")}<small>${v.taxa != null ? `taxa ${dinheiro(v.taxa)} · ` : ""}líquido ${dinheiro(v.valor_liquido != null ? v.valor_liquido : v.valor_bruto - (v.taxa || 0))}${prev.length ? ` · depósito: ${h(prev.length > 3 ? prev.slice(0, 2).join(", ") + ` e mais ${prev.length - 2}` : prev.join(", "))}` : ""}</small></div>
              ${selo}
            </div>
            ${sel ? `<div class="conc-linha conc-escolha">${sel}</div>` : ""}
            ${aviso ? `<p class="conc-aviso">${h(aviso)}</p>` : ""}
          </div>`;
    }
    function escolhidos() { return analise.itens.filter(x => x.situacao !== "usado" && x.valor); }
    function contar() {
        const e = escolhidos();
        const b = e.filter(x => x.valor !== AVULSA && x.valor !== IGNORAR), a = e.filter(x => x.valor === AVULSA), ig = e.filter(x => x.valor === IGNORAR);
        const partes = [];
        if (b.length) partes.push(`${b.length} baixa(s) · ${dinheiro(b.reduce((s, x) => s + x.v.valor_bruto, 0))}`);
        if (a.length) partes.push(`${a.length} guardada(s) sem cobrança`);
        if (ig.length) partes.push(`${ig.length} ignorada(s)`);
        $("maqContagem").textContent = partes.join(" · ") || "Nada marcado.";
        $("maqConfirmar").disabled = !e.length;
        $("maqConfirmar").textContent = b.length ? `Confirmar ${b.length} baixa(s)` : "Confirmar";
    }
    async function confirmar() {
        const e = escolhidos(); if (!e.length) return;
        const itens = e.map(x => {
            const v = x.v, base = { chave: v.chave, data: v.data, hora: v.hora, valor_bruto: v.valor_bruto, taxa: v.taxa, valor_liquido: v.valor_liquido,
                bandeira: v.bandeira, modalidade: v.modalidade, parcelas: v.parcelas, nsu: v.nsu, autorizacao: v.autorizacao, maquininha: v.maquininha,
                previsao: v.previsao || (v.recebimentos[0] || {}).data, recebimentos: v.recebimentos };
            if (x.valor === AVULSA) return { ...base, acao: "avulsa" };
            if (x.valor === IGNORAR) return { ...base, acao: "ignorar" };
            const o = x.opcoes.find(op => op.item.id === x.valor);
            return { ...base, acao: "baixar", cobranca_id: x.valor, sem_encargos: !!(o && o.tipo === "sem_encargos") };
        });
        const bt = $("maqConfirmar"); bt.disabled = true; bt.textContent = "Lançando…";
        const tot = { baixadas: 0, avulsas: 0, ignoradas: 0, repetidas: 0, erros: [] };
        for (let i = 0; i < itens.length; i += 500) {
            const { data, error } = await ctx.sb.rpc("fin_maquininha_importar", { p_carteira: ctx.carteiraId(), p_arquivo: arquivo.arquivo, p_itens: itens.slice(i, i + 500) });
            if (error) { ctx.toast(erro(error)); bt.disabled = false; contar(); return; }
            [ "baixadas", "avulsas", "ignoradas", "repetidas" ].forEach(k => { tot[k] += data[k] || 0; });
            tot.erros.push(...(data.erros || []));
        }
        const p = [];
        if (tot.baixadas) p.push(`${tot.baixadas} baixa(s) feita(s)`);
        if (tot.avulsas) p.push(`${tot.avulsas} guardada(s) sem cobrança`);
        if (tot.ignoradas) p.push(`${tot.ignoradas} ignorada(s)`);
        if (tot.repetidas) p.push(`${tot.repetidas} já tinha(m) entrado`);
        if (tot.erros.length) p.push(`${tot.erros.length} com erro: ${erro({ message: tot.erros[0].erro })}`);
        ctx.toast(p.join(" · ") || "Nada mudou.");
        await analisar();
        carregarPainel();
        if (tot.baixadas) ctx.recarregarComissoes();
    }

    async function carregarPainel() {
        if (!pode()) return;
        const { data, error } = await ctx.sb.from("fin_maquininha_vendas").select("*").eq("carteira_id", ctx.carteiraId())
            .order("data", { ascending: false }).limit(400);
        const bp = $("maqPrevistos"), bh = $("maqHistorico"); if (!bp || !bh) return;
        if (error) { bp.innerHTML = bh.innerHTML = `<p class="muted-text">${h(erro(error))}</p>`; return; }
        const vendas = data || [];
        // depósitos previstos ainda não conferidos no extrato, por dia
        const porDia = new Map(); const hoje = new Date().toISOString().slice(0, 10);
        vendas.filter(v => v.situacao !== "ignorada").forEach(v => (v.recebimentos || []).forEach(r => {
            if (r.depositado_em) return;
            const k = r.data; if (!porDia.has(k)) porDia.set(k, { valor: 0, n: 0 });
            const d = porDia.get(k); d.valor += Number(r.valor); d.n++;
        }));
        const dias = [ ...porDia.entries() ].sort((a, b) => a[0].localeCompare(b[0]));
        const atrasados = dias.filter(([ d ]) => d < hoje);
        bp.innerHTML = dias.length ? `<p class="muted-text">Quando o depósito cair, importe o extrato do banco na aba "Extrato do banco": o sistema reconhece o valor e marca como depositado.</p>
            ${atrasados.length ? `<p class="conc-aviso">${atrasados.length} dia(s) com depósito previsto que ainda não apareceu no extrato importado.</p>` : ""}
            <div class="conc-lista">${dias.slice(0, 60).map(([ d, x ]) => `<div class="conc-item ${d < hoje ? "conc-escolher" : ""}"><div class="conc-linha">
              <div class="conc-banco"><strong>${dinheiro(x.valor)}</strong><small>${dataBr(d)}</small></div>
              <div class="conc-desc">${x.n} recebimento(s) previsto(s)${d < hoje ? " · ainda não conferido no extrato" : ""}</div></div></div>`).join("")}</div>`
            : `<p class="muted-text">Nenhum depósito previsto em aberto.</p>`;
        bh.innerHTML = vendas.length ? `<div class="conc-lista">${vendas.slice(0, 60).map(v => `<div class="conc-item conc-hist-item"><div class="conc-linha">
              <div class="conc-banco"><strong>${dinheiro(v.valor_bruto)}</strong><small>${dataBr(v.data)}</small></div>
              <div class="conc-desc">${h(descVenda(v) || "Venda no cartão")}<small>${h(v.arquivo || "")}${v.taxa != null ? ` · taxa ${dinheiro(v.taxa)}` : ""}</small></div>
              ${v.situacao === "baixada" ? `<span class="conc-chip ok">Baixada</span>` : v.situacao === "avulsa" ? `<span class="conc-chip sem">Sem cobrança</span>` : `<span class="conc-chip sem">Ignorada</span>`}
              ${v.situacao !== "baixada" ? `<button type="button" class="text-button" data-maq-desfazer="${h(v.id)}">Desfazer</button>` : ""}
            </div></div>`).join("")}</div>
            <p class="muted-text">Para desfazer uma baixa, estorne o pagamento em Cobranças: a venda volta a poder ser importada.</p>`
            : `<p class="muted-text">Nenhum relatório importado ainda.</p>`;
        bh.querySelectorAll("[data-maq-desfazer]").forEach(b => b.addEventListener("click", async () => {
            const { error: e } = await ctx.sb.rpc("fin_maquininha_desfazer", { p_id: b.dataset.maqDesfazer });
            if (e) { ctx.toast(erro(e)); return; }
            ctx.toast("Pronto: a venda volta a aparecer na próxima importação.");
            carregarPainel(); if (arquivo) analisar();
        }));
    }

    window.SKLMaquininha = { iniciar, sair, temAba, render: renderAba };
})();
