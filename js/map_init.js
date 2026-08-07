// =========================================
// 1. CONFIGURAÇÃO DO MAPA
// =========================================

// Limites de arrasto (maxBounds) - Equilibrados!
// Baixamos o Sul para -15.0. Isso dá o respiro exato para o Piauí ficar no centro da tela
// sem o Leaflet bater no "chão invisível" e empurrar o mapa para baixo.
var limitesDeArrasto = [[-15.0, -48.0], [5.0, -36.0]];

// Margem para celular (telas mais finas e altas exigem um respiro um pouco maior)
if (window.innerWidth <= 600) {
    limitesDeArrasto = [[-16.0, -48.0], [8.0, -36.0]];
}

const map = L.map('map', {
    zoomControl: false,
    maxZoom: 21,
    minZoom: 6,
    maxBounds: limitesDeArrasto, // Trava o arraste na nova caixa equilibrada
    maxBoundsViscosity: 1.0 
}).fitBounds([[-12.5, -45.5], [-2.5, -40.5]]); // Centraliza exatamente onde você configurou!

var hash = new L.Hash(map);

// =========================================
// 2. CAMADAS BASE
// =========================================
const osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 21,
    maxNativeZoom: 19,
    // Assinatura padronizada e profissional
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors | Desenvolvido por Lucas Mendes'
});

const satelliteLayer = L.tileLayer('http://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', {
    maxZoom: 21,
    subdomains: ['mt0','mt1','mt2','mt3'],
    // Assinatura padronizada e profissional com símbolo de copyright correto
    attribution: 'Imagens &copy; Google | Desenvolvido por Lucas Mendes'
});

osmLayer.addTo(map);

const baseMaps = {
    "OpenStreetMap": osmLayer,
    "Satélite Google": satelliteLayer
};

L.control.scale({imperial: false, position: 'bottomright'}).addTo(map);

// ===================================================================
// MOTOR DE ATUALIZAÇÃO DE LEGENDA DINÂMICA (MAPAS DE CALOR)
// ===================================================================
map.on('zoomend', function() {
    let zoomAtual = map.getZoom();
    let precisaAtualizar = false;
    
    for (let id in allLayers) {
        let conf = allLayers[id].config;
        
        // Verifica se é um mapa de calor na nuvem
        if (conf.tipo === "pmtiles" && conf.legendBaseUrl) {
            // Trava a legenda nos limites (evita erro 404 se o usuário der zoom até o nível 21)
            let zoomLegenda = Math.min(Math.max(zoomAtual, 6), conf.maxNativeZoom);
            let novoIcone = `${conf.legendBaseUrl}legenda_z${zoomLegenda}.png`;
            
            if (conf.legendIcon !== novoIcone) {
                conf.legendIcon = novoIcone;
                // Só redesenha a caixinha se a camada estiver ativada na tela
                if (map.hasLayer(allLayers[id].layer)) {
                    precisaAtualizar = true;
                }
            }
        }
    }
    
    if (precisaAtualizar) {
        atualizarLegenda();
    }
});