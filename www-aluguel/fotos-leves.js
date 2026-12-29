// Fotos sem estourar a memória do celular (29/12/2026, Cerrado: "ao tentar cadastrar fotos no imóvel ele sai").
// O iPhone fecha a página quando ela gasta memória demais. Uma foto de 12 a 48 megapixels ocupa de 50 a 190 MB depois de aberta,
// não importa o tamanho em que aparece na tela. Por isso:
//   preparar(file)   reduz a foto assim que é escolhida (uma por vez), já com a marca d'água, e faz uma miniatura para a tela;
//   fundo(el, url)   põe a foto de fundo só enquanto o elemento está perto da área visível, e tira quando sai de vista;
//   rascunho         guarda o cadastro aberto no aparelho (IndexedDB): se a página cair, dá para continuar de onde parou.
window.SKLFotos = (() => {
    const MAX_PX = 1920, QUALIDADE = 0.88, MINI_PX = 360;

    async function abrir(file) {
        if (window.createImageBitmap) {
            try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { /* tenta pelo <img> */ }
        }
        const url = URL.createObjectURL(file);
        try {
            return await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error("foto não abriu")); i.src = url; });
        } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    }
    async function reduzir(file, max, qualidade) {
        const foto = await abrir(file);
        const escala = Math.min(1, max / Math.max(foto.width, foto.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(foto.width * escala)); c.height = Math.max(1, Math.round(foto.height * escala));
        c.getContext("2d").drawImage(foto, 0, 0, c.width, c.height);
        // o Safari só devolve a memória da foto e do canvas quando mandam soltar
        if (foto.close) foto.close(); else foto.src = "";
        const blob = await new Promise(r => c.toBlob(r, "image/jpeg", qualidade));
        c.width = c.height = 0;
        if (!blob) throw new Error("foto não pôde ser reduzida");
        return { blob, reduziu: escala < 1 };
    }
    async function preparar(file) {
        let pronto = file;
        const marca = window.SKLMarcaDagua;
        if (marca && marca.ativa()) pronto = await marca.preparar(file);
        else if (/^image\//.test(file.type || "image/")) {
            try {
                const { blob, reduziu } = await reduzir(file, MAX_PX, QUALIDADE);
                if (reduziu || blob.size < file.size) {
                    pronto = new File([ blob ], (file.name || "foto").replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg", lastModified: Date.now() });
                }
            } catch { /* formato que o navegador não abre (ex.: HEIC no Chrome): sobe como veio */ }
        }
        let mini = null;
        try { mini = (await reduzir(pronto, MINI_PX, 0.8)).blob; } catch { /* sem miniatura */ }
        return montar(pronto, mini);
    }
    function montar(file, mini, extra) {
        const previewUrl = URL.createObjectURL(file);
        return { file, mini, previewUrl, miniUrl: mini ? URL.createObjectURL(mini) : previewUrl, pronta: true,
            rid: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), ...(extra || {}) };
    }
    function soltar(itens) {
        (itens || []).forEach(i => [ i.previewUrl, i.miniUrl ].forEach(u => { if (u) URL.revokeObjectURL(u); }));
    }

    // ---------- foto de fundo só perto da tela ----------
    const alvos = new WeakMap();
    const vigia = "IntersectionObserver" in window ? new IntersectionObserver(entradas => {
        entradas.forEach(e => {
            const a = alvos.get(e.target);
            if (!a) return;
            a.perto = e.isIntersecting;
            if (a.perto) aplicar(e.target, a);
            else {
                if (a.posta) { e.target.style.backgroundImage = ""; a.posta = false; }
                if (!e.target.isConnected) vigia.unobserve(e.target);
            }
        });
    }, { rootMargin: "500px 300px", scrollMargin: "500px 300px" }) : null;
    async function aplicar(el, a) {
        if (a.posta || a.buscando) return;
        a.buscando = true;
        let url = "";
        try { url = typeof a.url === "function" ? await a.url() : a.url; } catch { /* sem foto agora */ }
        a.buscando = false;
        if (!url || alvos.get(el) !== a || (vigia && !a.perto)) return;
        el.style.backgroundImage = `url("${url}")`;
        a.posta = true;
        if (a.aoPor) { a.aoPor(); a.aoPor = null; }
    }
    function fundo(el, url, aoPor) {
        if (!el || !url) return;
        const a = { url, aoPor, perto: false, posta: false, buscando: false };
        alvos.set(el, a);
        if (vigia) { vigia.unobserve(el); vigia.observe(el); } else aplicar(el, a);
    }

    // ---------- cadastro guardado no aparelho ----------
    let banco = null;
    function abrirBanco() {
        if (!banco) {
            banco = new Promise((ok, erro) => {
                const p = indexedDB.open("skl_imovel_rascunho", 1);
                p.onupgradeneeded = () => p.result.createObjectStore("itens");
                p.onsuccess = () => ok(p.result);
                p.onerror = () => erro(p.error);
            });
            banco.catch(() => { banco = null; });
        }
        return banco;
    }
    async function usar(modo, fazer) {
        const db = await abrirBanco();
        return new Promise((ok, erro) => {
            const t = db.transaction("itens", modo);
            const pedido = fazer(t.objectStore("itens"));
            t.oncomplete = () => ok(pedido ? pedido.result : undefined);
            t.onerror = t.onabort = () => erro(t.error);
        });
    }
    const chaveFoto = (dono, rid) => `${dono}|foto|${rid}`;
    const rascunho = {
        guardar: (dono, dados) => usar("readwrite", s => s.put(dados, `${dono}|dados`)),
        guardarFoto: (dono, item) => usar("readwrite", s => s.put({ file: item.file, mini: item.mini, nome: item.file.name }, chaveFoto(dono, item.rid))),
        ler: dono => usar("readonly", s => s.get(`${dono}|dados`)),
        lerFoto: (dono, rid) => usar("readonly", s => s.get(chaveFoto(dono, rid))),
        apagar: dono => usar("readwrite", s => s.delete(IDBKeyRange.bound(`${dono}|`, `${dono}|\uffff`)))
    };

    return { preparar, montar, soltar, fundo, rascunho };
})();
