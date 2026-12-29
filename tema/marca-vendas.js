// liga os temas Dia/Noite em Vendas (só no link do Unificado; a Base e os clientes não têm este arquivo)
window.SKL_MARCA = { visual: "novo",
  icones: { "◈": "cubo", "⌖": "alvo", "◎": "mira", "▦": "camadas", "📶": "sinal", "🗓": "calendario", "🍽": "talher", "🔥": "fogo", "✦": "novo", "⤴": "enviar", "♙": "pessoas" },
  paginas: { lots: "mapa", units: "predio", requests: "prancheta", users: "pessoas", plan: "etiqueta", payment: "cartao", banking: "banco", commissions: "porcento", audit: "relogio", reports: "barras" } };
// no celular o menu é uma faixa que desliza: a tela escolhida fica sempre à vista
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("#mainNav .nav-button"), n = b && b.parentElement;
  if (n && n.scrollWidth > n.clientWidth) n.scrollTo({ left: b.offsetLeft - n.offsetLeft - (n.clientWidth - b.offsetWidth) / 2, behavior: "smooth" });
});
