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
// 2. CAMADAS BASE
// =========================================
const osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 21,
    maxNativeZoom: 19,
    // Use &copy; para o símbolo de copyright e um separador bonito
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors | Desenvolvido por Lucas Mendes'
});

const satelliteLayer = L.tileLayer('http://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', {
    maxZoom: 21,
    subdomains: ['mt0','mt1','mt2','mt3'],
    // Fica mais limpo assim
    attribution: 'Imagens © Google | Dev: Lucas Mendes'
});

osmLayer.addTo(map);

const baseMaps = {
    "OpenStreetMap": osmLayer,
    "Satélite Google": satelliteLayer
};

L.control.scale({imperial: false, position: 'bottomright'}).addTo(map);