// Páginas que o cliente final abre (portal.html e imovel.html) no visual novo: liga o tema e dá desenho aos símbolos daqui.
window.SKL_MARCA = Object.assign({ visual: "novo", cor_barra: { dia: "#0b2a5c", noite: "#0d1a30" } }, window.SKL_MARCA, {
  icones: { "🏠": "casap", "🔑": "chavep", "🛠": "ferramentap", "👁": "olhop", "🔒": "cadeadop", "📷": "camerap", "🖨": "impressorap", "❤": "coracaocheio", "♡": "coracaop" },
  desenhos: {
    casap: '<path d="M4 11 12 4l8 7M6 9.500V20h12V9.500M10 20v-6h4v6"/>', chavep: '<circle cx="8" cy="15" r="4.500"/><path d="m11.500 11.500 8-8M16 7l3 3M13.500 9.500l2 2"/>',
    ferramentap: '<path d="M14.500 6.500a4.500 4.500 0 0 1 6-3l-3 3 1 2 2 1 3-3a4.500 4.500 0 0 1-6 6L9 21a2.300 2.300 0 0 1-3.300-3.300l8.800-8.700" transform="scale(.92)"/>',
    olhop: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>', cadeadop: '<rect x="5" y="11" width="14" height="9.500" rx="2.500"/><path d="M8 11V8a4 4 0 0 1 8 0v3M12 15v2"/>',
    camerap: '<path d="M4 8h3l1.500-2.500h7L17 8h3a1 1 0 0 1 1 1v9.500a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.500" r="3.500"/>', impressorap: '<path d="M7 9V4h10v5M7 17H4v-7h16v7h-3M7 14h10v6H7z"/>',
    coracaop: '<path d="M12 20S3.500 14.800 3.500 9A4.600 4.600 0 0 1 12 6.700 4.600 4.600 0 0 1 20.500 9C20.500 14.800 12 20 12 20z"/>', coracaocheio: '<path fill="currentColor" d="M12 20S3.500 14.800 3.500 9A4.600 4.600 0 0 1 12 6.700 4.600 4.600 0 0 1 20.500 9C20.500 14.800 12 20 12 20z"/>' } });
