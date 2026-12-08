// Configurações → "Resumo da semana por e-mail" (08/12/2026).
// Toda segunda-feira às 7h (Cuiabá) o banco chama a Edge Function imobiliaria-resumo, que manda para o gestor um e-mail com a marca
// da imobiliária: números da semana, o que precisa de atenção (negócios parados, sem próxima ação, cadastros esperando) e a equipe.
// Liga/desliga = função "resumo_semanal" (começa DESLIGADA). Quem recebe: escolhido aqui; sem escolha = administradores e gestores.
// Só Central e administrador veem este quadro (RPC resumo_semanal_situacao barra os outros).
(function () {
    "use strict";
    let ctx = null, situacao = null, carregando = false;
    const $ = id => document.getElementById(id);
    const h = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const PAPEL = { administrador: "Administrador", central_vendas: "Central", gestor: "Gestor", financeiro: "Financeiro", corretor: "Corretor" };
    const dataHora = iso => { try { return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }); } catch { return ""; } };
    const STATUS = { enviado: "enviado", erro: "não saiu (erro no envio)", sem_chave: "não saiu (e-mail do sistema desligado)" };

    function podeVer() {
        return !!ctx && [ "administrador", "central_vendas" ].includes(ctx.papel && ctx.papel());
    }

    async function iniciar(contexto) {
        ctx = contexto;
        situacao = null;
        await renderizar();
    }

    function painelEl() {
        const grade = document.querySelector("#page-settings .settings-grid");
        if (!grade) return null;
        let p = $("resumoSemanalPanel");
        if (!p) {
            p = document.createElement("section");
            p.id = "resumoSemanalPanel";
            p.className = "panel form-panel";
            const funcoes = $("funcoesCarteiraPanel");
            if (funcoes && funcoes.parentNode === grade) funcoes.after(p); else grade.appendChild(p);
        }
        return p;
    }

    async function renderizar() {
        const p = painelEl();
        if (!p) return;
        p.hidden = !podeVer();
        if (p.hidden || carregando) return;
        carregando = true;
        const { data, error } = await ctx.sb.rpc("resumo_semanal_situacao", { p_carteira: ctx.carteiraId() });
        carregando = false;
        if (error) { p.hidden = true; return; }
        situacao = data || {};
        desenhar(p);
    }

    function equipeEscolhivel() {
        return (ctx.equipe() || []).filter(e => e.active !== false && e.email && /@[^@\s]+\.[a-z]{2,}$/i.test(e.email))
            .sort((a, b) => String(a.display_name).localeCompare(String(b.display_name), "pt-BR"));
    }

    function desenhar(p) {
        const s = situacao || {};
        const ligado = !!s.ligado;
        const escolhidos = new Set(s.destinatarios || []);
        const para = s.para || [];
        const ult = s.ultimo_envio;
        const equipe = equipeEscolhivel();
        p.innerHTML = `<span class="eyebrow">IMOBILIÁRIA · GESTÃO</span><h2>📬 Resumo da semana por e-mail</h2>
          <p class="muted-text">Toda segunda-feira, às 7h, chega no e-mail do gestor um resumo da semana anterior com a marca da imobiliária:
          contatos novos, negócios abertos e fechados, visitas, links abertos pelos clientes, <strong>negócios parados</strong>,
          <strong>negócios sem próxima ação</strong>, cadastros esperando aprovação e como está cada pessoa da equipe.</p>
          <div class="resumo-estado ${ligado ? "ligado" : ""}">
            <strong>${ligado ? "✅ Ligado" : "⏸️ Desligado"}</strong>
            <span>${ligado ? "O próximo sai na segunda-feira, às 7h (horário de Cuiabá)." : "Ninguém recebe nada até você ligar."}</span>
            ${ult ? `<small>Último envio: ${h(dataHora(ult.em))} — ${h(STATUS[ult.status] || ult.status)}</small>` : ""}
          </div>
          <div class="resumo-acoes">
            <button type="button" class="${ligado ? "secondary-button" : "primary-button"}" id="resumoLigar">${ligado ? "Desligar o resumo" : "Ligar o resumo da semana"}</button>
            <button type="button" class="secondary-button" id="resumoPrevia">👁 Ver como fica o e-mail</button>
          </div>
          <h3 class="resumo-sub">Quem recebe</h3>
          <p class="muted-text">${escolhidos.size ? "Só as pessoas marcadas abaixo." : "Ninguém marcado: vão os <strong>administradores e gestores</strong> da imobiliária."}
            ${para.length ? `Hoje vai para: <strong>${h(para.join(", "))}</strong>.` : `<span class="resumo-alerta">Ninguém com e-mail válido para receber. Marque alguém abaixo.</span>`}</p>
          <div class="resumo-pessoas">
            ${equipe.length ? equipe.map(e => `<label class="resumo-pessoa"><input type="checkbox" value="${h(e.id)}"${escolhidos.has(e.id) ? " checked" : ""} />
              <span><strong>${h(e.display_name)}</strong><small>${h(PAPEL[e.papel] || e.papel)} · ${h(e.email)}</small></span></label>`).join("")
              : `<p class="muted-text">${(ctx.equipe() || []).length ? "Ninguém da equipe tem e-mail completo (por exemplo nome@empresa.com.br). Corrija o e-mail na tela Equipe." : "A lista da equipe não carregou. Abra a tela Equipe e volte aqui."}</p>`}
          </div>
          <div class="resumo-acoes">
            <button type="button" class="primary-button" id="resumoSalvarPara">Salvar quem recebe</button>
            ${escolhidos.size ? `<button type="button" class="secondary-button" id="resumoPadraoPara">Voltar ao padrão (administradores e gestores)</button>` : ""}
          </div>
          <h3 class="resumo-sub">Mandar um teste</h3>
          <div class="resumo-teste">
            <input type="email" id="resumoTesteEmail" placeholder="e-mail para receber o teste" value="${h((ctx.usuario() && ctx.usuario().email) || "")}" />
            <button type="button" class="secondary-button" id="resumoTeste">✉️ Enviar teste</button>
          </div>
          <small class="muted-text">O teste vai só para esse e-mail, com a palavra [TESTE] no assunto. Até 5 testes por dia.</small>`;
        $("resumoLigar").addEventListener("click", () => ligar(!ligado));
        $("resumoPrevia").addEventListener("click", previa);
        $("resumoSalvarPara").addEventListener("click", () => salvarPara([ ...p.querySelectorAll(".resumo-pessoa input:checked") ].map(i => i.value)));
        if ($("resumoPadraoPara")) $("resumoPadraoPara").addEventListener("click", () => salvarPara([]));
        $("resumoTeste").addEventListener("click", teste);
    }

    async function ligar(ligarAgora) {
        const b = $("resumoLigar");
        b.disabled = true;
        const { error } = await ctx.sb.rpc("configurar_funcoes_carteira", { p_carteira: ctx.carteiraId(), p_funcoes: { resumo_semanal: ligarAgora } });
        b.disabled = false;
        if (error) { ctx.toast(ctx.traduzErro(error.message || String(error))); return; }
        if (window.SKLFuncoes && window.SKLFuncoes.iniciar) await window.SKLFuncoes.iniciar(ctx);
        ctx.toast(ligarAgora ? "Resumo da semana ligado. O primeiro sai na próxima segunda-feira, às 7h." : "Resumo da semana desligado.");
        await renderizar();
    }

    async function salvarPara(ids) {
        const b = $("resumoSalvarPara");
        b.disabled = true;
        const { data, error } = await ctx.sb.rpc("configurar_resumo_semanal", { p_carteira: ctx.carteiraId(), p_destinatarios: ids });
        b.disabled = false;
        if (error) { ctx.toast(ctx.traduzErro(error.message || String(error))); return; }
        situacao = data || situacao;
        desenhar($("resumoSemanalPanel"));
        ctx.toast(ids.length ? "Pronto: o resumo vai para as pessoas marcadas." : "Pronto: o resumo vai para os administradores e gestores.");
    }

    async function chamar(corpo) {
        const { data, error } = await ctx.sb.functions.invoke("imobiliaria-resumo", { body: { ...corpo, carteira_id: ctx.carteiraId() } });
        if (error) {
            let erro = "";
            try { erro = (await error.context.json()).erro; } catch {}
            return { erro: erro || error.message || "ERRO" };
        }
        return data || {};
    }

    async function previa() {
        const b = $("resumoPrevia");
        b.disabled = true; b.textContent = "Montando…";
        const r = await chamar({ acao: "previa" });
        b.disabled = false; b.textContent = "👁 Ver como fica o e-mail";
        if (r.erro || !r.html) { ctx.toast("Não foi possível montar a prévia agora. Tente de novo em instantes."); return; }
        let d = $("resumoPreviaDialog");
        if (!d) {
            d = document.createElement("dialog");
            d.id = "resumoPreviaDialog";
            d.className = "crm-dialog crm-dialog-larga resumo-previa";
            d.innerHTML = `<div class="dialog-card"><div class="resumo-previa-topo"><div><span class="eyebrow">PRÉVIA</span><h2 id="resumoPreviaAssunto"></h2>
                <small class="muted-text">É assim que o e-mail chega, com os números desta semana. Nada foi enviado.</small></div>
                <button type="button" class="secondary-button" data-fechar>Fechar</button></div>
              <iframe id="resumoPreviaFrame" title="Prévia do e-mail" sandbox="allow-popups allow-popups-to-escape-sandbox"></iframe></div>`;
            document.body.appendChild(d);
            d.querySelector("[data-fechar]").addEventListener("click", () => d.close());
            d.addEventListener("click", e => { if (e.target === d) d.close(); });
        }
        $("resumoPreviaAssunto").textContent = r.assunto || "Resumo da semana";
        $("resumoPreviaFrame").srcdoc = r.html;
        d.showModal();
    }

    async function teste() {
        const email = ($("resumoTesteEmail").value || "").trim();
        if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) { ctx.toast("Escreva um e-mail válido para receber o teste."); return; }
        const b = $("resumoTeste");
        b.disabled = true; b.textContent = "Enviando…";
        const r = await chamar({ acao: "teste", email });
        b.disabled = false; b.textContent = "✉️ Enviar teste";
        const msg = { LIMITE_TESTES: "Limite de 5 testes por dia atingido. Tente de novo amanhã.",
            EMAIL_DESLIGADO: "O envio de e-mails do sistema está desligado. Fale com a SKL.",
            EMAIL_INVALIDO: "Escreva um e-mail válido para receber o teste.", FORBIDDEN: "Só a Central e o administrador podem mandar o teste." };
        if (r.erro) { ctx.toast(msg[r.erro] || "O teste não saiu. Tente de novo em instantes."); return; }
        ctx.toast(r.ok ? `Teste enviado para ${email}. Confira a caixa de entrada (e o spam).` : "O teste não saiu. Tente de novo em instantes.");
    }

    // a lista da equipe pode chegar depois: redesenha quando alguém abrir Configurações
    function aoAbrirConfiguracoes() { if (ctx && podeVer()) renderizar(); }

    window.SKLResumoSemanal = { iniciar, renderizar, aoAbrirConfiguracoes };
})();
