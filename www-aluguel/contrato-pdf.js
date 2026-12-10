// 10/12/2026 (Cerrado): contrato em PDF com campos de assinatura — venda e locação.
// • Botão "📄 Contrato em PDF" dentro do contrato (Financeiro → Contratos). Antes de gerar, a pessoa escolhe quem assina:
//   imobiliária, proprietário/vendedor, inquilino/comprador, testemunhas em branco e, com "+ Assinatura do corretor", cada corretor
//   como testemunha, para dar ciência da comissão dele (o valor aparece numa cláusula) ou os dois.
// • Compra e venda: texto montado com o que está no sistema (modelo SKL de referência, a imobiliária revisa com o jurídico; quando a
//   Cerrado mandar o modelo dela, ele vira o padrão aqui). Locação: o modelo de contrato de locação da imobiliária (Configurações →
//   Modelos de documentos) ou o modelo SKL, com o bloco de assinaturas escolhido.
// • "Pasta do contrato": só no programa Windows (Central_PC_Cerrado expõe window.SKLDesktop) — guarda o caminho da pasta no
//   computador e abre com um toque. No link e nos apps esse campo não aparece.
(function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const h = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const dinheiro = v => "R$ " + Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const dataBr = d => d ? new Date(String(d).slice(0, 10) + "T12:00:00").toLocaleDateString("pt-BR") : "____/____/______";
    const numBr = v => Number(v || 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
    const LINHA = "______________________________________________";
    const PAPEIS = [ [ "testemunha", "Testemunha" ], [ "comissao", "Ciência da comissão" ], [ "ambos", "Testemunha e ciência da comissão" ] ];
    let ctx = null, atual = null;

    function iniciar(contexto) { ctx = contexto; }
    const desktop = () => window.SKLDesktop && typeof window.SKLDesktop.abrirPasta === "function";
    const podeGerir = () => ctx && (ctx.podeGerir ? ctx.podeGerir() : ctx.veTudo());

    // ------------------------------------------------------------------ dentro do contrato
    function aoAbrirContrato(c) {
        atual = c;
        if (!ctx) return;
        let box = $("ctPdfBox");
        if (!box) {
            const ancora = $("finCtAcoes");
            if (!ancora) return;
            box = document.createElement("div");
            box.id = "ctPdfBox"; box.className = "ct-pdf-box";
            ancora.parentNode.insertBefore(box, ancora);
        }
        box.hidden = !c;
        // locação: o botão antigo de "Gerar contrato (PDF)" dos documentos passa a abrir esta janela
        const antigo = $("docGerarContrato");
        if (antigo) antigo.hidden = true;
        if (!c) { box.innerHTML = ""; return; }
        box.innerHTML = `<div class="ct-pdf-acoes"><button type="button" class="primary-button" id="ctPdfGerar">📄 Contrato em PDF</button>
            <small class="muted-text">Escolha quem assina (imobiliária, ${c._tipo === "venda" ? "vendedor, comprador" : "proprietário, inquilino"} e corretores) antes de gerar.</small></div>
          ${desktop() ? `<div class="ct-pasta"><span class="crm-rotulo">📁 Pasta do contrato neste computador</span>
            <div class="ct-pasta-linha"><input id="ctPastaCaminho" value="${h(c.pasta || "")}" placeholder="Ex.: C:\\Contratos\\${c._tipo === "venda" ? "Venda" : "Locacao"} ${h(c.numero)}" ${podeGerir() ? "" : "readonly"} />
              ${podeGerir() ? `<button type="button" class="secondary-button fin-mini" id="ctPastaEscolher">Escolher…</button>` : ""}
              <button type="button" class="secondary-button fin-mini" id="ctPastaAbrir">📂 Abrir</button></div>
            <small class="muted-text">Guarda o caminho da pasta onde ficam os arquivos deste contrato (PDF assinado, documentos). Só funciona no programa Windows.</small></div>` : ""}`;
        $("ctPdfGerar").addEventListener("click", () => abrirOpcoes(c));
        if (desktop()) {
            const inp = $("ctPastaCaminho");
            const salvar = async () => {
                const v = inp.value.trim();
                if (v === (atual.pasta || "")) return;
                const { error } = await ctx.sb.rpc("contrato_definir_pasta", { p_tipo: c._tipo === "venda" ? "venda" : "locacao", p_contrato: c.id, p_pasta: v || null });
                if (error) { ctx.toast(ctx.traduzErro(error.message)); return; }
                atual.pasta = v; c.pasta = v;
                const lista = c._tipo === "venda" ? window.SKLFinanceiro.vendas() : window.SKLFinanceiro.contratos();
                const orig = (lista || []).find(x => x.id === c.id); if (orig) orig.pasta = v;
                ctx.toast("Pasta guardada.");
            };
            if (podeGerir()) inp.addEventListener("change", salvar);
            const esc = $("ctPastaEscolher");
            if (esc) esc.addEventListener("click", async () => {
                try { const p = await window.SKLDesktop.escolherPasta(inp.value || ""); if (p) { inp.value = p; salvar(); } } catch (e) { ctx.toast("Não foi possível escolher a pasta."); }
            });
            $("ctPastaAbrir").addEventListener("click", async () => {
                const p = inp.value.trim();
                if (!p) { ctx.toast("Informe ou escolha a pasta primeiro."); return; }
                const r = await window.SKLDesktop.abrirPasta(p).catch(() => "erro");
                if (r) ctx.toast(r === "nao_existe" ? "Essa pasta não existe neste computador." : "Não foi possível abrir a pasta.");
            });
        }
    }

    // ------------------------------------------------------------------ escolher quem assina
    function abrirOpcoes(c) {
        const venda = c._tipo === "venda";
        const equipe = ctx.equipe() || [];
        const daCasa = [ c.corretor_id, ...(c.participantes || []).filter(p => p.tipo === "corretor").map(p => p.usuario_id) ].filter(Boolean);
        const corretores = [];
        daCasa.forEach(id => { if (!corretores.includes(id)) corretores.push(id); });
        let d = $("ctPdfDialog");
        if (!d) { d = document.createElement("dialog"); d.id = "ctPdfDialog"; d.className = "ct-pdf-dialog"; document.body.appendChild(d); }
        d.innerHTML = `<div class="dialog-card">
          <button class="dialog-close" type="button" data-fechar aria-label="Fechar">×</button>
          <span class="eyebrow">CONTRATO EM PDF</span><h3>${venda ? "Compra e venda" : "Locação"} nº ${h(c.numero)} — quem assina?</h3>
          <div class="ct-pdf-checks">
            <label><input type="checkbox" id="cpImob" checked /> Imobiliária (${h(ctx.carteiraNome())})</label>
            <label><input type="checkbox" id="cpProp" checked /> ${venda ? "Vendedor(a)" : "Proprietário(a) / locador(a)"}</label>
            <label><input type="checkbox" id="cpCli" checked /> ${venda ? "Comprador(a)" : "Inquilino(a) / locatário(a)"}</label>
            <label><input type="checkbox" id="cpTest" checked /> Duas testemunhas (linhas em branco)</label>
          </div>
          <div class="ct-pdf-corr"><span class="crm-rotulo">Assinatura do corretor</span><div id="cpCorrLista"></div>
            <button type="button" class="secondary-button fin-mini" id="cpCorrMais">+ Assinatura do corretor</button>
            <details class="fin-com-ajuda"><summary>O que muda em cada opção?</summary><ul>
              <li><b>Testemunha</b>: o corretor assina como testemunha do contrato (no lugar de uma das testemunhas em branco).</li>
              <li><b>Ciência da comissão</b>: entra uma cláusula com o valor da comissão do corretor e ele assina dizendo que concorda com esse valor.</li>
              <li><b>Testemunha e ciência da comissão</b>: as duas coisas.</li></ul>
              <p>O valor vem dos repasses lançados no contrato (Comissão — recebimento e repasses); dá para corrigir aqui antes de gerar.</p></details>
          </div>
          ${venda ? "" : `<p class="muted-text">Locação: usa o modelo de contrato de locação da imobiliária (Configurações → Modelos de documentos) ou o modelo SKL.</p>`}
          <div class="dialog-actions"><button type="button" class="secondary-button" data-fechar>Cancelar</button><button type="button" class="primary-button" id="cpGerar">Gerar PDF</button></div></div>`;
        d.querySelectorAll("[data-fechar]").forEach(b => b.addEventListener("click", () => d.close()));
        const linhas = [];
        const nome = id => { const u = equipe.find(x => x.id === id); return u ? u.display_name : "—"; };
        const opcoesPessoas = sel => [ ...corretores.map(id => [ id, nome(id) ]), ...equipe.filter(u => !corretores.includes(u.id) && u.active !== false && u.papel !== "financeiro").map(u => [ u.id, u.display_name ]) ]
            .map(([ id, n ]) => `<option value="${h(id)}"${id === sel ? " selected" : ""}>${h(n)}</option>`).join("");
        const desenhar = () => {
            $("cpCorrLista").innerHTML = linhas.length ? linhas.map((l, i) => `<div class="ct-pdf-linha">
                <label><span>Corretor</span><select data-cp="usuario" data-i="${i}">${opcoesPessoas(l.usuario)}</select></label>
                <label><span>Assina como</span><select data-cp="papel" data-i="${i}">${PAPEIS.map(([ v, t ]) => `<option value="${v}"${v === l.papel ? " selected" : ""}>${t}</option>`).join("")}</select></label>
                ${l.papel !== "testemunha" ? `<label><span>Comissão do corretor (R$)</span><input data-cp="valor" data-i="${i}" inputmode="decimal" value="${l.valor != null ? h(numBr(l.valor)) : ""}" /></label>` : ""}
                <button type="button" class="danger-button fin-mini" data-cp-del="${i}" aria-label="Tirar">×</button></div>`).join("") : `<p class="muted-text">Nenhum corretor assinando.</p>`;
            $("cpCorrLista").querySelectorAll("[data-cp]").forEach(el => el.addEventListener("change", async () => {
                const l = linhas[el.dataset.i];
                if (el.dataset.cp === "valor") { l.valor = ctx.parseValor(el.value); return; }
                l[el.dataset.cp] = el.value;
                if (el.dataset.cp === "usuario") l.valor = await comissaoDe(c, l.usuario);
                desenhar();
            }));
            $("cpCorrLista").querySelectorAll("[data-cp-del]").forEach(b => b.addEventListener("click", () => { linhas.splice(Number(b.dataset.cpDel), 1); desenhar(); }));
        };
        desenhar();
        $("cpCorrMais").addEventListener("click", async () => {
            const usado = new Set(linhas.map(l => l.usuario));
            const id = corretores.find(x => !usado.has(x)) || (equipe.find(u => !usado.has(u.id) && u.active !== false && u.papel !== "financeiro") || {}).id;
            if (!id) { ctx.toast("Nenhum corretor na equipe."); return; }
            linhas.push({ usuario: id, papel: "testemunha", valor: await comissaoDe(c, id) });
            desenhar();
        });
        $("cpGerar").addEventListener("click", async () => {
            const b = $("cpGerar"); b.disabled = true;
            try {
                await gerar(c, { imob: $("cpImob").checked, prop: $("cpProp").checked, cli: $("cpCli").checked, test: $("cpTest").checked, corretores: linhas.map(l => ({ ...l, nome: nome(l.usuario) })) });
                d.close();
            } catch (e) { ctx.toast("Não foi possível gerar o contrato: " + (e.message || e)); }
            b.disabled = false;
        });
        if (!d.open) d.showModal();
    }
    let repassesCache = null;
    async function comissaoDe(c, usuario) {
        if (!repassesCache || repassesCache.id !== c.id) {
            let q = ctx.sb.from("comissoes_aluguel").select("corretor_id, valor_comissao, status, base_tipo");
            const f = [ c._tipo === "venda" ? `contrato_venda_id.eq.${c.id}` : `contrato_id.eq.${c.id}`, c.negociacao_id ? `negociacao_id.eq.${c.negociacao_id}` : "" ].filter(Boolean).join(",");
            const { data } = await q.or(f);
            repassesCache = { id: c.id, data: data || [] };
        }
        const v = repassesCache.data.filter(r => r.corretor_id === usuario && r.status !== "cancelada" && r.base_tipo !== "taxa_administracao").reduce((s, r) => s + Number(r.valor_comissao || 0), 0);
        return v > 0 ? Math.round(v * 100) / 100 : null;
    }

    // ------------------------------------------------------------------ montar o documento
    async function dadosCliente(id, nomeLivre) {
        if (!id) return { nome: nomeLivre || "" };
        const { data } = await ctx.sb.from("crm_clientes").select("nome, cpf, telefone, email, endereco, ficha").eq("id", id).maybeSingle();
        return data || { nome: nomeLivre || "" };
    }
    const enderecoCli = e => e ? [ [ e.logradouro, e.numero ].filter(Boolean).join(", "), e.complemento, e.bairro, [ e.cidade, e.uf ].filter(Boolean).join("/") ].filter(Boolean).join(" — ") : "";
    function qualifica(p) {
        const ficha = p.ficha || {};
        return [ `<b>${h(p.nome || LINHA)}</b>`, ficha.estado_civil ? h(ficha.estado_civil) : "", ficha.profissao ? h(ficha.profissao) : "",
            `CPF/CNPJ ${h(p.cpf || "_______________")}`, enderecoCli(p.endereco) ? "residente em " + h(enderecoCli(p.endereco)) : "",
            p.telefone ? "telefone " + h(p.telefone) : "", p.email ? "e-mail " + h(p.email) : "" ].filter(Boolean).join(", ");
    }
    async function creciDe(usuario) {
        try { const { data } = await ctx.sb.rpc("perfil_profissional", { p_carteira: ctx.carteiraId(), p_usuario: usuario }); const p = data && (data.perfil || data); return (p && p.creci) || ""; } catch (e) { return ""; }
    }
    function imovelDe(c) {
        if (!c.construcao_id && c.imovel_avulso) {
            const a = c.imovel_avulso;
            return { nome: a.descricao || "Imóvel", tipo_imovel: a.tipo || "", endereco: [ a.endereco, a.bairro, a.cidade ].filter(Boolean).join(" — "), cidade: a.cidade || "", matricula: a.matricula || "", area: a.area || "" };
        }
        const i = (ctx.imoveis() || []).find(x => x.id === c.construcao_id) || {};
        const end = [ [ i.logradouro, i.numero ].filter(Boolean).join(", "), i.complemento, i.bairro, [ i.cidade, i.uf ].filter(Boolean).join("/"), i.cep ? "CEP " + i.cep : "" ].filter(Boolean).join(" — ") || i.endereco || "";
        return { ...i, endereco: end, area: i.area_m2 ? numBr(i.area_m2) + " m²" : "" };
    }
    function blocoAssinaturas(op, venda, partes, cidade, extra) {
        const ass = [];
        const linha = (nome, papel, sub) => `<div class="ct-ass"><div class="ct-ass-linha"></div><b>${h(nome || "")}</b><span>${h(papel)}</span>${sub ? `<small>${h(sub)}</small>` : ""}</div>`;
        if (op.prop) ass.push(linha(partes.prop.nome, venda ? "VENDEDOR(A)" : "LOCADOR(A)" + (op.imob ? "" : ""), partes.prop.cpf ? "CPF/CNPJ " + partes.prop.cpf : ""));
        if (op.cli) ass.push(linha(partes.cli.nome, venda ? "COMPRADOR(A)" : "LOCATÁRIO(A)", partes.cli.cpf ? "CPF/CNPJ " + partes.cli.cpf : ""));
        if (op.imob) ass.push(linha(ctx.carteiraNome(), venda ? "IMOBILIÁRIA INTERMEDIADORA" : "IMOBILIÁRIA ADMINISTRADORA / INTERMEDIADORA", "CRECI-J: ____________"));
        const comissao = op.corretores.filter(x => x.papel !== "testemunha");
        comissao.forEach(x => ass.push(linha(x.nome, "CORRETOR(A) — ciente do valor da comissão", "CRECI: " + (x.creci || "____________"))));
        const test = op.corretores.filter(x => x.papel !== "comissao").map(x => ({ nome: x.nome, sub: "Corretor(a) · CRECI: " + (x.creci || "____________") }));
        if (op.test) while (test.length < 2) test.push({ nome: "", sub: "Nome: ______________________  CPF: _______________" });
        return `<p class="ct-local">${h(cidade || "__________")}, ${h(new Date().toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" }))}.</p>
          ${extra || ""}
          <div class="ct-ass-grade">${ass.join("")}</div>
          ${test.length ? `<h4>Testemunhas</h4><div class="ct-ass-grade">${test.map((t, i) => linha(t.nome, `TESTEMUNHA ${i + 1}`, t.sub)).join("")}</div>` : ""}`;
    }
    const extenso = v => window.SKLDocumentos && window.SKLDocumentos.extenso ? window.SKLDocumentos.extenso(v) : dinheiro(v);

    async function gerar(c, op) {
        const venda = c._tipo === "venda";
        await Promise.all(op.corretores.map(async x => { x.creci = await creciDe(x.usuario); }));
        const [ prop, cli ] = await Promise.all([
            dadosCliente(venda ? c.vendedor_id : c.proprietario_id, venda ? c.vendedor_nome : c.proprietario_nome),
            dadosCliente(venda ? c.comprador_id : c.inquilino_id, venda ? c.comprador_nome : c.inquilino_nome)
        ]);
        const im = imovelDe(c);
        let corpo;
        if (venda) corpo = textoVenda(c, op, { prop, cli }, im);
        else corpo = textoLocacao(c, op, { prop, cli }, im);
        const html = `<div class="fin-doc ext-contrato ct-pdf-doc">${corpo}
          <p class="fin-doc-rodape">Contrato gerado pelo sistema a partir dos dados cadastrados${venda ? " (modelo SKL de referência; revise com o jurídico da imobiliária)" : ""}.</p></div>`;
        window.SKLFinanceiro.imprimir(html, { nome: `Contrato ${venda ? "compra e venda" : "locacao"} ${c.numero}` });
    }

    // cláusulas numeradas na ordem; cláusula vazia (ex.: sem comissão de corretor) não entra e não pula número
    function numerar(cls) {
        let n = 0;
        return cls.filter(x => x && x.html).map(x => `<h4>${++n}. ${x.titulo}</h4>${x.html}`).join("");
    }
    function textoComissaoCorretor(op) {
        const cs = op.corretores.filter(x => x.papel !== "testemunha");
        if (!cs.length) return "";
        return `<p>Participaram da intermediação deste negócio, pela ${h(ctx.carteiraNome())}, os corretores abaixo, que receberão da imobiliária, a título de comissão pela sua participação, os valores a seguir, e assinam este contrato declarando estar cientes e de acordo:</p>
          <ul>${cs.map(x => `<li><b>${h(x.nome)}</b>${x.creci ? ` (CRECI ${h(x.creci)})` : ""}: ${x.valor != null ? `<b>${h(dinheiro(x.valor))}</b> (${h(extenso(x.valor))})` : "R$ ____________"}.</li>`).join("")}</ul>
          <p>Essa comissão é paga pela imobiliária, a partir da comissão que ela receber, e não aumenta o valor pago pelas partes deste contrato.</p>`;
    }
    function textoVenda(c, op, partes, im) {
        const valor = Number(c.valor_venda || 0), sinal = Number(c.sinal_valor || 0);
        const com = c.comissao_valor != null ? Number(c.comissao_valor) : (valor && c.comissao_pct ? valor * c.comissao_pct / 100 : null);
        const parcelas = (c.pagamento && c.pagamento.parcelas) || [];
        const forma = c.forma_pagamento || (c.pagamento && c.pagamento.forma) || "";
        const cabeca = `<h3>CONTRATO PARTICULAR DE PROMESSA DE COMPRA E VENDA DE IMÓVEL</h3><p class="ct-num">Contrato nº ${h(c.numero)}</p>
          <p>Pelo presente instrumento particular, de um lado ${qualifica(partes.prop)}, doravante <b>VENDEDOR(A)</b>; e de outro lado ${qualifica(partes.cli)}, doravante <b>COMPRADOR(A)</b>; com a intermediação de <b>${h(ctx.carteiraNome())}</b>, doravante <b>IMOBILIÁRIA</b>, têm entre si justo e contratado o seguinte:</p>`;
        const cls = [
            { titulo: "Do imóvel", html: `<p>O(A) VENDEDOR(A) declara ser legítimo(a) proprietário(a) do imóvel ${h(im.nome || "")}${im.codigo ? ` (código ${h(im.codigo)})` : ""}${im.tipo_imovel ? `, ${h(im.tipo_imovel)}` : ""}, situado em ${h(im.endereco || LINHA)}${im.matricula ? `, matrícula nº ${h(im.matricula)}` : ", matrícula nº ____________ do Cartório de Registro de Imóveis competente"}${im.area ? `, com área de ${h(im.area)}` : ""}, livre e desembaraçado de ônus, dívidas e impostos até esta data, e promete vendê-lo ao(à) COMPRADOR(A), que promete comprá-lo, nas condições deste contrato.</p>` },
            { titulo: "Do preço", html: `<p>O preço total da venda é de <b>${h(dinheiro(valor))}</b> (${h(extenso(valor))}).</p>` },
            { titulo: "Da forma de pagamento", html: `<p>${sinal ? `Sinal e princípio de pagamento de <b>${h(dinheiro(sinal))}</b> (${h(extenso(sinal))}), pago na assinatura deste contrato, valendo este instrumento como recibo. ` : ""}${forma ? `Forma de pagamento: ${h(forma)}.` : ""}${!sinal && !forma && !parcelas.length ? "Conforme combinado entre as partes: ______________________________________________." : ""}</p>
              ${parcelas.length ? `<table class="ct-parc"><thead><tr><th>Parcela</th><th>Vencimento</th><th>Valor</th></tr></thead><tbody>${parcelas.map((p, i) => `<tr><td>${i + 1}ª</td><td>${h(dataBr(p.vencimento))}</td><td>${h(dinheiro(p.valor))}</td></tr>`).join("")}</tbody></table>` : ""}
              <p>O atraso em qualquer pagamento sujeita o(a) COMPRADOR(A) à multa de 2% (dois por cento) sobre o valor em atraso, juros de 1% (um por cento) ao mês e correção monetária.</p>` },
            { titulo: "Da posse, da escritura e das despesas", html: `<p>A posse do imóvel será entregue ao(à) COMPRADOR(A) ${parcelas.length ? "conforme combinado entre as partes" : "após a quitação do preço"}. A escritura pública definitiva será outorgada ${c.prazo_escritura ? `até ${h(dataBr(c.prazo_escritura))}` : "após a quitação do preço"}, correndo por conta do(a) COMPRADOR(A) o ITBI, as custas de escritura e de registro, e por conta do(a) VENDEDOR(A) as certidões necessárias e os débitos do imóvel até a entrega da posse.</p>` },
            { titulo: "Da intermediação", html: `<p>A venda foi intermediada pela IMOBILIÁRIA${com != null ? `, que receberá a comissão de <b>${h(dinheiro(com))}</b> (${h(extenso(com))})${c.comissao_pct ? `, correspondente a ${h(numBr(c.comissao_pct))}% do valor da venda` : ""}` : ""}, devida com a assinatura deste contrato, na forma combinada com a IMOBILIÁRIA.</p>` },
            { titulo: "Da comissão do(s) corretor(es)", html: textoComissaoCorretor(op) },
            { titulo: "Da desistência e do inadimplemento", html: `<p>A desistência imotivada de qualquer das partes, ou o descumprimento de suas obrigações, sujeita a parte que der causa à perda do sinal ou à sua devolução em dobro, conforme o caso (arts. 418 e 420 do Código Civil), sem prejuízo das perdas e danos e da comissão devida à IMOBILIÁRIA.</p>` },
            { titulo: "Condições especiais", html: c.observacoes ? `<p>${h(c.observacoes)}</p>` : "" },
            { titulo: "Do foro", html: `<p>As partes elegem o foro da comarca de ${h(im.cidade || "__________")} para resolver qualquer questão deste contrato. E, por estarem de acordo, assinam em vias de igual teor.</p>` }
        ];
        return cabeca + numerar(cls) + blocoAssinaturas(op, true, partes, im.cidade);
    }

    function textoLocacao(c, op, partes, im) {
        const D = window.SKLDocumentos;
        if (!D || !D.valoresContrato) throw new Error("módulo de documentos não carregou");
        const valores = D.valoresContrato(c);
        const modelo = D.modeloPadrao ? D.modeloPadrao("contrato_locacao") : null;
        if (modelo) {
            // modelo da imobiliária: o texto dela vai inteiro; aqui só entram a cláusula e as assinaturas dos corretores escolhidos
            const cs = op.corretores;
            const extra = cs.length ? (textoComissaoCorretor(op) ? "<h4>Da comissão do(s) corretor(es)</h4>" + textoComissaoCorretor(op) : "") + `<div class="ct-ass-grade">${cs.map(x => `<div class="ct-ass"><div class="ct-ass-linha"></div><b>${h(x.nome)}</b><span>${x.papel === "testemunha" ? "TESTEMUNHA" : x.papel === "comissao" ? "CORRETOR(A) — ciente do valor da comissão" : "CORRETOR(A) — testemunha e ciente da comissão"}</span><small>CRECI: ${h(x.creci || "____________")}</small></div>`).join("")}</div>` : "";
            return D.textoParaHtml(modelo, valores) + extra;
        }
        // modelo SKL: o texto até a cláusula do foro, e o bloco de assinaturas escolhido
        const texto = String(D.MODELO_CONTRATO || "").split("{{cidade}}, {{hoje_extenso}}.")[0];
        const com = textoComissaoCorretor(op);
        // a cláusula do corretor entra antes das disposições gerais (que viram a 10)
        const comMarca = com && texto.includes("## 9. Das disposições gerais")
            ? texto.replace("## 9. Das disposições gerais", "## 9. Da comissão do(s) corretor(es)\n@@COMISSAO@@\n\n## 10. Das disposições gerais") : texto;
        let corpo = D.textoParaHtml(comMarca, valores).replace("<p>@@COMISSAO@@</p>", com || "");
        if (com && comMarca === texto) corpo += "<h4>Da comissão do(s) corretor(es)</h4>" + com;
        return corpo + blocoAssinaturas(op, false, { prop: partes.prop, cli: partes.cli }, im.cidade || valores.cidade);
    }

    window.SKLContratoPdf = { iniciar, aoAbrirContrato, abrir: abrirOpcoes };
})();
