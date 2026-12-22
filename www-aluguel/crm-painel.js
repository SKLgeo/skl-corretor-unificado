// Painel de indicadores do CRM (substitui o Power BI): funil, resultados, origem, perdas, equipe, estoque,
// demanda sem estoque e padrão dos clientes. Lê os dados que o crm.js já carregou (SKLCRM.interno) e os
// atendimentos do período. Exporta em PDF (impressão) e CSV para Excel.
(function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const DIA = 86400000;
    let ligado = false;
    let atividades = [];
    let atividadesDesde = null;
    let carregando = null;
    let ultimoCsv = [];
    let periodoEscolhido = null;
    let estadoAtual = null;        // período e corretor em uso (para o quadro "📍 Mercado", mercado.js)   // "mes", "90"… do seletor, ou "2026", "2026-T3", "2026-05" dos botões

    const I = () => window.SKLCRM && window.SKLCRM.interno;
    const h = v => I().ctx().h(v);

    // [início, fim] do período: os atalhos (mês, 30/90 dias, ano, tudo) terminam hoje; ano/trimestre/mês escolhidos nos botões têm fim próprio
    function intervaloPeriodo(valor) {
        const f = window.SKLFatias && window.SKLFatias.intervalo(valor);
        if (f) return { desde: new Date(f[0] + "T00:00:00"), ate: new Date(f[1] + "T23:59:59.999") };
        return { desde: inicioDoPeriodo(valor), ate: new Date(8640000000000000) };
    }
    function inicioDoPeriodo(valor) {
        const agora = new Date();
        if (valor === "mes") return new Date(agora.getFullYear(), agora.getMonth(), 1);
        if (valor === "ano") return new Date(agora.getFullYear(), 0, 1);
        if (valor === "tudo") return new Date(2000, 0, 1);
        return new Date(Date.now() - Number(valor) * DIA);
    }
    function rotuloPeriodo(valor) {
        return { mes: "este mês", "30": "últimos 30 dias", "90": "últimos 90 dias", ano: "este ano", tudo: "todo o período" }[valor]
            || (window.SKLFatias && window.SKLFatias.rotulo(valor)) || "";
    }
    function pct(a, b) { return b ? Math.round(a * 100 / b) : 0; }
    function media(lista) { return lista.length ? lista.reduce((s, x) => s + x, 0) / lista.length : 0; }

    function ligar() {
        if (ligado) return;
        ligado = true;
        [ "painelFunil", "painelCorretor", "painelPadrao" ].forEach(id => $(id).addEventListener("change", render));
        $("painelPeriodo").addEventListener("change", () => { if (!$("painelPeriodo").value) return; periodoEscolhido = $("painelPeriodo").value; render(); });
        $("painelImprimir").addEventListener("click", imprimir);
        $("painelExportar").addEventListener("click", exportarCsv);
        let esperaBusca = null;
        $("painelCaptacaoBusca").addEventListener("input", () => { clearTimeout(esperaBusca); esperaBusca = setTimeout(render, 200); });
        // 10/12/2026: ver tudo de um contrato pelo número (contrato-historico.js)
        const buscarCt = () => { if (window.SKLContratoHist) window.SKLContratoHist.abrir($("painelCtNumero").value); };
        $("painelCtBuscar").addEventListener("click", buscarCt);
        $("painelCtNumero").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); buscarCt(); } });
    }

    async function carregarAtividades(desde) {
        const x = I();
        if (atividadesDesde && atividadesDesde <= desde) return;
        if (carregando) return carregando;
        carregando = (async () => {
            const { data } = await x.ctx().sb.from("crm_atividades").select("tipo, autor_id, created_at, negociacao_id, dados")
                .eq("carteira_id", x.ctx().carteiraId()).gte("created_at", desde.toISOString()).order("created_at", { ascending: false }).limit(20000);
            atividades = data || [];
            atividadesDesde = desde;
        })();
        await carregando;
        carregando = null;
    }

    function preencherFiltros() {
        const x = I();
        const sel = $("painelCorretor");
        const central = x.ctx().central();
        sel.hidden = !central;
        if (central) {
            const atual = sel.value;
            const equipe = x.ctx().equipe().slice().sort((a, b) => x.normal(a.display_name).localeCompare(x.normal(b.display_name)));
            sel.innerHTML = `<option value="">Toda a equipe</option>` + equipe.map(u => `<option value="${h(u.id)}">${h(u.display_name)}</option>`).join("");
            sel.value = [ ...sel.options ].some(o => o.value === atual) ? atual : "";
        }
    }

    async function render() {
        const x = I();
        if (!x || !x.ctx() || !$("page-indicadores")) return;
        ligar();
        preencherFiltros();
        const periodo = periodoEscolhido || $("painelPeriodo").value || "90";
        const { desde, ate } = intervaloPeriodo(periodo);
        window.SKLFatias && window.SKLFatias.montar($("painelFatias"), {
            codigo: periodo,
            anoInicial: [ ...x.negs.values() ].map(n => String(n.created_at || "").slice(0, 4)).filter(Boolean).sort()[0],
            aoEscolher: cod => { periodoEscolhido = cod; $("painelPeriodo").value = ""; render(); }
        });
        await carregarAtividades(desde);
        const dentro = d => { const t = new Date(d); return t >= desde && t <= ate; };
        const filtroFunil = $("painelFunil").value;
        const filtroCorretor = x.ctx().central() ? $("painelCorretor").value : "";
        const filtroPadrao = $("painelPadrao").value;
        const funis = x.funis().filter(f => !filtroFunil || f.finalidade === filtroFunil);
        const idsFunis = new Set(funis.map(f => f.id));
        const todas = [ ...x.negs.values() ].filter(n => idsFunis.has(n.funil_id)
            && (!filtroCorretor || n.corretor_id === filtroCorretor)
            && (!filtroPadrao || x.padraoDe(n) === filtroPadrao));
        const noPeriodo = d => !!d && dentro(d);
        const novas = todas.filter(n => noPeriodo(n.created_at));
        const ganhas = todas.filter(n => n.situacao === "ganha" && noPeriodo(n.fechado_em));
        const perdidas = todas.filter(n => n.situacao === "perdida" && noPeriodo(n.fechado_em));
        const abertas = todas.filter(n => n.situacao === "aberta");
        const somaFin = (lista, fin) => lista.filter(n => (x.funil(n.funil_id) || {}).finalidade === fin).reduce((s, n) => s + (Number(n.valor) || 0), 0);
        const tempos = ganhas.map(n => (new Date(n.fechado_em) - new Date(n.created_at)) / DIA).filter(d => d >= 0);
        ultimoCsv = [];

        // ---------- números principais
        const kpis = [
            [ "Novos contatos", novas.length, rotuloPeriodo(periodo) ],
            [ "Em andamento", abertas.length, abertas.length ? x.dinheiroCurto(abertas.reduce((s, n) => s + (Number(n.valor) || 0), 0)) + " em negociação" : "" ],
            [ "Fechados", ganhas.length, [ somaFin(ganhas, "venda") ? x.dinheiroCurto(somaFin(ganhas, "venda")) + " em vendas" : "", somaFin(ganhas, "locacao") ? x.dinheiroCurto(somaFin(ganhas, "locacao")) + "/mês em aluguéis" : "" ].filter(Boolean).join(" · ") ],
            [ "Perdidos", perdidas.length, "" ],
            [ "Conversão", ganhas.length + perdidas.length ? pct(ganhas.length, ganhas.length + perdidas.length) + "%" : "—", "fechados ÷ encerrados" ],
            [ "Tempo até fechar", tempos.length ? Math.round(media(tempos)) + " dias" : "—", "média do 1º contato ao fechamento" ]
        ];
        $("painelKpis").innerHTML = kpis.map(([ r, v, s ]) => `<div class="crm-resumo-item"><span>${h(r)}</span><strong>${h(v)}</strong>${s ? `<small>${h(s)}</small>` : ""}</div>`).join("");
        ultimoCsv.push([ "Indicador", "Valor", "Detalhe" ], ...kpis.map(k => k.map(String)), []);

        // ---------- funil: quantas negociações criadas no período chegaram a cada etapa
        const alcancePorNeg = new Map();
        novas.forEach(n => {
            const et = x.etapa(n.etapa_id);
            let max = et && et.tipo === "aberta" ? et.ordem : (et && et.tipo === "ganho" ? 999 : 0);
            alcancePorNeg.set(n.id, max);
        });
        atividades.filter(a => a.tipo === "etapa" && alcancePorNeg.has(a.negociacao_id) && dentro(a.created_at)).forEach(a => {
            [ a.dados && a.dados.de, a.dados && a.dados.para ].forEach(id => {
                const et = id && x.etapa(id);
                if (!et) return;
                const ordem = et.tipo === "aberta" ? et.ordem : (et.tipo === "ganho" ? 999 : 0);
                if (ordem > alcancePorNeg.get(a.negociacao_id)) alcancePorNeg.set(a.negociacao_id, ordem);
            });
        });
        $("painelFunis").innerHTML = funis.map(f => {
            const etapas = x.etapasDoFunil(f.id).filter(e => e.tipo !== "perdido");
            const doFunil = novas.filter(n => n.funil_id === f.id);
            const linhas = etapas.map(e => {
                const ordem = e.tipo === "ganho" ? 999 : e.ordem;
                const qtd = doFunil.filter(n => Math.max(alcancePorNeg.get(n.id) || 0, 1) >= ordem).length;
                return { e, qtd };
            });
            const base = linhas.length ? linhas[0].qtd : 0;
            ultimoCsv.push([ `Funil de ${f.nome}`, "Chegaram", "% do início", "% da etapa anterior", "Meta" ], ...linhas.map((l, i) => [ l.e.nome, String(l.qtd), pct(l.qtd, base) + "%",
                i && linhas[i - 1].qtd ? pct(l.qtd, linhas[i - 1].qtd) + "%" : "", l.e.meta_conversao != null && i ? l.e.meta_conversao + "%" : "" ]), []);
            return `<article class="panel painel-bloco"><h3>Funil de ${h(f.nome)}</h3><p class="muted-text">${doFunil.length} contato(s) novo(s) · ${h(rotuloPeriodo(periodo))}</p>
              <div class="painel-funil">${linhas.map((l, i) => {
                  const ant = i ? linhas[i - 1].qtd : null;
                  const meta = i && l.e.meta_conversao != null ? Number(l.e.meta_conversao) : null;
                  const real = i && ant ? Math.round(l.qtd * 1000 / ant) / 10 : null;
                  const selo = meta == null ? "" : ` <span class="painel-meta ${real == null ? "" : real >= meta ? "ok" : "abaixo"}" title="Meta de conversão definida em Configurações → Etapas das negociações">meta ${meta.toLocaleString("pt-BR")}%</span>`;
                  return `<div class="painel-funil-linha">
                    <span class="painel-funil-nome">${h(l.e.nome)}</span>
                    <span class="painel-barra"><i style="width:${base && l.qtd ? Math.max(4, pct(l.qtd, base)) : 0}%;background:${h(l.e.cor || "#64748b")}"></i></span>
                    <strong>${l.qtd}</strong>
                    <small>${real != null ? real.toLocaleString("pt-BR") + "% da etapa anterior" : ""}${selo}</small>
                  </div>`;
              }).join("")}</div></article>`;
        }).join("") || `<p class="muted-text">Sem funis.</p>`;

        // ---------- origem
        const origens = new Map();
        novas.forEach(n => { const o = n.origem || "Não informada"; const r = origens.get(o) || { novos: 0, ganhos: 0, valor: 0 }; r.novos++; origens.set(o, r); });
        ganhas.forEach(n => { const o = n.origem || "Não informada"; const r = origens.get(o) || { novos: 0, ganhos: 0, valor: 0 }; r.ganhos++; r.valor += Number(n.valor) || 0; origens.set(o, r); });
        const listaOrigem = [ ...origens.entries() ].sort((a, b) => b[1].novos - a[1].novos || b[1].ganhos - a[1].ganhos);
        $("painelOrigem").innerHTML = tabela([ "Origem", "Novos", "Fechados", "Conversão" ], listaOrigem.map(([ o, r ]) => [ o, r.novos, r.ganhos, r.novos ? pct(r.ganhos, r.novos) + "%" : "—" ]));
        ultimoCsv.push([ "Origem", "Novos", "Fechados", "Conversão" ], ...listaOrigem.map(([ o, r ]) => [ o, String(r.novos), String(r.ganhos), r.novos ? pct(r.ganhos, r.novos) + "%" : "" ]), []);

        // ---------- motivos de perda
        const perdasPorMotivo = new Map();
        perdidas.forEach(n => {
            const m = x.motivos().find(mm => mm.id === n.motivo_perda_id);
            const nome = m ? (m.permite_texto ? "Outro" : m.nome) : "Sem motivo";
            const r = perdasPorMotivo.get(nome) || { qtd: 0, valor: 0 };
            r.qtd++; r.valor += Number(n.valor) || 0;
            perdasPorMotivo.set(nome, r);
        });
        const listaPerda = [ ...perdasPorMotivo.entries() ].sort((a, b) => b[1].qtd - a[1].qtd);
        const maxPerda = Math.max(1, ...listaPerda.map(([ , r ]) => r.qtd));
        $("painelPerdas").innerHTML = listaPerda.length ? listaPerda.map(([ nome, r ]) => `<div class="painel-funil-linha">
            <span class="painel-funil-nome">${h(nome)}</span><span class="painel-barra"><i style="width:${pct(r.qtd, maxPerda)}%;background:#bd5147"></i></span>
            <strong>${r.qtd}</strong><small>${r.valor ? h(x.dinheiroCurto(r.valor)) : ""}</small></div>`).join("") : `<p class="muted-text">Nenhuma perda no período.</p>`;
        ultimoCsv.push([ "Motivo de perda", "Quantidade", "Valor" ], ...listaPerda.map(([ n, r ]) => [ n, String(r.qtd), String(r.valor) ]), []);

        // ---------- equipe
        const ctx = x.ctx();
        const pessoas = new Map();
        const pessoa = id => { const k = id || "__sem"; if (!pessoas.has(k)) pessoas.set(k, { id, novos: 0, atend: 0, ganhos: 0, perdidos: 0, valor: 0, atrasadas: 0, visitas: 0 }); return pessoas.get(k); };
        novas.forEach(n => pessoa(n.corretor_id).novos++);
        ganhas.forEach(n => { const p = pessoa(n.corretor_id); p.ganhos++; p.valor += Number(n.valor) || 0; });
        perdidas.forEach(n => pessoa(n.corretor_id).perdidos++);
        abertas.filter(n => x.situacaoAcao(n) === "atrasada").forEach(n => pessoa(n.corretor_id).atrasadas++);
        atividades.filter(a => [ "ligacao", "whatsapp", "visita", "email", "anotacao" ].includes(a.tipo) && dentro(a.created_at) && (!filtroCorretor || a.autor_id === filtroCorretor)).forEach(a => pessoa(a.autor_id).atend++);
        [ ...(x.visitas ? x.visitas.values() : []) ].filter(v => v.situacao === "realizada" && noPeriodo(v.registrado_em || v.agendada_para)
            && (!filtroCorretor || v.corretor_id === filtroCorretor)).forEach(v => pessoa(v.corretor_id).visitas++);
        const listaEquipe = [ ...pessoas.values() ].filter(p => p.novos || p.atend || p.ganhos || p.perdidos || p.atrasadas || p.visitas)
            .sort((a, b) => b.ganhos - a.ganhos || b.valor - a.valor || b.atend - a.atend);
        $("painelEquipe").innerHTML = tabela([ "Corretor", "Novos", "Atendimentos", "Visitas", "Fechados", "Conversão", "Valor fechado", "Ações atrasadas" ],
            listaEquipe.map(p => [ { html: `<span class="crm-card-corretor">${ctx.fotoDoUsuario(p.id, 22)}<span>${h(x.corretorDe(p.id))}</span></span>` }, p.novos, p.atend, p.visitas, p.ganhos,
                p.ganhos + p.perdidos ? pct(p.ganhos, p.ganhos + p.perdidos) + "%" : "—", p.valor ? x.dinheiro(p.valor) : "—",
                p.atrasadas ? { html: `<span class="painel-alerta">${p.atrasadas}</span>` } : 0 ]));
        ultimoCsv.push([ "Corretor", "Novos", "Atendimentos", "Visitas", "Fechados", "Conversão", "Valor fechado", "Ações atrasadas" ],
            ...listaEquipe.map(p => [ x.corretorDe(p.id), String(p.novos), String(p.atend), String(p.visitas), String(p.ganhos), p.ganhos + p.perdidos ? pct(p.ganhos, p.ganhos + p.perdidos) + "%" : "", String(p.valor), String(p.atrasadas) ]), []);

        renderCaptacao(x, ctx, noPeriodo, filtroCorretor, periodo);
        if (window.SKLBi) window.SKLBi.renderRanking({ ctx, central: ctx.central(), desde, ate, rotulo: rotuloPeriodo(periodo), corretor: filtroCorretor, csv: linhas => ultimoCsv.push(...linhas) });

        // ---------- estoque
        const imoveis = ctx.imoveis().filter(i => (i.aprovacao || "aprovado") === "aprovado");
        const disponiveis = imoveis.filter(i => i.status === "disponivel");
        const emNegociacao = new Set([ ...x.negs.values() ].filter(n => n.situacao === "aberta" && n.construcao_id).map(n => n.construcao_id));
        const semNegociacao = disponiveis.filter(i => !emNegociacao.has(i.id));
        const diasMercado = disponiveis.map(i => (Date.now() - new Date(i.aprovado_em || i.cadastrado_em || i.created_at)) / DIA).filter(d => d >= 0);
        const captacoes = imoveis.filter(i => noPeriodo(i.aprovado_em));
        const em30 = Date.now() + 30 * DIA;
        const exclusVencendo = imoveis.filter(i => i.exclusividade && i.exclusividade_ate && new Date(i.exclusividade_ate + "T23:59:59") <= em30);
        const contar = (lista, chave) => { const m = new Map(); lista.forEach(i => { const k = chave(i) || "Não informado"; m.set(k, (m.get(k) || 0) + 1); }); return [ ...m.entries() ].sort((a, b) => b[1] - a[1]); };
        $("painelEstoqueNumeros").innerHTML = [
            [ "Disponíveis para venda", disponiveis.filter(i => i.para_venda).length ],
            [ "Disponíveis para aluguel", disponiveis.filter(i => i.para_aluguel !== false).length ],
            [ "Sem negociação aberta", semNegociacao.length ],
            [ "Tempo médio no mercado", diasMercado.length ? Math.round(media(diasMercado)) + " dias" : "—" ],
            [ "Captações no período", captacoes.length ],
            [ "Exclusividades vencendo (30 dias)", exclusVencendo.length ]
        ].map(([ r, v ]) => `<div class="crm-resumo-item"><span>${h(r)}</span><strong>${h(v)}</strong></div>`).join("");
        $("painelEstoqueTipo").innerHTML = barras(contar(disponiveis, i => i.tipo_imovel), "#29abe2");
        $("painelEstoqueBairro").innerHTML = barras(contar(disponiveis, i => i.bairro).slice(0, 8), "#0f766e");
        $("painelSemNegociacao").innerHTML = semNegociacao.length
            ? semNegociacao.slice(0, 8).map(i => `<li>${h(i.codigo ? i.codigo + " · " : "")}${h(i.nome)}</li>`).join("") + (semNegociacao.length > 8 ? `<li class="muted-text">e mais ${semNegociacao.length - 8}…</li>` : "")
            : `<li class="muted-text">Todos os imóveis disponíveis têm negociação aberta.</li>`;
        $("painelExclusividades").innerHTML = exclusVencendo.length
            ? exclusVencendo.map(i => `<li>${h(i.codigo ? i.codigo + " · " : "")}${h(i.nome)} — até ${h(x.dataCurta(i.exclusividade_ate + "T12:00:00"))}</li>`).join("")
            : `<li class="muted-text">Nenhuma exclusividade vence nos próximos 30 dias.</li>`;
        ultimoCsv.push([ "Estoque", "Quantidade" ], [ "Disponíveis para venda", String(disponiveis.filter(i => i.para_venda).length) ], [ "Disponíveis para aluguel", String(disponiveis.filter(i => i.para_aluguel !== false).length) ],
            [ "Sem negociação aberta", String(semNegociacao.length) ], [ "Captações no período", String(captacoes.length) ], []);

        // ---------- demanda sem estoque
        const semEstoque = abertas.filter(n => !x.perfilVazio(n.perfil_busca)).filter(n => {
            const f = x.funil(n.funil_id);
            return !imoveis.some(i => { const r = x.compatibilidade(n.perfil_busca, f ? f.finalidade : "", i); return r && r.pct >= 75; });
        });
        const pedidosBairro = new Map(), pedidosTipo = new Map();
        semEstoque.forEach(n => {
            (n.perfil_busca.bairros || []).forEach(b => pedidosBairro.set(b, (pedidosBairro.get(b) || 0) + 1));
            if (n.perfil_busca.tipo) pedidosTipo.set(n.perfil_busca.tipo, (pedidosTipo.get(n.perfil_busca.tipo) || 0) + 1);
        });
        $("painelDemanda").innerHTML = semEstoque.length
            ? `<p class="muted-text">${semEstoque.length} cliente(s) em negociação procuram algo que a carteira não tem (nenhum imóvel com 75% ou mais de compatibilidade).</p>
               <div class="painel-duas"><div><h4>Bairros mais pedidos</h4>${barras([ ...pedidosBairro.entries() ].sort((a, b) => b[1] - a[1]).slice(0, 6), "#7c3aed") || "<p class=\"muted-text\">—</p>"}</div>
               <div><h4>Tipos mais pedidos</h4>${barras([ ...pedidosTipo.entries() ].sort((a, b) => b[1] - a[1]).slice(0, 6), "#d59a22") || "<p class=\"muted-text\">—</p>"}</div></div>
               <ul class="painel-lista">${semEstoque.slice(0, 8).map(n => { const c = x.clientes.get(n.cliente_id); const p = n.perfil_busca; return `<li><a href="#" data-neg="${h(n.id)}">${h(c ? c.nome : x.nomeDoNegocio(n))}</a> — ${h([ p.tipo, (p.bairros || []).join("/"), p.valor_max ? "até " + x.dinheiro(p.valor_max) : "", p.quartos_min ? p.quartos_min + "+ quartos" : "" ].filter(Boolean).join(", "))}</li>`; }).join("")}</ul>`
            : `<p class="muted-text">Toda a procura dos clientes em negociação tem imóvel compatível na carteira.</p>`;
        $("painelDemanda").querySelectorAll("[data-neg]").forEach(a => a.addEventListener("click", ev => { ev.preventDefault(); x.abrirNegociacao(a.dataset.neg); }));

        // ---------- indicações
        const indicados = [ ...x.clientes.values() ].filter(c => c.indicado_por && noPeriodo(c.created_at));
        const porIndicador = new Map();
        indicados.forEach(c => {
            const r = porIndicador.get(c.indicado_por) || { qtd: 0, fechados: 0 };
            r.qtd++;
            if ([ ...x.negs.values() ].some(n => n.cliente_id === c.id && n.situacao === "ganha")) r.fechados++;
            porIndicador.set(c.indicado_por, r);
        });
        const listaInd = [ ...porIndicador.entries() ].sort((a, b) => b[1].qtd - a[1].qtd || b[1].fechados - a[1].fechados).slice(0, 10);
        const nomeCli = id => { const c = x.clientes.get(id); return c ? c.nome : "Cliente"; };
        if ($("painelIndicacoes")) $("painelIndicacoes").innerHTML = indicados.length
            ? `<p class="muted-text">${indicados.length} cliente(s) novo(s) chegaram por indicação (${h(rotuloPeriodo(periodo).toLowerCase())}).</p>`
              + tabela([ "Quem indicou", "Indicações", "Viraram negócio" ], listaInd.map(([ id, r ]) => [ nomeCli(id), r.qtd, r.fechados ]))
            : `<p class="muted-text">Nenhum cliente marcado como indicação no período. No cadastro do cliente, escolha a origem "Indicação" e quem indicou.</p>`;
        ultimoCsv.push([ "Quem indicou", "Indicações", "Viraram negócio" ], ...listaInd.map(([ id, r ]) => [ nomeCli(id), String(r.qtd), String(r.fechados) ]), []);

        // ---------- parcerias (negócios que vieram de corretor de outra imobiliária ou autônomo)
        renderParcerias(x, todas, noPeriodo, periodo);

        // ---------- padrão dos clientes em negociação
        const porPadrao = { economico: [], medio: [], alto: [] };
        abertas.forEach(n => { const p = x.padraoDe(n); if (p) porPadrao[p].push(n); });
        const fx = x.faixas();
        $("painelPadraoBloco").innerHTML = Object.keys(porPadrao).map(p => `<div class="crm-resumo-item painel-padrao-${p}"><span>${h(x.PADROES[p])}</span><strong>${porPadrao[p].length}</strong><small>${porPadrao[p].length ? h(x.dinheiroCurto(porPadrao[p].reduce((s, n) => s + (Number(n.valor) || 0), 0))) + " em negociação" : ""}</small></div>`).join("")
            + `<p class="muted-text painel-nota">Faixas da carteira — venda: médio a partir de ${h(x.dinheiro(fx.venda && fx.venda.medio))}, alto a partir de ${h(x.dinheiro(fx.venda && fx.venda.alto))}; locação: médio a partir de ${h(x.dinheiro(fx.locacao && fx.locacao.medio))}, alto a partir de ${h(x.dinheiro(fx.locacao && fx.locacao.alto))}. ${ctx.central() ? "Altere em Configurações." : ""}</p>`;
        renderFinanceiro(x);
        estadoAtual = { desde, ate, rotulo: rotuloPeriodo(periodo), corretor: filtroCorretor, corretorNome: filtroCorretor ? x.corretorDe(filtroCorretor) : "", funil: filtroFunil };
        if (window.SKLMercado) { window.SKLMercado.render(); if (window.SKLMercado.aberto()) ultimoCsv.unshift(...window.SKLMercado.csv()); }
        $("painelAtualizado").textContent = `Atualizado às ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · ${rotuloPeriodo(periodo)}${filtroCorretor ? " · " + x.corretorDe(filtroCorretor) : ""}`;
    }

    // ---------- administração de aluguéis (dados do Financeiro, só para quem vê a carteira inteira)
    function renderFinanceiro(x) {
        let box = $("painelFinanceiro");
        const fin = window.SKLFinanceiro;
        const ve = x.ctx().central() && fin && fin.contratos && fin.contratos().length;
        if (!ve) { if (box) box.hidden = true; return; }
        if (!box) {
            box = document.createElement("article");
            box.id = "painelFinanceiro";
            box.className = "panel painel-bloco";
            $("painelKpis").insertAdjacentElement("afterend", box);
        }
        box.hidden = false;
        const hoje = new Date().toISOString().slice(0, 10);
        const cob = fin.cobrancas(), rep = fin.repasses(), ativos = fin.contratos().filter(c => c.status === "ativo");
        const umAno = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
        const vencidas = cob.filter(b => b.status !== "cancelada" && b.vencimento < hoje && b.vencimento >= umAno);
        const abertas = vencidas.filter(b => b.status === "aberta");
        const somar = (l, f) => l.reduce((s, i) => s + (Number(f(i)) || 0), 0);
        const inad = somar(vencidas, b => b.valor_total) ? Math.round(somar(abertas, b => b.valor_total) * 1000 / somar(vencidas, b => b.valor_total)) / 10 : 0;
        const meses = [];
        for (let k = 5; k >= 0; k--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - k); meses.push(d.toISOString().slice(0, 7)); }
        const recebido = meses.map(m => [ m, somar(cob.filter(b => b.status === "paga" && String(b.pago_em).startsWith(m)), b => b.valor_pago) ]);
        const receita = meses.map(m => [ m, somar(rep.filter(r => { const b = cob.find(c => c.id === r.cobranca_id); return b && String(b.pago_em).startsWith(m); }), r => Number(r.taxa_adm) + Number(r.intermediacao)) ]);
        const max = Math.max(1, ...recebido.map(r => r[1]));
        const nomeMes = m => new Date(m + "-15T12:00:00").toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
        box.innerHTML = `<h3>Administração de aluguéis</h3>
          <div class="crm-resumo painel-kpis">
            <div class="crm-resumo-item"><span>Contratos ativos</span><strong>${ativos.length}</strong><small>${h(x.dinheiroCurto(somar(ativos, c => c.valor_aluguel)))} por mês</small></div>
            <div class="crm-resumo-item"><span>Inadimplência (12 meses)</span><strong>${String(inad).replace(".", ",")}%</strong><small>${abertas.length} cobrança(s) vencida(s) em aberto</small></div>
            <div class="crm-resumo-item"><span>Recebido no mês</span><strong>${h(x.dinheiroCurto(recebido[5][1]))}</strong><small>aluguéis pagos</small></div>
            <div class="crm-resumo-item"><span>Receita da imobiliária</span><strong>${h(x.dinheiroCurto(receita[5][1]))}</strong><small>taxa de adm. + intermediação no mês</small></div>
            <div class="crm-resumo-item"><span>A repassar</span><strong>${h(x.dinheiroCurto(somar(rep.filter(r => r.status === "pendente"), r => r.valor_liquido)))}</strong><small>aos proprietários</small></div>
          </div>
          <h4>Recebido nos últimos 6 meses</h4>
          ${recebido.map(([ m, v ], i) => `<div class="painel-funil-linha"><span class="painel-funil-nome">${h(nomeMes(m))}</span>
            <span class="painel-barra"><i style="width:${pct(v, max)}%;background:#29ABE2"></i></span><strong>${h(x.dinheiroCurto(v))}</strong><small>receita ${h(x.dinheiroCurto(receita[i][1]))}</small></div>`).join("")}`;
        ultimoCsv.push([ "Mês", "Recebido", "Receita da imobiliária" ], ...recebido.map(([ m, v ], i) => [ m, v.toFixed(2).replace(".", ","), receita[i][1].toFixed(2).replace(".", ",") ]), []);
    }

    // Ranking de captação (só Central/admin/gestor): imóveis aprovados no período, agrupados por quem captou
    // (captador_id, ou quem cadastrou). Data da captação = aprovação, senão cadastro.
    function renderCaptacao(x, ctx, noPeriodo, filtroCorretor, periodo) {
        const bloco = $("painelCaptacaoBloco");
        bloco.hidden = !ctx.central() || !(window.SKLBi && window.SKLBi.abaRanking() === "captacao");
        if (!ctx.central()) return;
        const captador = i => i.captador_id || i.cadastrado_por || null;
        const aprovados = ctx.imoveis().filter(i => (i.aprovacao || "aprovado") === "aprovado");
        const semCaptador = aprovados.filter(i => !captador(i)).length;
        const pessoas = new Map();
        aprovados.filter(i => captador(i) && (periodo === "tudo" || noPeriodo(i.aprovado_em || i.cadastrado_em || i.created_at))).forEach(i => {
            const id = captador(i);
            if (!pessoas.has(id)) pessoas.set(id, { id, qtd: 0, venda: 0, aluguel: 0, disponiveis: 0, valorVenda: 0 });
            const p = pessoas.get(id);
            p.qtd++;
            if (i.para_venda) { p.venda++; p.valorVenda += Number(i.valor_venda) || 0; }
            if (i.para_aluguel !== false) p.aluguel++;
            if (i.status === "disponivel") p.disponiveis++;
        });
        const ranking = [ ...pessoas.values() ].sort((a, b) => b.qtd - a.qtd || b.valorVenda - a.valorVenda);
        ranking.forEach((p, i) => { p.pos = i + 1; });
        const busca = x.normal($("painelCaptacaoBusca").value || "").trim();
        const lista = ranking.filter(p => (!filtroCorretor || p.id === filtroCorretor) && (!busca || x.normal(x.corretorDe(p.id)).includes(busca)));
        const medalha = n => n === 1 ? "🥇" : n === 2 ? "🥈" : n === 3 ? "🥉" : n + "º";
        $("painelCaptacao").innerHTML = (ranking.length
            ? (lista.length ? tabela([ "Posição", "Corretor", "Captados", "Para venda", "Para aluguel", "Disponíveis hoje", "Valor de venda captado" ],
                lista.map(p => [ { html: `<span class="painel-captacao-pos">${medalha(p.pos)}</span>` },
                    { html: `<span class="crm-card-corretor">${ctx.fotoDoUsuario(p.id, 22)}<span>${h(x.corretorDe(p.id))}</span></span>` },
                    { html: `<strong>${p.qtd}</strong>` }, p.venda, p.aluguel, p.disponiveis, p.valorVenda ? x.dinheiro(p.valorVenda) : "—" ]))
                : `<p class="muted-text">Ninguém com esse nome no ranking do período.</p>`)
            : `<p class="muted-text">Nenhum imóvel captado em ${h(rotuloPeriodo(periodo))}.</p>`)
            + (semCaptador ? `<p class="muted-text painel-nota">⚠️ ${semCaptador} imóvel(is) aprovado(s) sem captador informado não entram no ranking. Abra o imóvel e use "Informar quem captou".</p>` : "");
        ultimoCsv.push([ "Ranking de captação", "Corretor", "Captados", "Para venda", "Para aluguel", "Disponíveis hoje", "Valor de venda captado" ],
            ...lista.map(p => [ p.pos + "º", x.corretorDe(p.id), String(p.qtd), String(p.venda), String(p.aluguel), String(p.disponiveis), p.valorVenda.toFixed(2).replace(".", ",") ]), []);
    }

    // Parcerias: por imobiliária e por corretor parceiro. Conta o negócio no período em que foi criado (novos), fechado (ganhos/perdidos)
    // e os que estão em andamento hoje. Valor ganho separado em vendas e aluguéis (somar os dois não faz sentido).
    function renderParcerias(x, todas, noPeriodo, periodo) {
        const box = $("painelParcerias");
        if (!box) return;
        const parceiros = x.parceiros || new Map();
        const comParc = todas.filter(n => n.parceiro_id);
        const fin = n => (x.funil(n.funil_id) || {}).finalidade;
        const SEM = "Sem imobiliária informada";
        const chaveImob = p => { const t = ((p && p.imobiliaria) || "").trim(); return t ? x.normal(t) : "__sem"; };
        const novo = () => ({ novos: 0, andamento: 0, ganhos: 0, perdidos: 0, venda: 0, aluguel: 0, corretores: new Set() });
        const porImob = new Map(), porParc = new Map(), nomeImob = new Map();
        comParc.forEach(n => {
            const p = parceiros.get(n.parceiro_id) || { id: n.parceiro_id, nome: "Parceiro", imobiliaria: "" };
            const ki = chaveImob(p);
            if (!nomeImob.has(ki)) nomeImob.set(ki, ki === "__sem" ? SEM : (p.imobiliaria || "").trim());
            [ [ porImob, ki ], [ porParc, n.parceiro_id ] ].forEach(([ mapa, k ]) => {
                if (!mapa.has(k)) mapa.set(k, novo());
                const r = mapa.get(k);
                r.corretores.add(n.parceiro_id);
                if (noPeriodo(n.created_at)) r.novos++;
                if (n.situacao === "aberta") r.andamento++;
                if (n.situacao === "ganha" && noPeriodo(n.fechado_em)) {
                    r.ganhos++;
                    if (fin(n) === "venda") r.venda += Number(n.valor) || 0; else if (fin(n) === "locacao") r.aluguel += Number(n.valor) || 0;
                }
                if (n.situacao === "perdida" && noPeriodo(n.fechado_em)) r.perdidos++;
            });
        });
        const ativo = r => r.novos || r.andamento || r.ganhos || r.perdidos;
        const ordem = (a, b) => b[1].ganhos - a[1].ganhos || (b[1].venda + b[1].aluguel) - (a[1].venda + a[1].aluguel) || b[1].novos - a[1].novos || b[1].andamento - a[1].andamento;
        const imobs = [ ...porImob.entries() ].filter(([ , r ]) => ativo(r)).sort(ordem);
        const parcs = [ ...porParc.entries() ].filter(([ , r ]) => ativo(r)).sort(ordem);
        const conv = r => r.ganhos + r.perdidos ? pct(r.ganhos, r.ganhos + r.perdidos) + "%" : "—";
        const din = v => v ? x.dinheiroCurto(v) : "—";
        const ganhosTotal = todas.filter(n => n.situacao === "ganha" && noPeriodo(n.fechado_em)).length;
        const ganhosParc = comParc.filter(n => n.situacao === "ganha" && noPeriodo(n.fechado_em)).length;
        const novosTotal = todas.filter(n => noPeriodo(n.created_at)).length;
        const novosParc = comParc.filter(n => noPeriodo(n.created_at)).length;
        const semCliente = todas.filter(n => !n.cliente_id && n.situacao === "aberta").length;
        const medalha = i => i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : (i + 1) + "º";
        const cab = [ "", "Negócios novos", "Em andamento", "Fechados", "Perdidos", "Conversão", "Vendas fechadas", "Aluguéis fechados" ];
        const linha = r => [ r.novos, r.andamento, { html: `<strong>${r.ganhos}</strong>` }, r.perdidos, conv(r), din(r.venda), din(r.aluguel) ];
        if (!imobs.length) {
            box.innerHTML = `<p class="muted-text">Nenhum negócio com corretor parceiro em ${h(rotuloPeriodo(periodo).toLowerCase())}. No negócio, use "Origem: veio de corretor parceiro?" para marcar quando o cliente veio de outra imobiliária ou de um autônomo.</p>`;
            return;
        }
        box.innerHTML = `<div class="crm-resumo painel-parc-resumo">
              <div class="crm-resumo-item"><span>Negócios novos com parceiro</span><strong>${novosParc}</strong><small>${novosTotal ? pct(novosParc, novosTotal) + "% dos negócios novos" : ""}</small></div>
              <div class="crm-resumo-item"><span>Fechados com parceiro</span><strong>${ganhosParc}</strong><small>${ganhosTotal ? pct(ganhosParc, ganhosTotal) + "% dos fechados" : ""}</small></div>
              <div class="crm-resumo-item"><span>Imobiliárias parceiras</span><strong>${imobs.filter(([ k ]) => k !== "__sem").length}</strong><small>${parcs.length} ${parcs.length === 1 ? "corretor parceiro" : "corretores parceiros"}</small></div>
            </div>
            <h4>Por imobiliária</h4>
            ${tabela([ "Imobiliária" ].concat(cab.slice(1)), imobs.map(([ k, r ], i) => [ { html: `<span class="painel-captacao-pos">${medalha(i)}</span> <strong>${h(nomeImob.get(k))}</strong><br><small class="muted-text">${r.corretores.size} ${r.corretores.size === 1 ? "corretor" : "corretores"}</small>` } ].concat(linha(r))))}
            <h4>Por corretor parceiro</h4>
            ${tabela([ "Corretor parceiro" ].concat(cab.slice(1)), parcs.map(([ id, r ]) => { const p = parceiros.get(id) || {}; return [ { html: `<strong>${h(p.nome || "Parceiro")}</strong>${p.imobiliaria ? `<br><small class="muted-text">${h(p.imobiliaria)}</small>` : ""}` } ].concat(linha(r)); }))}
            <p class="muted-text painel-nota">"Novos" = criados no período; "Fechados" e "Perdidos" = encerrados no período; "Em andamento" = abertos hoje.${semCliente ? ` · ${semCliente} negócio(s) em andamento ainda sem cliente atribuído.` : ""}</p>`;
        ultimoCsv.push([ "Parcerias — imobiliária" ].concat(cab.slice(1)), ...imobs.map(([ k, r ]) => [ nomeImob.get(k), String(r.novos), String(r.andamento), String(r.ganhos), String(r.perdidos), conv(r),
            r.venda.toFixed(2).replace(".", ","), r.aluguel.toFixed(2).replace(".", ",") ]), []);
        ultimoCsv.push([ "Parcerias — corretor parceiro", "Imobiliária" ].concat(cab.slice(1)), ...parcs.map(([ id, r ]) => { const p = parceiros.get(id) || {}; return [ p.nome || "Parceiro", p.imobiliaria || "",
            String(r.novos), String(r.andamento), String(r.ganhos), String(r.perdidos), conv(r), r.venda.toFixed(2).replace(".", ","), r.aluguel.toFixed(2).replace(".", ",") ]; }), []);
    }

    function tabela(cabecalho, linhas) {
        if (!linhas.length) return `<p class="muted-text">Sem dados no período.</p>`;
        const cel = v => v && typeof v === "object" && "html" in v ? v.html : h(v);
        return `<div class="painel-tabela"><table><thead><tr>${cabecalho.map(c => `<th>${h(c)}</th>`).join("")}</tr></thead>
          <tbody>${linhas.map(l => `<tr>${l.map(v => `<td>${cel(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    function barras(pares, cor) {
        if (!pares.length) return "";
        const max = Math.max(1, ...pares.map(([ , v ]) => v));
        return pares.map(([ nome, v ]) => `<div class="painel-funil-linha"><span class="painel-funil-nome">${h(nome)}</span>
            <span class="painel-barra"><i style="width:${pct(v, max)}%;background:${cor}"></i></span><strong>${v}</strong><small></small></div>`).join("");
    }

    // Imprimir / PDF: relatório próprio com a marca da imobiliária (logo e nome do cliente, cores do app), A4 deitado,
    // montado a partir dos quadros já desenhados na tela (sem botões, filtros nem o formato de celular).
    function logoDocumento() {
        return new Promise(ok => {
            const tenta = (lista) => {
                if (!lista.length) return ok("");
                const i = new Image();
                i.onload = () => ok(lista[0]);
                i.onerror = () => tenta(lista.slice(1));
                i.src = lista[0];
            };
            tenta([ "logo-documentos.png", "logo-fundo-claro.png", "logo.png" ]);
        });
    }
    function textoDoSelect(id) { const s = $(id); if (!s || !s.value) return ""; const o = s.options[s.selectedIndex]; return o ? o.textContent.trim() : ""; }
    async function imprimir() {
        const x = I();
        const pagina = $("page-indicadores");
        if (!pagina) return;
        const copia = pagina.cloneNode(true);
        copia.removeAttribute("id");
        copia.querySelectorAll("[id]").forEach(e => e.removeAttribute("id"));
        copia.querySelectorAll(".mk-faixa").forEach(b => { const d = document.createElement("div"); d.className = b.className; d.innerHTML = b.innerHTML; b.replaceWith(d); });
        // fora do relatório: filtros, botões, campos e o que está escondido
        copia.querySelectorAll(".painel-filtros, .painel-fatias, .fatias, [hidden], button, select, input, textarea, .mk-filtro, .mk-nota, script").forEach(e => {
            if (e.classList && e.classList.contains("mk-chaves")) return;
            e.remove();
        });
        // Mercado: troca os botões escolhidos por uma linha de texto
        const mkOrig = $("painelMercado");
        const mkCopia = copia.querySelector(".painel-mercado");
        if (mkCopia && mkOrig && !mkOrig.hidden) {
            const escolhas = [ ...mkOrig.querySelectorAll(".segmentado button.ativo, .mk-chip.ativo") ].map(b => b.textContent.trim()).filter(t => t && t !== "Todas");
            const mn = mkOrig.querySelector("#mkMin"), mx = mkOrig.querySelector("#mkMax");
            const faixa = (mn && mn.value) || (mx && mx.value) ? `faixa ${mn && mn.value ? "de R$ " + mn.value : ""}${mx && mx.value ? " até R$ " + mx.value : ""}` : "";
            const ch = mkCopia.querySelector(".mk-chaves");
            if (ch) ch.outerHTML = `<p class="ind-escolha">${h([ ...escolhas, faixa ].filter(Boolean).join(" · "))}</p>`;
        } else if (mkCopia) mkCopia.remove();
        copia.querySelectorAll(".mk-chaves").forEach(e => e.remove());
        // tabelas: formato normal (o app as transforma em cartões no celular)
        copia.querySelectorAll("table").forEach(t => t.classList.remove("cartoes-celular"));
        copia.querySelectorAll(".panel, .painel-bloco").forEach(p => { if (!p.textContent.trim() || (p.children.length === 1 && p.querySelector("h3"))) p.remove(); });

        const marca = window.SKL_MARCA || {};
        const nome = marca.nome || (x && x.ctx() && x.ctx().carteiraNome ? x.ctx().carteiraNome() : "") || "Imobiliária";
        const filtros = [
            (estadoAtual && estadoAtual.rotulo) || textoDoSelect("painelPeriodo"),
            textoDoSelect("painelFunil"), estadoAtual && estadoAtual.corretorNome ? "Corretor: " + estadoAtual.corretorNome : "", textoDoSelect("painelPadrao")
        ].filter(Boolean);
        const agora = new Date();
        const emitido = agora.toLocaleDateString("pt-BR") + " às " + agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
        const logo = await logoDocumento();
        const css = (v, p) => ((window.SKLTema ? SKLTema.corOriginal(v) : getComputedStyle(document.documentElement).getPropertyValue(v)) || "").trim() || p;
        const cor1 = css("--navy", "#0a2a4a"), cor2 = css("--gold", "#c9962c");
        const esc = t => String(t).replace(/["\\]/g, "");

        let caixa = $("indImpressao");
        if (!caixa) {
            caixa = document.createElement("div");
            caixa.id = "indImpressao"; caixa.className = "ind-impressao"; caixa.hidden = true;
            caixa.innerHTML = `<div class="ind-imp-barra"><button type="button" class="primary-button" data-ind-imp="imprimir">Imprimir / salvar PDF</button>
                <button type="button" class="secondary-button" data-ind-imp="fechar">Fechar</button></div><div class="ind-imp-conteudo"></div>`;
            document.body.appendChild(caixa);
            caixa.querySelector('[data-ind-imp="fechar"]').addEventListener("click", fecharImpressao);
            caixa.querySelector('[data-ind-imp="imprimir"]').addEventListener("click", () => {
                if (window.NativeBridge && typeof window.NativeBridge.printPage === "function") window.NativeBridge.printPage();
                else window.print();
            });
        }
        caixa.querySelector(".ind-imp-conteudo").innerHTML = `
          <style>@page indicadores{size:A4 landscape;margin:11mm 11mm 13mm;
            @bottom-left{content:"${esc(nome)} · Relatório de indicadores · emitido em ${esc(emitido)}";font:8pt Arial,sans-serif;color:#6b7c85}
            @bottom-right{content:"página " counter(page) " de " counter(pages);font:8pt Arial,sans-serif;color:#6b7c85}}</style>
          <div class="ind-doc" style="--ind-c1:${h(cor1)};--ind-c2:${h(cor2)}">
            <header class="ind-cab">
              ${logo ? `<img src="${h(logo)}" alt="" class="ind-logo" />` : ""}
              <div class="ind-cab-txt"><span class="ind-sobre">${h(nome)}</span><h1>Relatório de indicadores</h1>
                <p>${h(filtros.join(" · "))}</p></div>
              <div class="ind-cab-data"><span>Emitido em</span><strong>${h(emitido)}</strong></div>
            </header>
            <div class="ind-faixa"></div>
            <div class="ind-corpo">${copia.innerHTML}</div>
          </div>`;
        document.querySelectorAll("dialog[open]").forEach(d => d.close());
        caixa.hidden = false;
        document.body.classList.add("ind-imprimindo");
        window.scrollTo(0, 0);
    }
    function fecharImpressao() {
        const caixa = $("indImpressao");
        if (caixa) caixa.hidden = true;
        document.body.classList.remove("ind-imprimindo");
    }
    function exportarCsv() {
        const esc = v => { const s = String(v == null ? "" : v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
        const texto = "﻿" + ultimoCsv.map(l => l.map(esc).join(";")).join("\r\n");
        const nome = `indicadores_${new Date().toISOString().slice(0, 10)}.csv`;
        if (window.NativeBridge && typeof window.NativeBridge.saveTextFile === "function") {
            window.NativeBridge.saveTextFile(btoa(unescape(encodeURIComponent(texto))), nome, "text/csv");
            return;
        }
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([ texto ], { type: "text/csv;charset=utf-8" }));
        a.download = nome;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }

    window.SKLCRMPainel = { render, invalidar: () => { atividadesDesde = null; }, estado: () => estadoAtual };
})();
