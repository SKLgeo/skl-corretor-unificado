// Detalhes do pagamento (opcionais) + leitura do relatório de vendas da maquininha.
// Arquivo ÚNICO usado pela Gestão imobiliária (Central_PC_Alugueis/src) e pelo SKL Processos (SKL_Processos/src): ao mudar, copiar igual.
//  • window.SKLPagamento: bloco "Mais detalhes do pagamento" (banco, bandeira, parcelas, NSU, autorização, maquininha...), tudo opcional.
//  • window.SKLMaquininhaLer: lê o CSV/Excel que a pessoa exporta do portal da maquininha (Sipag, Stone, Cielo, Rede, Getnet,
//    PagBank, Mercado Pago, InfinitePay, SumUp...), reconhece as colunas pelo nome, e casa cada venda com a cobrança em aberto.
//    O arquivo é lido só no aparelho. Nenhuma ligação com a maquininha: só o arquivo.
(function () {
    "use strict";
    const h = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const normal = t => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
    const r2 = n => Math.round(Number(n) * 100) / 100;
    const somaDias = (iso, d) => { const x = new Date(iso + "T12:00:00"); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
    const diasEntre = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000);
    const dinheiro = v => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

    // ------------------------------------------------------------------ detalhes do pagamento
    const BANDEIRAS = [ "Visa", "Mastercard", "Elo", "Hipercard", "American Express", "Cabal", "Sorocred", "Banescard", "Diners", "Alelo", "Ticket", "VR", "Sodexo" ];
    const MAQUININHAS = [ "Sipag", "Stone", "Ton", "Cielo", "Rede", "Getnet", "PagBank", "Mercado Pago", "InfinitePay", "SumUp", "SafraPay", "Vero", "BB / Cielo", "Sicredi" ];
    const BANCOS = [ "Sicoob", "Sicredi", "Banco do Brasil", "Caixa", "Itaú", "Bradesco", "Santander", "Inter", "Nubank", "C6 Bank", "BTG Pactual", "Banrisul",
        "Cora", "PagBank", "Mercado Pago", "PicPay", "Safra", "Original", "Neon", "Stone", "Asaas", "Efí" ];
    const MODALIDADES = [ [ "credito", "Crédito" ], [ "debito", "Débito" ], [ "voucher", "Voucher / vale" ], [ "pix", "PIX na maquininha" ] ];
    const CAMPOS = [ "modalidade", "bandeira", "parcelas", "nsu", "autorizacao", "maquininha", "taxa", "valor_liquido", "previsao",
        "banco", "pagador", "documento", "id_transacao", "cheque", "conta" ];
    let listasPostas = false;

    function grupoDe(forma) {
        const f = normal(forma);
        if (/cart|credit|debit|voucher|maquin/.test(f)) return "cartao";
        if (/dinheiro|especie/.test(f)) return "dinheiro";
        if (f) return "banco";
        return "todos";
    }
    function modalidadeDe(forma) {
        const f = normal(forma);
        if (/debit/.test(f)) return "debito";
        if (/voucher|vale/.test(f)) return "voucher";
        if (/credit|cart/.test(f)) return "credito";
        return "";
    }
    function listas() {
        if (listasPostas || typeof document === "undefined") return "";
        listasPostas = true;
        const dl = (id, itens) => `<datalist id="${id}">${itens.map(i => `<option value="${h(i)}"></option>`).join("")}</datalist>`;
        return dl("pagDetBandeiras", BANDEIRAS) + dl("pagDetMaquininhas", MAQUININHAS) + dl("pagDetBancos", BANCOS);
    }
    // op: { contaLivre: true } mostra o campo "Conta que recebeu" (a Imobiliária não tem cadastro de contas no recebimento)
    function html(info, op) {
        const i = info || {}, o = op || {};
        const v = k => h(i[k] == null ? "" : i[k]);
        const tem = CAMPOS.some(k => i[k] != null && i[k] !== "");
        return `<details class="pag-det" ${tem ? "open" : ""}>
          <summary>➕ Mais detalhes do pagamento <small>(opcional: banco, bandeira, parcelas, NSU…)</small></summary>
          ${listas()}
          <div class="pag-det-grade" data-pag-grupo="cartao">
            <label><span>Tipo</span><select data-pag="modalidade"><option value="">—</option>${MODALIDADES.map(([ k, t ]) => `<option value="${k}" ${i.modalidade === k ? "selected" : ""}>${t}</option>`).join("")}</select></label>
            <label><span>Bandeira</span><input data-pag="bandeira" list="pagDetBandeiras" value="${v("bandeira")}" autocomplete="off" placeholder="Visa, Elo…" /></label>
            <label><span>Parcelas</span><input data-pag="parcelas" type="number" min="1" max="99" value="${v("parcelas")}" placeholder="1" /></label>
            <label><span>Maquininha</span><input data-pag="maquininha" list="pagDetMaquininhas" value="${v("maquininha")}" autocomplete="off" placeholder="Sipag, Stone…" /></label>
            <label><span>NSU / DOC</span><input data-pag="nsu" value="${v("nsu")}" autocomplete="off" /></label>
            <label><span>Autorização</span><input data-pag="autorizacao" value="${v("autorizacao")}" autocomplete="off" /></label>
            <label><span>Taxa da maquininha (R$)</span><input data-pag="taxa" inputmode="decimal" value="${v("taxa")}" /></label>
            <label><span>Valor líquido (R$)</span><input data-pag="valor_liquido" inputmode="decimal" value="${v("valor_liquido")}" /></label>
            <label><span>Previsão do depósito</span><input data-pag="previsao" type="date" value="${v("previsao")}" /></label>
          </div>
          <div class="pag-det-grade" data-pag-grupo="banco">
            <label><span>Banco de quem pagou</span><input data-pag="banco" list="pagDetBancos" value="${v("banco")}" autocomplete="off" /></label>
            <label><span>Nome de quem pagou</span><input data-pag="pagador" value="${v("pagador")}" autocomplete="off" /></label>
            <label><span>CPF/CNPJ de quem pagou</span><input data-pag="documento" value="${v("documento")}" autocomplete="off" /></label>
            <label><span>ID da transação / comprovante</span><input data-pag="id_transacao" value="${v("id_transacao")}" autocomplete="off" placeholder="E2E do PIX, nº do documento" /></label>
            <label data-pag-so="cheque"><span>Nº do cheque</span><input data-pag="cheque" value="${v("cheque")}" autocomplete="off" /></label>
          </div>
          ${o.contaLivre ? `<div class="pag-det-grade"><label><span>Conta que recebeu</span><input data-pag="conta" value="${v("conta")}" autocomplete="off" placeholder="Ex.: Sicoob c/c 1234-5" /></label></div>` : ""}
          <p class="pag-det-dica" data-pag-grupo="dinheiro">Pagamento em dinheiro: nada a detalhar.</p>
        </details>`;
    }
    // mostra só os campos que fazem sentido para a forma escolhida
    function mostrar(box, forma) {
        if (!box) return;
        const g = grupoDe(forma);
        box.querySelectorAll("[data-pag-grupo]").forEach(el => { el.hidden = !(g === "todos" ? el.dataset.pagGrupo !== "dinheiro" : el.dataset.pagGrupo === g); });
        box.querySelectorAll("[data-pag-so=cheque]").forEach(el => { el.hidden = !/cheque/.test(normal(forma)); });
        const mod = box.querySelector("[data-pag=modalidade]");
        if (mod && !mod.value && g === "cartao") mod.value = modalidadeDe(forma);
    }
    function numero(t) {
        const s = String(t || "").trim(); if (!s) return null;
        const n = Number(s.replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
        return Number.isFinite(n) ? r2(n) : null;
    }
    // lê os campos visíveis; devolve null se nada foi preenchido
    function ler(box, forma) {
        if (!box) return null;
        const out = {};
        if (forma) out.forma = forma;
        box.querySelectorAll("[data-pag]").forEach(el => {
            if (el.closest("[hidden]")) return;
            const k = el.dataset.pag, t = String(el.value || "").trim();
            if (!t) return;
            if (k === "taxa" || k === "valor_liquido") { const n = numero(t); if (n != null) out[k] = n; }
            else if (k === "parcelas") { const n = parseInt(t, 10); if (n >= 1 && n <= 99) out[k] = n; }
            else out[k] = t;
        });
        const so = Object.keys(out).filter(k => k !== "forma");
        return so.length ? out : (forma ? { forma } : null);
    }
    // op.publico: para recibo/portal (sem taxa da maquininha nem conta interna)
    function resumo(info, op) {
        const i = info || {}; const p = []; const pub = !!(op && op.publico);
        const mod = (MODALIDADES.find(m => m[0] === i.modalidade) || [])[1];
        if (i.bandeira) p.push(i.bandeira);
        if (mod) p.push(mod + (i.parcelas > 1 ? ` ${i.parcelas}x` : ""));
        else if (i.parcelas > 1) p.push(`${i.parcelas}x`);
        if (i.maquininha) p.push(i.maquininha);
        if (i.nsu) p.push("NSU " + i.nsu);
        if (i.autorizacao) p.push("Aut. " + i.autorizacao);
        if (i.banco) p.push(i.banco);
        if (i.pagador) p.push("pago por " + i.pagador);
        if (i.id_transacao) p.push("ID " + i.id_transacao);
        if (i.cheque) p.push("cheque " + i.cheque);
        if (i.conta && !pub) p.push("conta " + i.conta);
        if (i.taxa != null && !pub) p.push("taxa " + dinheiro(i.taxa));
        return p.join(" · ");
    }
    window.SKLPagamento = { html, mostrar, ler, resumo, grupoDe, BANDEIRAS, MAQUININHAS, BANCOS };

    // ------------------------------------------------------------------ leitura do relatório da maquininha
    const SINONIMOS = {
        data: [ "data da venda", "data venda", "data da transacao", "data transacao", "data e hora", "data/hora", "data hora", "data da compra", "data de venda", "data da captura", "data captura", "data" ],
        hora: [ "hora da venda", "hora da transacao", "hora" ],
        bruto: [ "valor bruto", "valor da venda", "valor venda", "valor original", "valor total da venda", "valor da transacao", "valor transacao", "valor bruto da venda", "valor total", "valor" ],
        taxa: [ "valor da taxa", "valor taxa", "taxa total", "taxa (r$)", "tarifa", "valor descontado", "desconto", "mdr", "custo", "taxas", "taxa" ],
        liquido: [ "valor liquido", "liquido", "valor a receber", "valor liquido da venda", "valor liquido total", "a receber", "valor recebido" ],
        bandeira: [ "bandeira", "bandeira do cartao", "cartao bandeira" ],
        modalidade: [ "produto", "modalidade", "tipo de venda", "tipo da venda", "forma de pagamento", "meio de pagamento", "tipo de pagamento", "tipo de transacao", "tipo transacao", "tipo" ],
        parcelas: [ "quantidade de parcelas", "qtd parcelas", "qtde parcelas", "qtd. parcelas", "numero de parcelas", "n parcelas", "no parcelas", "nº parcelas", "parcelas", "plano" ],
        parcela: [ "parcela", "n da parcela", "numero da parcela", "parcela atual" ],
        nsu: [ "nsu", "nsu/doc", "nsu doc", "doc", "nsu host", "nsu sitef", "cv", "numero do cv", "cv/nsu", "codigo da transacao", "id da transacao", "stone id", "id transacao", "codigo da venda", "id da venda", "transacao", "id" ],
        autorizacao: [ "codigo de autorizacao", "cod autorizacao", "cod. autorizacao", "autorizacao", "aut", "codigo autorizacao" ],
        previsao: [ "previsao de pagamento", "data de pagamento", "data prevista de pagamento", "data prevista", "previsao", "data de recebimento", "data do credito", "data de credito", "data do pagamento", "pagamento previsto", "previsao de recebimento" ],
        maquininha: [ "maquininha", "terminal", "numero de serie", "serial", "numero logico", "n logico", "pos", "equipamento" ],
        situacao: [ "status", "situacao", "status da venda", "situacao da venda" ]
    };
    // reconhece a coluna de cada campo: igualdade antes de "contém"; cada coluna serve a um campo só
    function mapearCabecalho(cab) {
        const cols = cab.map(c => normal(c).replace(/[_\-]+/g, " ").replace(/\s+/g, " "));
        const usado = new Set(), mapa = {};
        const ordem = [ "previsao", "liquido", "taxa", "parcelas", "parcela", "autorizacao", "nsu", "hora", "data", "bruto", "bandeira", "modalidade", "maquininha", "situacao" ];
        for (const passo of [ "igual", "contem" ]) {
            for (const campo of ordem) {
                if (mapa[campo] != null) continue;
                for (const s of SINONIMOS[campo]) {
                    const i = cols.findIndex((c, k) => !usado.has(k) && (passo === "igual" ? c === s : (s.length >= 4 && c.includes(s))));
                    if (i >= 0) { mapa[campo] = i; usado.add(i); break; }
                }
            }
        }
        return mapa;
    }
    function decodificar(buffer) {
        try { return new TextDecoder("utf-8", { fatal: true }).decode(buffer); }
        catch (e) { return new TextDecoder("windows-1252").decode(buffer); }
    }
    function lerValor(v) {
        if (typeof v === "number") return Number.isFinite(v) ? v : null;
        let s = String(v || "").trim(); if (!s) return null;
        const neg = /^-|-$|\(.*\)/.test(s);
        s = s.replace(/[^\d.,]/g, ""); if (!s) return null;
        const vg = s.lastIndexOf(","), pt = s.lastIndexOf(".");
        if (vg > pt) s = s.replace(/\./g, "").replace(",", ".");
        else s = s.replace(/,/g, "");
        const n = Number(s); if (!Number.isFinite(n)) return null;
        return neg ? -n : n;
    }
    function lerData(v) {
        if (v instanceof Date && !isNaN(v)) { const x = new Date(v.getTime() - v.getTimezoneOffset() * 60000); return { data: x.toISOString().slice(0, 10), hora: v.getHours() || v.getMinutes() ? x.toISOString().slice(11, 16) : "" }; }
        if (typeof v === "number" && v > 20000 && v < 80000) { // número de série do Excel
            const ms = Math.round((v - 25569) * 86400000); const x = new Date(ms);
            return { data: x.toISOString().slice(0, 10), hora: v % 1 ? x.toISOString().slice(11, 16) : "" };
        }
        const s = String(v || "").trim(); let m;
        if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/))) return { data: `${m[1]}-${m[2]}-${m[3]}`, hora: m[4] ? `${m[4]}:${m[5]}` : "" };
        if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})(?:\s*(?:às|as|-)?\s*(\d{1,2}):(\d{2}))?/i))) {
            const a = m[3].length === 2 ? "20" + m[3] : m[3];
            return { data: `${a}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`, hora: m[4] ? `${m[4].padStart(2, "0")}:${m[5]}` : "" };
        }
        return null;
    }
    function lerCsvLinhas(texto) {
        const linhas = texto.replace(/^﻿/, "").split(/\r?\n/).filter(l => l.trim());
        if (!linhas.length) return [];
        const amostra = linhas.slice(0, 20).join("\n");
        const conta = c => (amostra.match(new RegExp(c === "|" ? "\\|" : c, "g")) || []).length;
        const sep = [ ";", "\t", ",", "|" ].sort((a, b) => conta(b) - conta(a))[0];
        return linhas.map(l => {
            const out = []; let cur = "", q = false;
            for (let i = 0; i < l.length; i++) {
                const ch = l[i];
                if (q) { if (ch === '"') { if (l[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
                else if (ch === '"') q = true;
                else if (ch === sep) { out.push(cur.trim()); cur = ""; }
                else cur += ch;
            }
            out.push(cur.trim());
            return out;
        });
    }
    let carregandoXlsx = null;
    function garantirXlsx() {
        if (window.XLSX) return Promise.resolve(window.XLSX);
        if (!carregandoXlsx) carregandoXlsx = new Promise((ok, falha) => {
            const s = document.createElement("script"); s.src = "vendor/xlsx/xlsx.mini.min.js";
            s.onload = () => ok(window.XLSX); s.onerror = () => falha(new Error("Não consegui abrir o leitor de planilhas. Salve o relatório como CSV."));
            document.head.appendChild(s);
        });
        return carregandoXlsx;
    }
    async function linhasDoArquivo(file) {
        const buf = await file.arrayBuffer();
        if (/\.(xlsx|xls|ods)$/i.test(file.name)) {
            const X = await garantirXlsx();
            const wb = X.read(buf, { type: "array", cellDates: true });
            // usa a aba com mais linhas (alguns portais põem um resumo na primeira)
            let melhor = [];
            for (const nome of wb.SheetNames) {
                const r = X.utils.sheet_to_json(wb.Sheets[nome], { header: 1, raw: true, defval: "", blankrows: false });
                if (r.length > melhor.length) melhor = r;
            }
            return melhor;
        }
        return lerCsvLinhas(decodificar(buf));
    }
    function modalidadeTexto(t, parcelas) {
        const f = normal(t);
        if (/pix/.test(f)) return "pix";
        if (/debit|debito|maestro|electron/.test(f)) return "debito";
        if (/voucher|vale|aliment|refeic/.test(f)) return "voucher";
        if (/credit|parcel|a vista|avista|rotativo/.test(f)) return "credito";
        return parcelas > 1 ? "credito" : (f ? "credito" : "");
    }
    // recebimentos previstos: um por parcela (crédito parcelado cai de 30 em 30 dias)
    function recebimentosDe(v) {
        const n = v.modalidade === "credito" && v.parcelas > 1 ? v.parcelas : 1;
        const liq = v.valor_liquido != null ? v.valor_liquido : r2(v.valor_bruto - (v.taxa || 0));
        const primeiro = v.previsao || somaDias(v.data, v.modalidade === "pix" ? 0 : v.modalidade === "credito" ? 30 : 1);
        const parte = Math.floor(liq / n * 100) / 100;
        return Array.from({ length: n }, (_, k) => ({ data: somaDias(primeiro, 30 * k), valor: k === n - 1 ? r2(liq - parte * (n - 1)) : parte }));
    }
    // texto (CSV) ou linhas (Excel) → vendas
    function vendasDasLinhas(linhas, nomeArquivo) {
        // acha a linha do cabeçalho nas 40 primeiras: precisa ter data e valor
        let ini = -1, mapa = null;
        for (let i = 0; i < Math.min(linhas.length, 40); i++) {
            const m = mapearCabecalho(linhas[i].map(c => String(c == null ? "" : c)));
            if (m.data != null && (m.bruto != null || m.liquido != null)) { ini = i; mapa = m; break; }
        }
        if (ini < 0) return { vendas: [], erro: "Não reconheci as colunas. O relatório precisa ter pelo menos a data da venda e o valor." };
        const pega = (l, k) => mapa[k] == null ? "" : l[mapa[k]];
        const brutas = [], ignoradas = { canceladas: 0, negativas: 0 };
        for (let i = ini + 1; i < linhas.length; i++) {
            const l = linhas[i]; if (!l || !l.some(c => String(c).trim())) continue;
            const d = lerData(pega(l, "data")); if (!d) continue;
            const sit = normal(pega(l, "situacao"));
            if (/cancel|estorn|negad|recusad|nao autoriz|desfeit|chargeback|contestad/.test(sit)) { ignoradas.canceladas++; continue; }
            let bruto = lerValor(pega(l, "bruto")); let liq = lerValor(pega(l, "liquido")); let taxa = lerValor(pega(l, "taxa"));
            if (bruto == null && liq != null && taxa != null) bruto = liq + Math.abs(taxa);
            if (bruto == null) bruto = liq;
            if (bruto == null) continue;
            if (bruto <= 0) { ignoradas.negativas++; continue; }
            if (taxa != null) taxa = Math.abs(taxa);
            if (taxa == null && liq != null) taxa = r2(bruto - liq);
            if (liq == null && taxa != null) liq = r2(bruto - taxa);
            let parcelas = parseInt(String(pega(l, "parcelas")).replace(/\D/g, ""), 10) || null;
            const parcelaTxt = String(pega(l, "parcela") || "");
            const pm = parcelaTxt.match(/(\d+)\s*(?:\/|de)\s*(\d+)/i);
            if (pm && !parcelas) parcelas = Number(pm[2]);
            const modTxt = pega(l, "modalidade");
            const hora = d.hora || (lerData("01/01/2000 " + String(pega(l, "hora")).trim()) || {}).hora || String(pega(l, "hora") || "").slice(0, 5);
            const prev = lerData(pega(l, "previsao"));
            brutas.push({
                data: d.data, hora: hora || "", valor_bruto: r2(bruto), taxa: taxa != null ? r2(taxa) : null, valor_liquido: liq != null ? r2(liq) : null,
                bandeira: String(pega(l, "bandeira") || "").trim() || null, modalidade: modalidadeTexto(modTxt + " " + pega(l, "bandeira"), parcelas || 1),
                parcelas: parcelas || 1, nsu: String(pega(l, "nsu") || "").trim().replace(/\.0+$/, "") || null,
                autorizacao: String(pega(l, "autorizacao") || "").trim().replace(/\.0+$/, "") || null,
                maquininha: String(pega(l, "maquininha") || "").trim() || null, previsao: prev ? prev.data : null,
                parcelaNum: pm ? Number(pm[1]) : null
            });
        }
        // relatório por parcela (recebíveis): junta as linhas da mesma venda
        const porVenda = new Map(), vendas = [];
        for (const b of brutas) {
            if (b.parcelaNum && b.nsu) {
                const k = `${b.nsu}|${b.data}|${b.autorizacao || ""}`;
                let v = porVenda.get(k);
                if (!v) { v = { ...b, valor_bruto: 0, taxa: 0, valor_liquido: 0, recebimentos: [], _linhas: [] }; porVenda.set(k, v); vendas.push(v); }
                v._linhas.push(b);
                v.valor_bruto = r2(v.valor_bruto + b.valor_bruto); v.taxa = r2(v.taxa + (b.taxa || 0)); v.valor_liquido = r2(v.valor_liquido + (b.valor_liquido || 0));
                v.recebimentos.push({ data: b.previsao || somaDias(b.data, 30 * b.parcelaNum), valor: b.valor_liquido != null ? b.valor_liquido : b.valor_bruto });
            } else vendas.push(b);
        }
        const vistos = new Map();
        for (const v of vendas) {
            // relatório por parcela que repete o valor TOTAL da venda em cada linha: usa o valor de uma linha só
            if (v._linhas && v._linhas.length > 1 && v._linhas.every(x => x.valor_bruto === v._linhas[0].valor_bruto) && v.parcelas === v._linhas.length
                && v._linhas[0].valor_liquido != null && Math.abs(v._linhas[0].valor_liquido * v.parcelas - v.valor_liquido) < 0.05
                && v._linhas[0].valor_bruto > v._linhas[0].valor_liquido * 1.5) {
                v.valor_bruto = v._linhas[0].valor_bruto;
            }
            delete v._linhas; delete v.parcelaNum;
            if (!v.recebimentos || !v.recebimentos.length) v.recebimentos = recebimentosDe(v);
            v.recebimentos.sort((a, b) => a.data.localeCompare(b.data));
            const base = v.nsu ? `nsu:${v.nsu}:${v.data}:${v.autorizacao || ""}` : `${v.data}|${v.hora}|${v.valor_bruto}|${v.autorizacao || ""}|${v.bandeira || ""}`;
            const n = (vistos.get(base) || 0) + 1; vistos.set(base, n);
            v.chave = (n > 1 ? `${base}#${n}` : base).slice(0, 290);
        }
        vendas.sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
        return { vendas, ignoradas, colunas: Object.keys(mapa), arquivo: nomeArquivo };
    }
    async function lerArquivo(file) {
        const linhas = await linhasDoArquivo(file);
        return vendasDasLinhas(linhas, file.name);
    }

    // ------------------------------------------------------------------ casamento venda × cobrança (puro)
    // abertos: [{ id, vencimento, valores: [{ valor, tipo }], ... }]  →  por venda: { opcoes, escolha, auto, situacao }
    function casar(vendas, abertos, usados) {
        const itens = vendas.map(v => ({ v, opcoes: [], escolha: null, auto: false, situacao: usados && usados.has(v.chave) ? "usado" : "sem" }));
        const pares = [];
        itens.forEach((it, i) => {
            if (it.situacao === "usado") return;
            for (const b of abertos) {
                const diff = b.vencimento ? diasEntre(b.vencimento, it.v.data) : 0;
                if (b.vencimento && (diff < -40 || diff > 120)) continue;
                const val = (b.valores || []).find(x => Math.abs(Number(x.valor) - it.v.valor_bruto) <= 0.05);
                if (!val) continue;
                const p = { item: b, tipo: val.tipo, diff, score: 50 - Math.min(Math.abs(diff), 40) };
                it.opcoes.push(p); pares.push([ i, p ]);
            }
            it.opcoes.sort((a, b) => b.score - a.score);
        });
        pares.sort((a, b) => b[1].score - a[1].score);
        const tomadas = new Set();
        for (const [ i, p ] of pares) {
            const it = itens[i];
            if (it.escolha || tomadas.has(p.item.id)) continue;
            const livres = it.opcoes.filter(o => !tomadas.has(o.item.id));
            // sem nome no relatório da maquininha: só casa sozinho quando há UMA cobrança com esse valor perto da data
            const concorrentes = itens.filter((x, k) => k !== i && !x.escolha && x.situacao !== "usado" && x.opcoes.some(o => o.item.id === p.item.id)).length;
            if (livres.length === 1 && Math.abs(p.diff) <= 15 && concorrentes === 0) {
                it.escolha = p; it.auto = true; it.situacao = "encontrada"; tomadas.add(p.item.id);
            }
        }
        itens.forEach(it => { if (!it.escolha && it.situacao !== "usado" && it.opcoes.length) it.situacao = "escolher"; });
        return itens;
    }

    // ------------------------------------------------------------------ depósito da maquininha no extrato (puro)
    // creditos: [{ chave, data, valor }]; recs: [{ venda_id, idx, data, valor }] ainda não depositados.
    // Procura, para cada crédito, os recebimentos previstos que somam o valor: mesmo dia → janela de −4 a +2 dias → um só.
    function acharDepositos(creditos, recs) {
        const livres = recs.slice(), achados = new Map();
        const soma = l => r2(l.reduce((s, x) => s + Number(x.valor), 0));
        for (const c of creditos) {
            const janela = livres.filter(r => { const d = diasEntre(r.data, c.data); return d >= -2 && d <= 4; });
            if (!janela.length) continue;
            let escolha = null;
            const porDia = new Map();
            for (const r of janela) { if (!porDia.has(r.data)) porDia.set(r.data, []); porDia.get(r.data).push(r); }
            const dias = [ ...porDia.keys() ].sort((a, b) => Math.abs(diasEntre(a, c.data)) - Math.abs(diasEntre(b, c.data)));
            for (const d of dias) if (Math.abs(soma(porDia.get(d)) - c.valor) <= 0.1) { escolha = porDia.get(d); break; }
            if (!escolha && Math.abs(soma(janela) - c.valor) <= 0.1) escolha = janela;
            if (!escolha) { const um = janela.filter(r => Math.abs(Number(r.valor) - c.valor) <= 0.02); if (um.length === 1) escolha = um; }
            if (!escolha) continue;
            achados.set(c.chave, escolha.map(r => ({ venda_id: r.venda_id, idx: r.idx, valor: r.valor, data: r.data })));
            for (const r of escolha) livres.splice(livres.indexOf(r), 1);
        }
        return achados;
    }

    window.SKLMaquininhaLer = { lerArquivo, vendasDasLinhas, lerCsvLinhas, mapearCabecalho, lerValor, lerData, casar, acharDepositos, recebimentosDe };
})();
