// Visual novo: troca os emojis e símbolos do sistema por ícones de traço (SVG), na cor do texto.
// Age na tela depois de montada, então vale também para o que os módulos escrevem depois. O emoji original continua no
// texto (invisível), para nada que lê o textContent mudar. Mensagens (textarea), documentos e impressão não são tocados.
(function () {
    "use strict";
    if ((window.SKL_MARCA || {}).visual !== "novo") return;
    const D = {
        painel: '<rect x="3" y="3" width="7.5" height="9" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="5" rx="1.5"/><rect x="13.5" y="11" width="7.5" height="10" rx="1.5"/><rect x="3" y="15" width="7.5" height="6" rx="1.5"/>',
        quadro: '<rect x="3" y="4" width="5" height="16" rx="1.3"/><rect x="9.8" y="4" width="5" height="11" rx="1.3"/><rect x="16.5" y="4" width="4.5" height="7" rx="1.3"/>',
        calendario: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
        relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
        grafico: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="m7 15 4-5 4 3 5-7"/>',
        barras: '<path d="M3 21h18"/><rect x="5" y="12" width="3.5" height="6" rx="1"/><rect x="10.3" y="7" width="3.5" height="11" rx="1"/><rect x="15.6" y="3" width="3.5" height="15" rx="1"/>',
        pessoas: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 4.300a4 4 0 0 1 0 7.400M22 21a7 7 0 0 0-4-6.3"/>',
        pessoa: '<circle cx="12" cy="8" r="4.3"/><path d="M4 21a8 8 0 0 1 16 0"/>',
        cracha: '<rect x="4" y="5" width="16" height="16" rx="2.5"/><path d="M10 5V3h4v2M7.5 18a4.5 4.5 0 0 1 9 0"/><circle cx="12" cy="11.5" r="2.3"/>',
        casa: '<path d="M3 10.5 12 3l9 7.500V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/>',
        mais: '<path d="M12 5v14M5 12h14"/>',
        docmais: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 12v6M9 15h6"/>',
        doc: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
        lapis: '<path d="M4 20l1-4.500L16.5 4a2.1 2.1 0 0 1 3 0l.5.500a2.1 2.1 0 0 1 0 3L8.5 19z"/><path d="M14.5 6l3.5 3.5"/>',
        globo: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3.5 6 3.5 9s-.5 6-3.5 9c-3-3-3.5-6-3.5-9s.5-6 3.5-9z"/>',
        coracao: '<path d="M20.8 5.600a5.5 5.5 0 0 0-7.8 0L12 6.700l-1-1.100a5.5 5.5 0 0 0-7.8 7.800L12 22l8.8-8.600a5.5 5.5 0 0 0 0-7.800z"/>',
        porcento: '<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
        dinheiro: '<rect x="2.5" y="6" width="19" height="13" rx="2.5"/><circle cx="12" cy="12.5" r="2.8"/><path d="M6 12.500h.010M18 12.500h.01"/>',
        moeda: '<circle cx="12" cy="12" r="9"/><path d="M14.8 9.200C14.3 8.2 13.3 7.8 12 7.800c-1.6 0-2.8.800-2.8 2.1 0 2.9 5.8 1.4 5.8 4.2 0 1.3-1.3 2.1-3 2.1-1.5 0-2.6-.6-3-1.700M12 6v12"/>',
        ajustes: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
        livro: '<path d="M12 7v14M3 18V4h5a4 4 0 0 1 4 3 4 4 0 0 1 4-3h5v14h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
        lupa: '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.5-4.5"/>',
        sino: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.500h-17S6 15 6 9M10 20.500a2.2 2.2 0 0 0 4 0"/>',
        area: '<path d="M4 9V4h5M20 15v5h-5M4 4l16 16"/>',
        cama: '<path d="M2 5v15M2 17h20v3M22 17v-4a3 3 0 0 0-3-3H11v7"/><circle cx="6.5" cy="12.5" r="1.8"/>',
        banheira: '<path d="M3 12h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM6 12V6a2.5 2.5 0 0 1 5 0M7 19l-1 2M17 19l1 2"/>',
        carro: '<path d="M4 17H3v-5l2-5.500A2 2 0 0 1 7 5h10a2 2 0 0 1 2 1.500l2 5.500v5h-1M9 17h6M3.5 12h17"/><circle cx="6.5" cy="17" r="2"/><circle cx="17.5" cy="17" r="2"/>',
        predio: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 7h.010M15 7h.010M9 11h.010M15 11h.010M9 15h.010M15 15h.010M10.5 21v-3h3v3"/>',
        porta: '<path d="M4 21h16M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M14.5 12h.01"/>',
        folha: '<path d="M12 21V11M12 14c-5 0-8-3-8-8 5 0 8 3 8 8zM12 12c0-5 3-7 8-7 0 5-3 8-8 8"/>',
        galpao: '<path d="M3 21V9l9-5 9 5v12M7 21v-8h10v8M7 17h10"/>',
        aviao: '<path d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/>',
        baixar: '<path d="M12 4v11M7 11l5 5 5-5M4 20h16"/>',
        enviar: '<path d="M12 16V5M7 9l5-5 5 5M4 20h16"/>',
        local: '<path d="M12 21s7-6 7-11.500a7 7 0 0 0-14 0C5 15 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
        mapa: '<path d="M3 6.5 9 4l6 2.500L21 4v13.500L15 20l-6-2.500L3 20zM9 4v13.500M15 6.500V20"/>',
        telefone: '<path d="M5 3h4l2 5-2.5 1.800a12 12 0 0 0 5.7 5.700L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
        celular: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.500h2"/>',
        balao: '<path d="M21 12a8.5 8.5 0 0 1-12.6 7.400L3 21l1.6-5.200A8.5 8.5 0 1 1 21 12z"/>',
        carta: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7.5 8 6 8-6"/>',
        chave: '<circle cx="8" cy="15.5" r="4.5"/><path d="m11.3 12.3 8.7-8.700M16 7.500l3 3"/>',
        cadeado: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.500V7a4 4 0 0 1 8 0v3.5"/>',
        aberto: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.500V7a4 4 0 0 1 7.7-1.5"/>',
        camera: '<path d="M4 7.500h3.500L9 5h6l1.5 2.500H20a1.5 1.5 0 0 1 1.5 1.500v9.500A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.500V9A1.5 1.5 0 0 1 4 7.500z"/><circle cx="12" cy="13.3" r="3.7"/>',
        prancheta: '<rect x="5" y="4.5" width="14" height="17" rx="2.5"/><path d="M9 3h6v3.500H9zM9 12h6M9 16h4"/>',
        cartao: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6 15h4"/>',
        impressora: '<path d="M7 9V3h10v6M7 18H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="7" y="14.5" width="10" height="6.5" rx="1"/>',
        cesta: '<path d="M3 10h18l-2 10H5zM8 10l3-6M16 10l-3-6M9.5 14v3M14.5 14v3"/>',
        etiqueta: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><path d="M7.5 7.500h.01"/>',
        aperto: '<path d="m12 7-3.5 3.500a1.9 1.9 0 0 0 2.7 2.700L13 11.500l5 4.500M12 7l2-1.500h4L21 8M12 7 10 5.500H6L3 8v8l2.5.500M8 15.500l3 3M10.5 14l3 3.500M18 16l3-1V8M5.5 16.5 8 19"/>',
        trofeu: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 5.500H3.500C3.5 9 5 10.5 7.3 10.500M17 5.500h3.500c0 3.5-1.5 5-3.8 5M12 14v3.500M8 21h8M9.5 21c0-2 1-3.5 2.5-3.500s2.5 1.5 2.5 3.5"/>',
        medalha: '<circle cx="12" cy="15" r="6"/><path d="M8.5 10 5 3h5l2 4 2-4h5l-3.5 7"/>',
        olho: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
        olhonao: '<path d="M4 4l16 16M9.5 5.300A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.800M6 7.200A16 16 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 4-.8"/>',
        certo: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.700L16 9.5"/>',
        alerta: '<path d="M12 3.5 2.5 20h19zM12 10v4.500M12 17.300h.01"/>',
        info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500h.01"/>',
        proibido: '<circle cx="12" cy="12" r="9"/><path d="m5.8 5.8 12.4 12.4"/>',
        positivo: '<path d="M7 10.5 11 3a2.5 2.5 0 0 1 2.5 2.500V9H19a2 2 0 0 1 2 2.300l-1.2 7A2 2 0 0 1 17.8 20H7M3 10.500h4V20H3z"/>',
        negativo: '<path d="M17 13.5 13 21a2.5 2.5 0 0 1-2.5-2.500V15H5a2 2 0 0 1-2-2.300l1.2-7A2 2 0 0 1 6.2 4H17M21 13.500h-4V4h4z"/>',
        pasta: '<path d="M3 6a2 2 0 0 1 2-2h4.500l2 2.500H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
        banco: '<path d="M3 9.5 12 4l9 5.500zM5 10v8M9.7 10v8M14.3 10v8M19 10v8M3 20.500h18"/>',
        clipe: '<path d="m20 11-8.5 8.500a5 5 0 0 1-7-7L13 4a3.3 3.3 0 0 1 4.7 4.700l-8.5 8.500a1.7 1.7 0 0 1-2.4-2.400L14.5 7"/>',
        ampulheta: '<path d="M6 3h12M6 21h12M7.5 3c0 5 4.5 6 4.5 9s-4.5 4-4.5 9M16.5 3c0 5-4.5 6-4.5 9s4.5 4 4.5 9"/>',
        dado: '<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><path d="M8.5 8.500h.010M15.5 8.500h.010M12 12h.010M8.5 15.500h.010M15.5 15.500h.01"/>',
        lixo: '<path d="M4 6.500h16M9 6.500V4h6v2.500M6 6.5 7 21h10l1-14.500M10 11v6M14 11v6"/>',
        alvo: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
        elo: '<path d="M10 14a4.5 4.5 0 0 0 6.5.500l3-3a4.5 4.5 0 0 0-6.4-6.400L11.5 6.700M14 10a4.5 4.5 0 0 0-6.5-.500l-3 3a4.5 4.5 0 0 0 6.4 6.400l1.6-1.6"/>',
        voltar: '<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>',
        trocar: '<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>',
        novo: '<path d="M12 3l1.9 5.100L19 10l-5.1 1.900L12 17l-1.9-5.100L5 10l5.1-1.900zM19 16v4M17 18h4"/>',
        megafone: '<path d="M3 10v4a1 1 0 0 0 1 1h3l10 4.500V4.500L7 9H4a1 1 0 0 0-1 1zM8 15l1 5h3l-1-3.700M20 10v4"/>',
        monitor: '<rect x="3" y="4" width="18" height="12.5" rx="2"/><path d="M8.5 20.500h7M12 16.500v4"/>',
        sair: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9"/>',
        sol: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.500v2M12 19.500v2M2.5 12h2M19.5 12h2M5.3 5.300l1.4 1.400M17.3 17.300l1.4 1.400M5.3 18.700l1.4-1.400M17.3 6.700l1.4-1.4"/>',
        funil: '<path d="M3 4h18l-7 8.500V19l-4 2v-8.500z"/>', pausa: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>',
        cubo: '<path d="m12 3 8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>', camadas: '<path d="m12 3 9 5-9 5-9-5zM3 12.500l9 5 9-5M3 17l9 5 9-5"/>',
        mira: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.6"/><path d="M12 2v3.500M12 18.500V22M2 12h3.500M18.500 12H22"/>', sinal: '<path d="M4 20v-4M9.300 20v-8M14.700 20V8M20 20V4"/>',
        talher: '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7M17 14c-2 0-3-2-3-5s1.300-6 3-6z"/>', fogo: '<path d="M12 3c1 4 6 5.500 6 11a6 6 0 0 1-12 0c0-2.500 1.300-4 2.500-5 .3 1.800 1 2.600 2 3C10 8.500 10.500 5.500 12 3z"/>',
        menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', estrela: '<path d="m12 3 2.7 5.8 6.3.800-4.6 4.4 1.2 6.300L12 17.200l-5.6 3.100L7.6 14 3 9.600l6.3-.800z"/>'
    };
    const DE = {
        "📊": "barras", "📈": "grafico", "▥": "grafico", "◫": "painel", "▤": "quadro", "◷": "relogio", "☺": "pessoa", "⌂": "casa", "✚": "docmais", "✎": "lapis", "◈": "globo",
        "☎": "telefone", "◔": "pessoas", "⚙": "ajustes", "📘": "livro", "📒": "livro", "◉": "pessoa", "☀": "sol", "⇄": "trocar", "⏻": "sair", "☰": "menu", "▽": "funil", "▬": "barras",
        "🤝": "aperto", "🔎": "lupa", "📍": "local", "🏠": "casa", "🔔": "sino", "✅": "certo", "📇": "cracha", "💰": "moeda", "💵": "dinheiro", "❤": "coracao", "🏆": "trofeu",
        "👁": "olho", "👀": "olho", "🙈": "olhonao", "📄": "doc", "👤": "pessoa", "🧑‍💼": "cracha", "📷": "camera", "📸": "camera", "📅": "calendario", "🔒": "cadeado", "🔓": "aberto",
        "📋": "prancheta", "📐": "area", "📏": "area", "🏷": "etiqueta", "⬇": "baixar", "✔": "certo", "💳": "cartao", "🖨": "impressora", "🧺": "cesta", "🔑": "chave", "✉": "carta",
        "🗺": "mapa", "📲": "celular", "📱": "celular", "🌐": "globo", "📝": "lapis", "✏": "lapis", "👍": "positivo", "👎": "negativo", "🏗": "galpao", "🌾": "folha", "🥇": "medalha",
        "🥈": "medalha", "🥉": "medalha", "🏅": "medalha", "📤": "enviar", "📂": "pasta", "📁": "pasta", "📞": "telefone", "💬": "balao", "👥": "pessoas", "🎲": "dado", "⚠": "alerta",
        "🚪": "porta", "🚿": "banheira", "🚗": "carro", "🏢": "predio", "🏙": "predio", "🏦": "banco", "↩": "voltar", "📎": "clipe", "⏳": "ampulheta", "📨": "aviao", "📬": "carta",
        "🛏": "cama", "🧾": "doc", "🗑": "lixo", "🎯": "alvo", "🚫": "proibido", "✖": "proibido", "🔗": "elo", "ℹ": "info", "🆕": "novo", "✨": "novo", "📣": "megafone", "➕": "mais",
        "💻": "monitor", "⏸": "pausa", "🧮": "moeda", "🏡": "casa", "🔐": "cadeado", "🧑": "pessoa", "💼": "cracha", "📦": "pasta", "🔧": "ajustes", "📆": "calendario", "🕒": "relogio", "⏰": "relogio", "🎉": "novo", "🏖": "sol", "⭐": "estrela"
    };
    const PAGINA = { dashboard: "painel", negociacoes: "quadro", agenda: "calendario", indicadores: "grafico", clientes: "pessoas", construcoes: "casa", cadastros: "docmais", propostas: "doc", portais: "globo",
        interesses: "coracao", corretores: "cracha", comissoes: "porcento", financeiro: "dinheiro", gestor: "moeda", settings: "ajustes", tutoriais: "livro", hoje: "sol", conta: "pessoa" };
    Object.assign(DE, window.SKL_MARCA.icones); Object.assign(PAGINA, window.SKL_MARCA.paginas); // símbolos próprios de outra linha (Vendas)
    Object.assign(D, window.SKL_MARCA.desenhos);
    const CLASSE = { "🥇": " ico-ouro", "🥈": " ico-prata", "🥉": " ico-bronze" };
    const chaves = Object.keys(DE).sort((a, b) => b.length - a.length);
    const RE = new RegExp("(?:" + chaves.join("|") + ")\\uFE0F?", "gu");
    const FORA = "textarea,script,style,svg,iframe,.ico-t,[contenteditable],.leaflet-container,#indImpressao,#finImpressao,#fiscalRelatorio,#areaImpressao,#areaRecibo,.sem-icone";
    const NS = "http://www.w3.org/2000/svg";
    function icone(nome, original) {
        const i = document.createElement("i");
        i.className = "ico-c" + (CLASSE[original] || "");
        const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "ico"); s.setAttribute("aria-hidden", "true"); s.innerHTML = D[nome];
        const t = document.createElement("span"); t.className = "ico-t"; t.setAttribute("aria-hidden", "true"); t.textContent = original;
        i.append(s, t); return i;
    }
    function texto(n) {
        const p = n.parentElement, v = n.nodeValue;
        if (!p || !v || !v.trim()) return;
        // gráfico (texto de SVG não aceita ícone): parceiro de fora vira "Parc."
        if (p.namespaceURI === NS) { if (v.includes("🤝")) n.nodeValue = v.replace(/🤝\s*/g, "Parc. "); return; }
        // documentos ficam como são; só os botões de baixar/imprimir em volta deles ganham ícone
        const fora = p.closest(FORA); if (fora && !(p.closest("button") && fora.matches("#indImpressao,#finImpressao,#fiscalRelatorio"))) return;
        // menus: o ícone sai da página que o botão abre (% e $ também viram ícone aqui)
        const b = v.trim().length < 3 && p.matches("span,.ct-ico") && p.closest("[data-page],.conta-menu [data-go],[data-aba],.corretor-tabs button");
        if (b && p === b.firstElementChild) {
            const nome = PAGINA[b.dataset.page || b.dataset.go || b.dataset.aba];
            if (nome) { n.replaceWith(icone(nome, v)); return; }
        }
        RE.lastIndex = 0; if (!RE.test(v)) return;
        RE.lastIndex = 0; // o matchAll parte do lastIndex: sem zerar, não acharia o símbolo e a troca entraria em laço
        if (p.tagName === "OPTION") { if (p.hasAttribute("value")) n.nodeValue = v.replace(RE, "").trim() + (v.startsWith("🤝") && p.closest("#pgCorrSel") ? " (parceiro)" : ""); return; }
        if (/^\s*▥ Quadro/.test(v)) { const q = document.createDocumentFragment(); q.append(icone("quadro", "▥"), v.replace(/^\s*▥/, "")); n.replaceWith(q); return; }
        const f = document.createDocumentFragment(); let u = 0;
        for (const m of v.matchAll(RE)) { if (m.index > u) f.append(v.slice(u, m.index)); f.append(icone(DE[m[0].replace("\uFE0F", "")], m[0].replace("\uFE0F", ""))); u = m.index + m[0].length; }
        if (u < v.length) f.append(v.slice(u));
        n.replaceWith(f);
    }
    function varrer(el) {
        if (el.nodeType === 3) return texto(el);
        if (el.nodeType !== 1 || el.closest("textarea,script,style,.ico-t,[contenteditable]")) return;
        for (const c of [ el, ...el.querySelectorAll("[placeholder]") ]) { const h = c.getAttribute("placeholder"); if (h) { RE.lastIndex = 0; const l = h.replace(RE, "").trim(); if (l !== h) c.setAttribute("placeholder", l); } }
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), l = []; while (w.nextNode()) l.push(w.currentNode);
        l.forEach(texto);
    }
    function ligar() {
        varrer(document.body);
        new MutationObserver(ms => { for (const m of ms) { if (m.type === "characterData") texto(m.target); else m.addedNodes.forEach(varrer); } })
            .observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ligar); else ligar();
    window.SKLIcones = { nomes: Object.keys(D), icone };
})();
