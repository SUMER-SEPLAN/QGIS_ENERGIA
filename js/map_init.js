// =========================================
// 1. CONFIGURAÇÃO DO MAPA
// =========================================
var initialBounds = [[-18, -60], [10, -30]];
if (window.innerWidth <= 600) {
    initialBounds = [[-16, -62], [4, -23]];
}

const map = L.map('map', {
    zoomControl: false,
    maxZoom: 21,
    minZoom: 6,
    maxBounds: initialBounds,
    maxBoundsViscosity: 1.0 
}).fitBounds([[-12.5, -45.5], [-2.5, -40.5]]);

var hash = new L.Hash(map);

// =========================================
// 2. CAMADAS BASE (OTIMIZADAS PARA CARREGAMENTO RÁPIDO)
// =========================================
const osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 21,
    maxNativeZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors | Dev: Lucas Mendes',
    
    /* --- OTIMIZAÇÃO DE CARREGAMENTO --- */
    keepBuffer: 4,          // Mantém 4 "camadas" de azulejos invisíveis ao redor da tela já carregadas
    updateWhenIdle: false,  // Força o download ENQUANTO você arrasta (não espera você soltar o mouse)
    updateInterval: 150     // Tempo de atualização mais agressivo (o padrão é 200ms)
});

const satelliteLayer = L.tileLayer('http://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', {
    maxZoom: 21,
    subdomains: ['mt0','mt1','mt2','mt3'],
    attribution: 'Imagens © Google | Dev: Lucas Mendes',
    
    /* --- OTIMIZAÇÃO DE CARREGAMENTO --- */
    keepBuffer: 6,          // Imagens de satélite pesam mais, então deixamos um buffer ainda maior
    updateWhenIdle: false, 
    updateInterval: 150    
});

osmLayer.addTo(map);

const baseMaps = {
    "OpenStreetMap": osmLayer,
    "Satélite Google": satelliteLayer
};