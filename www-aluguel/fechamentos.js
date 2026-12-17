// 17/12/2026 (Cerrado): "fechamento informado" pelo corretor × lançamento da Central.
// O corretor marca o negócio como fechado → isso NÃO entra no montante (Painel, metas, ranking, Resultado, Mercado)
// e quem gere o financeiro recebe aviso para lançar: criar o contrato a partir do fechamento, ligar a um contrato
// já lançado (conta o contrato), lançar sem contrato ou devolver ao corretor. Mesma regra do banco
// (_neg_no_montante / _contrato_conta). Função "fechamento_central" em Configurações → Funções (sem chave = ligada).
(function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const h = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const din = v => v == null || v === "" ? "—" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    const dataBr = d => d ? new Date(String(d).length === 10 ? d + "T12:00:00" : d).toLocaleDateString("pt-BR") : "—";

    const F = () => window.SKLFinanceiro || null;
    const C = () => (window.SKLCRM && window.SKLCRM.interno) || null;
    const ctx = () => (F() && F().ctx ? F().ctx() : null);
    function ativa() { return !window.SKLFuncoes || !window.SKLFuncoes.ativa || window.SKLFuncoes.ativa("fechamento_central"); }
    const importado = n => !!(n && (n.importacao_ref || n.importacao));
    const finDe = n => { const c = C(); return c && n ? (c.funil(n.funil_id) || {}).finalidade : null; };
    function contratosDe(negId) {
        const f = F(); if (!f) return [];
        return [ ...(f.contratos ? f.contratos() : []).map(c => ({ ...c, _tipo: "locacao" })), ...(f.vendas ? f.vendas() : []).map(c => ({ ...c, _tipo: "venda" })) ]
            .filter(c => c.negociacao_id === negId && c.status !== "cancelado");
    }
    // o negócio fechado entra no montante?
    function conta(n) {
        if (!n || n.situacao !== "ganha") return false;
        if (!ativa() || importado(n)) return true;
        return !!n.fechamento_lancado_em && !contratosDe(n.id).length;
    }
    // o contrato entra no montante? (sem negócio: sempre; ligado: conta o contrato, menos se o negócio é do histórico importado)
    function contratoConta(c) {
        if (!c || !c.negociacao_id) return true;
        if (!ativa()) return false;
        const n = C() && C().negs instanceof Map ? C().negs.get(c.negociacao_id) : null;
        return !(n && importado(n));
    }
    // aguardando a Central lançar
    function pendente(n) {
        if (!n || n.situacao !== "ganha" || importado(n)) return false;
        if (![ "venda", "locacao" ].includes(finDe(n))) return false;
        if (contratosDe(n.id).length) return false;
        return ativa() ? !n.fechamento_lancado_em : true;
    }
    function pendentes() {
        const c = C(); if (!c || !(c.negs instanceof Map)) return [];
        return [ ...c.negs.values() ].filter(pendente).sort((a, b) => String(b.fechado_em || "").localeCompare(String(a.fechado_em || "")));
    }
    function textoSituacao(n) {
        if (!ativa() || !n || n.situacao !== "ganha" || importado(n)) return "";
        if (contratosDe(n.id).length || n.fechamento_lancado_em) return " ✅ Lançado no Financeiro pela Central.";
        return " ⏳ Aguardando a Central lançar no Financeiro (ainda não entra nos números da imobiliária).";
    }

    // ------------------------------------------------------------------ nomes
    const nomeCorretor = id => { const x = ctx(); const u = x && (x.equipe() || []).find(p => p.id === id); return u ? u.display_name : "—"; };
    const nomeCliente = id => { const f = F(); const c = f && f.cliente ? f.cliente(id) : null; return c ? (c.apelido || c.nome) : ""; };
    const imovelDe = id => { const x = ctx(); return x && id ? (x.imoveis() || []).find(i => i.id === id) || null : null; };
    const nomeImovel = i => i ? [ i.codigo, i.nome ].filter(Boolean).join(" · ") : "";
    function titulo(n) {
        const fin = finDe(n) === "venda" ? "Venda" : "Locação";
        return [ fin, nomeCliente(n.cliente_id) || n.titulo || "", nomeImovel(imovelDe(n.construcao_id)) ].filter(Boolean).join(" · ");
    }

    // ------------------------------------------------------------------ janela "Lançar fechamento"
    let dlg = null, atual = null;
    function montar() {
        if (dlg) return;
        dlg = document.createElement("dialog");
        dlg.id = "fechDialog"; dlg.className = "crm-dialog";
        dlg.innerHTML = `<form method="dialog" class="dialog-card fech-card">
          <button class="dialog-close" type="button" data-fech-fechar>×</button>
          <span class="eyebrow">FECHAMENTO INFORMADO PELO CORRETOR</span>
          <h2 id="fechTitulo">Lançar fechamento</h2>
          <div id="fechInfo" class="fech-info"></div>
          <p class="muted-text fech-explica">Este fechamento <strong>ainda não entra</strong> no Painel, nas metas, no ranking nem no Resultado. Escolha como lançar — assim cada negócio conta uma vez só.</p>
          <div id="fechOpcoes" class="fech-opcoes">
            <button type="button" class="fech-op" data-fech-op="contrato"><b>📄 Lançar o contrato</b><small>Abre o contrato já preenchido com este fechamento. Ao salvar, passa a contar (pelos valores do contrato).</small></button>
            <button type="button" class="fech-op" data-fech-op="ligar"><b>🔗 Já lancei o contrato: ligar</b><small>Escolha o contrato que já está no Financeiro. Conta o contrato; o fechamento do corretor deixa de ser contado à parte.</small></button>
            <button type="button" class="fech-op" data-fech-op="sem"><b>✓ Lançar sem contrato</b><small>Para negócio que não terá contrato no sistema: conta o próprio fechamento (valor e corretor informados).</small></button>
            <button type="button" class="fech-op fech-op-dev" data-fech-op="devolver"><b>↩️ Não fechou: devolver ao corretor</b><small>O negócio volta para "em andamento" e o corretor recebe o aviso com o motivo.</small></button>
          </div>
          <div id="fechLigar" class="fech-passo" hidden>
            <label>Contrato que já está no Financeiro<select id="fechContrato"></select></label>
            <p class="muted-text" id="fechLigarDica"></p>
            <div class="dialog-actions"><button type="button" class="secondary-button" data-fech-voltar>Voltar</button><button type="button" class="primary-button" id="fechLigarOk">Ligar ao contrato</button></div>
          </div>
          <div id="fechSem" class="fech-passo" hidden>
            <p>O fechamento passa a contar no Painel, nas metas e no Resultado com o valor de <strong id="fechSemValor"></strong> para <strong id="fechSemCorretor"></strong>.</p>
            <div class="dialog-actions"><button type="button" class="secondary-button" data-fech-voltar>Voltar</button><button type="button" class="primary-button" id="fechSemOk">Lançar sem contrato</button></div>
          </div>
          <div id="fechDev" class="fech-passo" hidden>
            <label>Motivo (o corretor recebe este texto)<textarea id="fechMotivo" rows="3" maxlength="400" placeholder="Ex.: o cliente ainda não assinou; ficou de formalizar a proposta."></textarea></label>
            <div class="dialog-actions"><button type="button" class="secondary-button" data-fech-voltar>Voltar</button><button type="button" class="danger-button" id="fechDevOk">Devolver ao corretor</button></div>
          </div>
          <p id="fechLancado" class="aprovacao-banner crm-ganha" hidden></p>
        </form>`;
        document.body.appendChild(dlg);
        dlg.querySelector("[data-fech-fechar]").addEventListener("click", () => dlg.close());
        dlg.querySelectorAll("[data-fech-voltar]").forEach(b => b.addEventListener("click", () => passo(null)));
        dlg.querySelectorAll("[data-fech-op]").forEach(b => b.addEventListener("click", () => escolher(b.dataset.fechOp)));
        $("fechLigarOk").addEventListener("click", ligar);
        $("fechSemOk").addEventListener("click", lancarSem);
        $("fechDevOk").addEventListener("click", devolver);
        $("fechContrato").addEventListener("change", dicaLigar);
    }
    function passo(qual) {
        $("fechOpcoes").hidden = !!qual;
        $("fechLigar").hidden = qual !== "ligar"; $("fechSem").hidden = qual !== "sem"; $("fechDev").hidden = qual !== "devolver";
    }
    function abrir(id) {
        const c = C(); const n = c && c.negs instanceof Map ? c.negs.get(id) : null;
        if (!n) { if (window.SKLCRM) window.SKLCRM.abrirNegociacao(id); return; }
        const x = ctx();
        if (!x || !x.podeGerir()) { if (window.SKLCRM) window.SKLCRM.abrirNegociacao(id); return; }
        montar();
        atual = n;
        $("fechTitulo").textContent = titulo(n);
        $("fechInfo").innerHTML = `<dl>
            <div><dt>Corretor</dt><dd>${h(nomeCorretor(n.corretor_id))}</dd></div>
            <div><dt>Valor informado</dt><dd>${h(din(n.valor))}${finDe(n) === "locacao" ? " /mês" : ""}</dd></div>
            <div><dt>Fechado em</dt><dd>${h(dataBr(n.fechado_em))}</dd></div>
            ${n.titulo ? `<div class="fech-info-largo"><dt>Resumo</dt><dd>${h(n.titulo)}</dd></div>` : ""}
          </dl><button type="button" class="text-button" data-fech-neg>Abrir o negócio</button>`;
        $("fechInfo").querySelector("[data-fech-neg]").addEventListener("click", () => { dlg.close(); window.SKLCRM.abrirNegociacao(n.id); });
        const lig = contratosDe(n.id);
        const ja = lig.length || n.fechamento_lancado_em;
        $("fechLancado").hidden = !ja;
        $("fechLancado").textContent = lig.length ? `Lançado: ligado ao contrato nº ${lig[0].numero}.` : ja ? `Lançado no Financeiro em ${dataBr(n.fechamento_lancado_em)} (sem contrato).` : "";
        dlg.querySelector(".fech-explica").hidden = !!ja;
        passo(null);
        $("fechOpcoes").hidden = !!ja;
        if (!dlg.open) dlg.showModal();
    }
    function escolher(op) {
        const n = atual; if (!n) return;
        if (op === "contrato") { dlg.close(); const f = F(); if (f && f.criarDaNegociacao) f.criarDaNegociacao(n.id); return; }
        if (op === "ligar") {
            const f = F(), fin = finDe(n);
            const lista = (fin === "venda" ? f.vendas() : f.contratos()).filter(c => !c.negociacao_id && c.status !== "cancelado");
            const parecido = c => (n.construcao_id && c.construcao_id === n.construcao_id ? 2 : 0) + (Number(n.valor) && Number(fin === "venda" ? c.valor_venda : c.valor_aluguel) === Number(n.valor) ? 1 : 0);
            lista.sort((a, b) => parecido(b) - parecido(a) || Number(b.numero) - Number(a.numero));
            const nomeC = c => fin === "venda" ? (f.cliente(c.comprador_id) || {}).nome || c.comprador_nome || "" : (f.cliente(c.inquilino_id) || {}).nome || c.inquilino_nome || "";
            const im = c => nomeImovel(imovelDe(c.construcao_id)) || (c.imovel_avulso && c.imovel_avulso.descricao) || "";
            $("fechContrato").innerHTML = lista.length
                ? `<option value="">Escolha o contrato…</option>` + lista.map(c => `<option value="${h(c.id)}">${parecido(c) ? "★ " : ""}Nº ${h(c.numero)} · ${h(im(c))} · ${h(nomeC(c))} · ${h(din(fin === "venda" ? c.valor_venda : c.valor_aluguel))} · ${h(dataBr(fin === "venda" ? c.data_contrato : c.inicio))}</option>`).join("")
                : `<option value="">Nenhum contrato de ${fin === "venda" ? "compra e venda" : "locação"} sem ligação</option>`;
            dicaLigar();
            return passo("ligar");
        }
        if (op === "sem") { $("fechSemValor").textContent = din(n.valor); $("fechSemCorretor").textContent = nomeCorretor(n.corretor_id); return passo("sem"); }
        if (op === "devolver") { $("fechMotivo").value = ""; passo("devolver"); return $("fechMotivo").focus(); }
    }
    function dicaLigar() {
        $("fechLigarDica").textContent = $("fechContrato").value
            ? "★ = mesmo imóvel ou mesmo valor. Depois de ligar, o Painel e as metas contam só o contrato (valor, corretor e comissão do contrato)."
            : "Os contratos com ★ são do mesmo imóvel ou do mesmo valor deste fechamento.";
        $("fechLigarOk").disabled = !$("fechContrato").value;
    }
    async function rpc(nome, args, ok) {
        const x = ctx(); if (!x) return;
        dlg.querySelectorAll("button").forEach(b => { b.disabled = true; });
        const { error } = await x.sb.rpc(nome, args);
        dlg.querySelectorAll("button").forEach(b => { b.disabled = false; });
        if (error) return x.toast(x.traduzErro ? x.traduzErro(error) : error.message, "error");
        x.toast(ok);
        dlg.close();
        await atualizar();
    }
    function ligar() {
        const n = atual, v = $("fechContrato").value; if (!n || !v) return;
        rpc("crm_fechamento_ligar_contrato", { p_neg: n.id, p_tipo: finDe(n), p_contrato: v }, "Fechamento ligado ao contrato.");
    }
    function lancarSem() { const n = atual; if (n) rpc("crm_fechamento_lancar", { p_neg: n.id }, "Fechamento lançado no Financeiro."); }
    function devolver() {
        const n = atual, m = $("fechMotivo").value.trim();
        if (!m) { const x = ctx(); if (x) x.toast("Escreva o motivo para o corretor.", "error"); return $("fechMotivo").focus(); }
        rpc("crm_fechamento_devolver", { p_neg: n.id, p_motivo: m }, "Fechamento devolvido ao corretor.");
    }
    async function atualizar() {
        try { if (window.SKLCRM && window.SKLCRM.recarregar) window.SKLCRM.recarregar(); } catch (e) { /* segue */ }
        try { if (F() && F().recarregar) await F().recarregar(); } catch (e) { /* segue */ }
        try { if (window.SKLPainel && window.SKLPainel.recarregar) window.SKLPainel.recarregar(); } catch (e) { /* segue */ }
    }

    // ------------------------------------------------------------------ dentro do negócio (bloco do contrato, só quem gere o financeiro)
    function faixaNegocio(n) {
        if (!ativa() || !n || n.situacao !== "ganha" || importado(n)) return "";
        const x = ctx(); if (!x || !x.podeGerir()) return "";
        if (contratosDe(n.id).length) return "";
        if (n.fechamento_lancado_em) return `<p class="fech-faixa fech-faixa-ok">✅ Lançado no Financeiro sem contrato em ${h(dataBr(n.fechamento_lancado_em))}.</p>`;
        return `<p class="fech-faixa">⏳ Fechamento informado pelo corretor: ainda não entra nos números. <button type="button" class="text-button" data-fech-abrir>Outras opções (ligar a um contrato já lançado, lançar sem contrato, devolver)</button></p>`;
    }
    function ligarFaixa(box, n) {
        const b = box && box.querySelector("[data-fech-abrir]");
        if (b) b.addEventListener("click", () => abrir(n.id));
    }

    // ------------------------------------------------------------------ "+ Novo contrato": de qual fechamento é?
    function noNovoContrato(novo) {
        const tipoBox = $("finCtTipoBox"); if (!tipoBox) return;
        let box = $("fechNovoBox");
        if (!box) {
            box = document.createElement("div");
            box.id = "fechNovoBox"; box.className = "fech-novo";
            box.innerHTML = `<label>Este contrato é de um fechamento informado por corretor?<select id="fechNovoSel"></select></label>
              <small class="muted-text">Escolhendo o fechamento, o contrato já vem preenchido e fica ligado a ele (não conta duas vezes).</small>`;
            tipoBox.parentNode.insertBefore(box, tipoBox);
            $("fechNovoSel").addEventListener("change", () => {
                const id = $("fechNovoSel").value; if (!id) return;
                const d = $("finContratoDialog"); if (d && d.open) d.close();
                const f = F(); if (f && f.criarDaNegociacao) f.criarDaNegociacao(id);
            });
        }
        const lista = novo && ativa() ? pendentes() : [];
        box.hidden = !lista.length;
        $("fechNovoSel").innerHTML = `<option value="">Não — contrato avulso</option>` + lista.map(n =>
            `<option value="${h(n.id)}">${h(titulo(n))} · ${h(din(n.valor))} · ${h(nomeCorretor(n.corretor_id))} · ${h(dataBr(n.fechado_em))}</option>`).join("");
    }

    window.SKLFechamentos = { ativa, conta, contratoConta, pendente, pendentes, textoSituacao, abrir, faixaNegocio, ligarFaixa, noNovoContrato, titulo, nomeCorretor };
})();
