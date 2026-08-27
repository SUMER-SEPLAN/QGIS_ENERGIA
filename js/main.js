window.municipiosFiltrados = []; // Guarda os municípios digitados
window.initialBounds = [[-12.5, -45.5], [-2.5, -40.5]];
var groupedControl;
var searchControl;
var searchLayerGroup = new L.LayerGroup(); 
var activeLegends = {}; 
var allLayers = {}; 
var gruposAbertos = new Set(); 
var lastScrollPos = 0; // Memória do Scroll
var carouselStates = {}; // Nova variável para controlar os slides

let popupIntervalo = null;
let popupImagensAtual = [];
let galeriaIntervalo = null;
let galeriaImagens = [];
let galeriaIndice = 0;

// ===================================================================
// MOTOR DE FILTRO ESPACIAL VIA ATRIBUTOS (CORTE NA RAIZ DO JSON)
// ===================================================================
window.filtrarGeoJsonPorMunicipios = function(rawData, config) {
    if (!config.munFilterEnabled || typeof locaisSelecionados === 'undefined' || locaisSelecionados.length === 0) {
        return rawData;
    }
    
    let filteredFeatures = rawData.features.filter(f => {
        let chaveEncontrada = Object.keys(f.properties).find(k => k.toLowerCase() === config.searchField.toLowerCase());
        let valor = chaveEncontrada ? f.properties[chaveEncontrada] : null;
        if (!valor) return false;
        
        let valorNorm = String(valor).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
        return locaisSelecionados.some(mun => {
            let munNorm = String(mun).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
            return munNorm === valorNorm;
        });
    });

    return { type: "FeatureCollection", features: filteredFeatures };
};

// ===================================================================
// FUNÇÕES GERAIS DE MENU
// ===================================================================

function adicionarIconesMenuCamadas() {
    const limparNuclear = (texto) => {
        if (!texto) return "";
        return texto.toString().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
    };

    const labelsMenu = document.querySelectorAll('.leaflet-control-layers-overlays label span');

    for (let id in allLayers) {
        const config = allLayers[id].config;
        if (config.menuVisible === false) continue;

        const nomeAlvo = limparNuclear(config.label);

        for (let labelHTML of labelsMenu) {
            const textoHTML = labelHTML.textContent;
            if (textoHTML === "..." || textoHTML.trim() === "") continue;

            if (limparNuclear(textoHTML) === nomeAlvo) {
                if (labelHTML.querySelector('.layer-options-btn')) continue; 

                if (config.styleConfig && config.styleConfig.mode !== "advanced") {
                    if (!labelHTML.querySelector('.layer-icon')) {
                        const icon = criarIconeCamada(config);
                        if (icon) labelHTML.insertBefore(icon, labelHTML.firstChild);
                    }
                }

                const btnOpts = document.createElement('span');
                btnOpts.className = 'layer-options-btn';
                btnOpts.title = "Opções e Informações";
                btnOpts.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" style="vertical-align: middle; margin-bottom: 2px;">
                    <circle cx="12" cy="4" r="2.5" fill="currentColor"></circle>
                    <circle cx="12" cy="12" r="2.5" fill="currentColor"></circle>
                    <circle cx="12" cy="20" r="2.5" fill="currentColor"></circle>
                </svg>`;
                btnOpts.onclick = (e) => {
                    e.preventDefault(); 
                    e.stopPropagation(); 
                    abrirMenuDownload(e, config.id);
                };
                labelHTML.appendChild(btnOpts);
                break;
            }
        }
    }
}

function criarIconeCamada(config) {
    const style = config.styleConfig.style;
    if (!style) return null;
    
    const container = document.createElement('span');
    container.className = 'layer-icon';
    container.style.display = 'inline-block';
    container.style.marginRight = '8px';
    container.style.verticalAlign = 'middle';
    
    if (config.iconUrl && config.isPoint) {
        const img = document.createElement('img');
        img.src = config.iconUrl;
        img.style.width = '20px';
        img.style.height = '20px';
        img.style.verticalAlign = 'middle';
        container.appendChild(img);
        return container;
    }
    
    if (config.isPoint) {
        const circle = document.createElement('span');
        circle.style.display = 'inline-block';
        circle.style.width = '12px';
        circle.style.height = '12px';
        circle.style.borderRadius = '50%';
        circle.style.backgroundColor = style.fillColor || '#999';
        circle.style.border = `${style.weight || 1}px solid ${style.color || '#000'}`;
        circle.style.verticalAlign = 'middle';
        container.appendChild(circle);
        return container;
    }
    
    if (style.fillColor === 'transparent' || style.fillOpacity === 0) {
        const line = document.createElement('span');
        line.style.display = 'inline-block';
        line.style.width = '20px';
        line.style.height = '3px'; 
        line.style.backgroundColor = style.color || '#000';
        line.style.verticalAlign = 'middle';
        line.style.marginBottom = '2px'; 
        container.appendChild(line);
        return container;
    }
    
    const square = document.createElement('span');
    square.style.display = 'inline-block';
    square.style.width = '14px';
    square.style.height = '14px';
    square.style.backgroundColor = style.fillColor || '#999';
    square.style.border = `${style.weight || 1}px solid ${style.color || '#000'}`;
    square.style.verticalAlign = 'middle';
    square.style.opacity = style.fillOpacity !== undefined ? style.fillOpacity : 1;
    container.appendChild(square);
    return container;
}

// ===================================================================
// DADOS DO PARQUET HEATMAP - LISTA DO MENU
// ===================================================================
if (typeof _ATLAS_DATA !== 'undefined') {
    _ATLAS_DATA.push(
        {
            id: "calor_baixa",
            label: "Intensidade - Baixa Tensão",
            group: "Intensidade de Consumo kWh - 2024",
            tipo: "parquet",
            url: "data/consumo/postes_baixa.parquet",
            visible: false,
            menuVisible: true,
            ordem: [900]
        },
        {
            id: "calor_media",
            label: "Intensidade - Media Tensão",
            group: "Intensidade de Consumo kWh - 2024",
            tipo: "parquet",
            url: "data/consumo/postes_media.parquet",
            visible: false,
            menuVisible: true,
            ordem: [900]
        },
        {
            id: "calor_alta",
            label: "Intensidade - Alta Tensão",
            group: "Intensidade de Consumo kWh - 2024",
            tipo: "parquet",
            url: "data/consumo/postes_alta.parquet",
            visible: false,
            menuVisible: true,
            ordem: [900]
        }
    );
}

// ===================================================================
// GERENCIADOR DE POSIÇÃO DE LEGENDAS (NOVO)
// ===================================================================
function reposicionarLegendas() {
    const dynLeg = document.getElementById('dynamic-legend');
    const vecLeg = document.getElementById('map-legend-container');
    
    let currentBottom = 10; // Chão base da tela

    // 1. Legenda do Mapa de Calor sempre fica no chão (10px)
    if (dynLeg && dynLeg.classList.contains('active')) {
        dynLeg.style.bottom = currentBottom + 'px';
        // Soma a altura do card dinâmico + 15px de margem de respiro
        currentBottom += dynLeg.offsetHeight + 15; 
    }

    // 2. Legenda Vetorial (Imagens) sobe ou desce dependendo da de baixo
    if (vecLeg) {
        if (legendaAtual) { // Se ela tem alguma imagem renderizada
            vecLeg.style.bottom = currentBottom + 'px';
        } else {
            vecLeg.style.bottom = '10px'; // Reseta o estado pra evitar pulos
        }
    }
}

// ===================================================================
// BOOT DO ATLAS 
// ===================================================================
async function iniciarAtlas() {
    try {
        const tempoInicio = performance.now();

        if (map.getPane('tooltipPane')) map.getPane('tooltipPane').style.zIndex = 6000;
        if (map.getPane('popupPane'))   map.getPane('popupPane').style.zIndex = 7000;
        
        // Garante as animações CSS nas legendas dinâmicas
        const dynLeg = document.getElementById('dynamic-legend');
        if (dynLeg) {
            dynLeg.style.transition = "bottom 0.4s ease, left 0.3s ease, opacity 0.3s ease";
        }

        try {
            const respConfig = await fetch('js/config.json');
            if (respConfig.ok) {
                const conf = await respConfig.json();
                if (conf.title) document.title = conf.title;
                if (conf.title) {
                    const tituloBarra = document.getElementById('project-title');
                    if (tituloBarra) tituloBarra.innerText = conf.title.toUpperCase();
                }
                if (typeof verificarBotaoANM === 'function') verificarBotaoANM(conf);
                if (typeof adicionarBotaoSobre === 'function') adicionarBotaoSobre();
            }
        } catch (e) { console.warn("Config.json não encontrado ou com erro."); }

        if (typeof _ATLAS_DATA === 'undefined' || !_ATLAS_DATA) {
            console.error("ERRO CRÍTICO: Variável _ATLAS_DATA não encontrada.");
            return;
        }
        
        let listaConfig = _ATLAS_DATA;
        listaConfig.sort((a, b) => {
            const valorA = (a.ordem[0] * 1000) + (a.ordem[1] || 0);
            const valorB = (b.ordem[0] * 1000) + (b.ordem[1] || 0);
            return valorB - valorA;
        });

        listaConfig.forEach(config => {
            const paneName = `pane-${config.id}`;
            if (!map.getPane(paneName)) {
                map.createPane(paneName);
                let zIndex = 400 + (config.ordem[0] || 50) * 10;
                if (config.isPoint) zIndex += 2000; 
                map.getPane(paneName).style.zIndex = zIndex;
                if (!config.isPoint) map.getPane(paneName).style.pointerEvents = 'auto'; 
            }
        });

        if (groupedControl) map.removeControl(groupedControl);
        
        const options = { 
            collapsed: window.innerWidth < 768, 
            groupCheckboxes: false, 
            position: 'topright',
            exclusiveGroups: [] 
        };
        groupedControl = L.control.groupedLayers(baseMaps, {}, options).addTo(map);

        const originalUpdate = groupedControl._update;
        groupedControl._update = function () {
            const container = this._container.querySelector('.leaflet-control-layers-list');
            if (container && container.scrollTop > 0) lastScrollPos = container.scrollTop;
            originalUpdate.apply(this, arguments);
            if (listaConfig) {
                reordenarMenuVisualmente(listaConfig);
                restaurarEstadoGrupos();
                configurarClicksGrupos();
                adicionarIconesMenuCamadas();
                atualizarCoresDosGrupos(); 
            }
            const newContainer = this._container.querySelector('.leaflet-control-layers-list');
            if (newContainer) newContainer.scrollTop = lastScrollPos;
        };

        const containerMenu = groupedControl.getContainer();
        configurarBotaoMenu(containerMenu);
        configurarControleBusca();
        configurarControleLegenda();

        const camadasVisiveis = listaConfig.filter(c => c.visible);
        const camadasOcultas = listaConfig.filter(c => !c.visible);

        camadasVisiveis.forEach(config => configurarCamadaNoMenu(config));
        if (typeof reordenarMenuVisualmente === 'function') reordenarMenuVisualmente(listaConfig);

        await new Promise(resolve => {
            let index = 0;
            function renderizarProximaOculta() {
                if (index < camadasOcultas.length) {
                    configurarCamadaNoMenu(camadasOcultas[index]);
                    index++;
                    if (index % 5 === 0) setTimeout(renderizarProximaOculta, 15);
                    else renderizarProximaOculta();
                } else resolve();
            }
            renderizarProximaOculta();
        });

        if (typeof reordenarMenuVisualmente === 'function') reordenarMenuVisualmente(listaConfig);
        if (typeof configurarClicksGrupos === 'function') configurarClicksGrupos();

        const tempoFim = performance.now();
        const tempoTotalMs = (tempoFim - tempoInicio);
        const tempoRestante = Math.max(0, 2000 - tempoTotalMs);
        setTimeout(() => {
            const loader = document.getElementById('loader');
            if (loader) {
                loader.style.opacity = '0'; 
                setTimeout(() => loader.style.display = 'none', 500); 
            }
        }, tempoRestante);

        // CONTROLE DE CAMADAS LIGADAS E PARQUET
        map.on('overlayadd', function(e) {
            const idAtivado = Object.keys(allLayers).find(id => allLayers[id].config.label === e.name);
            if (!idAtivado) return;
            const config = allLayers[idAtivado].config;
            
            if (config.group === "Intensidade de Consumo kWh - 2024") {
                for (let id in allLayers) {
                    let outraCamada = allLayers[id];
                    if (outraCamada.config.group === "Intensidade de Consumo kWh - 2024" && outraCamada.config.label !== e.name) {
                        if (map.hasLayer(outraCamada.layer)) map.removeLayer(outraCamada.layer);
                        let labels = document.querySelectorAll('.leaflet-control-layers-overlays label');
                        labels.forEach(label => {
                            let span = label.querySelector('span');
                            let input = label.querySelector('input');
                            if (span && input && span.textContent.trim() === outraCamada.config.label.trim()) {
                                input.checked = false;
                            }
                        });
                    }
                }
            }

            if (config.tipo === "parquet") {
                carregarDadosParquet(config.url);
                const leg = document.getElementById('dynamic-legend');
                if(leg) {
                    leg.classList.add('active');
                    setTimeout(reposicionarLegendas, 50); // Recalcula posições
                }
            }

            if (config.exclusiveGroup && config.exclusiveGroup.trim() !== "") {
                const grupo = config.exclusiveGroup;
                setTimeout(() => {
                    for (let id in allLayers) {
                        const outra = allLayers[id];
                        if (id !== idAtivado && outra.config.exclusiveGroup === grupo && map.hasLayer(outra.layer)) {
                            map.removeLayer(outra.layer); 
                        }
                    }
                }, 0);
            }
            if (config.linkedLayers && config.linkedLayers.length > 0) {
                config.linkedLayers.forEach(linkId => {
                    const targetId = linkId.trim().toLowerCase();
                    if (allLayers[targetId] && !map.hasLayer(allLayers[targetId].layer)) {
                        map.addLayer(allLayers[targetId].layer);
                    }
                });
            }
            atualizarLegenda();
            atualizarCoresDosGrupos();
        });

        map.on('overlayremove', function(e) {
            const idDesativado = Object.keys(allLayers).find(id => allLayers[id].config.label === e.name);
            if (!idDesativado) return;
            const config = allLayers[idDesativado].config;

            if (config.tipo === "parquet") {
                desligarParquet();
            }

            if (config.linkedLayers && config.linkedLayers.length > 0) {
                setTimeout(() => {
                    config.linkedLayers.forEach(linkId => {
                        const targetId = linkId.trim().toLowerCase();
                        if (!isCamadaNecessaria(targetId, idDesativado)) {
                            if (allLayers[targetId] && map.hasLayer(allLayers[targetId].layer)) {
                                map.removeLayer(allLayers[targetId].layer);
                            }
                        }
                    });
                }, 0);
            }
            atualizarLegenda();
            atualizarCoresDosGrupos();
        });

        setTimeout(() => {
            if (typeof reordenarMenuVisualmente === 'function') reordenarMenuVisualmente(listaConfig);
            if (typeof configurarClicksGrupos === 'function') configurarClicksGrupos();
        }, 500);

        map.on('popupopen', function(e) {
            if (popupIntervalo) clearInterval(popupIntervalo);
            const popupNode = e.popup.getElement();
            if (!popupNode) return;
            const container = popupNode.querySelector('.mini-gallery-container');
            if (container) {
                const slides = container.querySelectorAll('.mini-gallery-slide');
                const dots = popupNode.querySelectorAll('.mini-dot');
                if (slides.length > 1) {
                    let indiceAtual = 0;
                    slides.forEach((s, i) => { if (s.classList.contains('active')) indiceAtual = i; });
                    popupIntervalo = setInterval(() => {
                        if(slides[indiceAtual]) slides[indiceAtual].classList.remove('active');
                        if(dots[indiceAtual]) dots[indiceAtual].classList.remove('active');
                        indiceAtual++;
                        if (indiceAtual >= slides.length) indiceAtual = 0;
                        if(slides[indiceAtual]) slides[indiceAtual].classList.add('active');
                        if(dots[indiceAtual]) dots[indiceAtual].classList.add('active');
                    }, 2500);
                }
            }
        });

        map.on('popupclose', function(e) {
            if (popupIntervalo) clearInterval(popupIntervalo);
            popupImagensAtual = [];
        });

    } catch (erro) { console.error("ERRO FATAL:", erro); }
}

function salvarEstadoGrupos() {
    const grupos = document.querySelectorAll('.leaflet-control-layers-group');
    grupos.forEach(g => {
        const nome = g.querySelector('.leaflet-control-layers-group-name');
        if (nome && g.classList.contains('aberto')) gruposAbertos.add(nome.innerText.replace(/[▼►]/g, "").trim());
    });
}

function restaurarEstadoGrupos() {
    const grupos = document.querySelectorAll('.leaflet-control-layers-group');
    grupos.forEach(g => {
        const nome = g.querySelector('.leaflet-control-layers-group-name');
        if (nome && gruposAbertos.has(nome.innerText.replace(/[▼►]/g, "").trim())) g.classList.add('aberto');
    });
}

function configurarClicksGrupos() {
    const grupos = document.querySelectorAll('.leaflet-control-layers-group');
    grupos.forEach(grupo => {
        const titulo = grupo.querySelector('.leaflet-control-layers-group-name');
        if (titulo && !titulo.classList.contains('has-clk')) {
            titulo.classList.add('has-clk');
            titulo.style.cursor = "pointer";
            const clone = titulo.cloneNode(true);
            titulo.parentNode.replaceChild(clone, titulo);
            clone.addEventListener('click', (e) => {
                e.preventDefault(); e.stopPropagation();
                const container = document.querySelector('.leaflet-control-layers-list');
                if(container) lastScrollPos = container.scrollTop;

                if (grupo.classList.contains('aberto')) {
                    grupo.classList.remove('aberto');
                    gruposAbertos.delete(clone.innerText.replace(/[▼►]/g, "").trim());
                } else {
                    grupo.classList.add('aberto');
                    gruposAbertos.add(clone.innerText.replace(/[▼►]/g, "").trim());
                }
            });
        }
    });
}

function isCamadaNecessaria(targetId, ignoreId) {
    for (let id in allLayers) {
        if (id === ignoreId) continue;
        if (map.hasLayer(allLayers[id].layer)) {
            const links = allLayers[id].config.linkedLayers;
            if (links && links.map(l => l.trim().toLowerCase()).includes(targetId)) return true;
        }
    }
    return false;
}

var marcadoresManuais = {}; 
var contadorMarcadores = 0;
var locaisSelecionados = [];
var maskLayerGroup = null; 

function adicionarTagBusca(texto, layerOriginal) {
    texto = String(texto).trim(); 
    if (locaisSelecionados.length >= 10) {
        alert("Você pode fixar no máximo 10 municípios no filtro ao mesmo tempo.");
        return;
    }
    if (locaisSelecionados.includes(texto)) return;

    locaisSelecionados.push(texto);
    atualizarTagsUI();
    aplicarFiltroOfuscamento();
    if (window.aplicarFiltroMunicipios) window.aplicarFiltroMunicipios();

    let polignoReal = null;
    for (let id in allLayers) {
        let ld = allLayers[id];
        if (!ld.layer || !ld.layer.eachLayer || ld.config.isRaster || ld.config.tipo === "parquet") continue;
        ld.layer.eachLayer(l => {
            if (ld.config.searchField && l.feature && l.feature.properties) {
                if (String(l.feature.properties[ld.config.searchField]).trim() === texto) polignoReal = l;
            }
        });
        if (polignoReal) break;
    }

    if (polignoReal && polignoReal.getBounds) map.flyToBounds(polignoReal.getBounds(), { padding: [50, 50], maxZoom: 12 });
    else if (layerOriginal && layerOriginal.getLatLng) map.flyTo(layerOriginal.getLatLng(), 14);
}

window.removerTagBusca = function(texto) {
    locaisSelecionados = locaisSelecionados.filter(t => t !== String(texto).trim());
    atualizarTagsUI();
    aplicarFiltroOfuscamento();
    if (window.aplicarFiltroMunicipios) window.aplicarFiltroMunicipios();
};

function atualizarTagsUI() {
    let container = document.getElementById('search-tags-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'search-tags-container';
        container.className = 'search-tags-container';
        document.getElementById('map').appendChild(container); 
    }
    container.innerHTML = '';
    
    locaisSelecionados.forEach(texto => {
        let tag = document.createElement('div');
        tag.className = 'search-tag';
        let span = document.createElement('span');
        span.innerText = texto;
        let btn = document.createElement('button');
        btn.innerHTML = '&times;';
        btn.title = 'Remover filtro';
        btn.onclick = function() { if (window.removerTagBusca) window.removerTagBusca(texto); };
        tag.appendChild(span);
        tag.appendChild(btn);
        container.appendChild(tag);
    });
}

function aplicarFiltroOfuscamento() {
    const temFiltroAtivo = locaisSelecionados.length > 0;

    if (!map.getPane('pane-mask')) {
        map.createPane('pane-mask');
        map.getPane('pane-mask').style.zIndex = 4500; 
        map.getPane('pane-mask').style.pointerEvents = 'none'; 
    }
    if (!maskLayerGroup) maskLayerGroup = L.layerGroup().addTo(map);
    maskLayerGroup.clearLayers(); 

    var featuresDestaque = [];
    var featuresOfuscadas = []; 

    for (let id in allLayers) {
        let layerData = allLayers[id];
        if (!layerData.layer || layerData.config.isRaster || layerData.config.tipo === "parquet") continue;

        let isMunFilterLayer = !!layerData.config.munFilterEnabled;

        if (!temFiltroAtivo) {
            if (layerData.layer.eachLayer) {
                layerData.layer.eachLayer(l => {
                    let estiloBase = l.options ? (l.options.originalStyle || layerData.config.styleConfig?.defaultStyle || {}) : {};
                    if (l.setStyle) l.setStyle(estiloBase);
                });
            }
            continue;
        }

        if (isMunFilterLayer) {
            let rawData = layerData.layer._rawGeoJsonData;
            if (!rawData || !rawData.features) continue;

            let campoBusca = layerData.config.searchField;

            if (layerData.layer.eachLayer) {
                layerData.layer.eachLayer(l => {
                    if (l.setStyle) l.setStyle({ fillOpacity: 0, color: 'transparent', weight: 0 });
                });
            }

            rawData.features.forEach(feat => {
                let match = false;
                if (feat.properties) {
                    let valor = feat.properties[campoBusca];
                    if (valor) {
                        let valorNorm = String(valor).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
                        match = locaisSelecionados.some(loc => String(loc).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim() === valorNorm);
                    }
                }

                if (match) featuresDestaque.push(feat);
                else featuresOfuscadas.push(feat);
            });
        } 
        else {
            if (layerData.layer.eachLayer) {
                layerData.layer.eachLayer(l => {
                    let estiloBase = l.options ? (l.options.originalStyle || layerData.config.styleConfig?.defaultStyle || {}) : {};
                    if (l.setStyle) l.setStyle(estiloBase);
                });
            }
        }
    }

    if (temFiltroAtivo) {
        if (featuresOfuscadas.length > 0) {
            maskLayerGroup.addLayer(L.geoJSON(featuresOfuscadas, { pane: 'pane-mask', style: { fillColor: '#ffffff', fillOpacity: 0.60, color: '#cccccc', weight: 1 }, interactive: false }));
        }
        if (featuresDestaque.length > 0) {
            maskLayerGroup.addLayer(L.geoJSON(featuresDestaque, { pane: 'pane-mask', style: { fillColor: 'transparent', fillOpacity: 0, color: '#1351B4', weight: 4 }, interactive: false }));
        }
    }
}

function configurarControleBusca() {
    searchLayerGroup.addTo(map);
    if (!map.getPane('pane-marcadores')) {
        map.createPane('pane-marcadores');
        map.getPane('pane-marcadores').style.zIndex = 9000;
    }
    
    searchControl = new L.Control.Search({
        layer: searchLayerGroup, propertyName: 'SEARCH_LABEL', marker: false, textPlaceholder: 'Busca... ou lat, lon',
        initial: false, zoom: null, autoType: false, minLength: 1, delayType: 100,
        moveToLocation: function(latlng, title, map) {},
        filterData: function(text, records) {
            var jsons = {}; 
            var textClean = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
            for(var key in records) {
                var keyClean = key.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
                if(keyClean.indexOf(textClean) > -1 ) jsons[key] = records[key];
            }
            return jsons;
        }
    });

    var originalSubmit = searchControl._handleSubmit;
    searchControl._handleSubmit = function() {
        var valor = this._input.value.trim();
        if (/[0-9]/.test(valor) && valor.includes(',')) {
            var limpo = valor.replace(/[()]/g, '');
            var partes = limpo.split(',');
            if (partes.length === 2) {
                var lat = parseFloat(partes[0].trim()); var lng = parseFloat(partes[1].trim());
                if (!isNaN(lat) && !isNaN(lng)) {
                    var latlng = L.latLng(lat, lng);
                    if (L.latLngBounds(initialBounds).contains(latlng)) {
                        var id = 'marker_' + (contadorMarcadores++);
                        var marker = L.marker(latlng, { pane: 'pane-marcadores' }).addTo(map);
                        var popupContent = `<div style="text-align:center;"><b>Coordenada:</b><br>${lat}, ${lng}<br><br><button onclick="removerMarcador('${id}')" style="background:#ff4d4d; color:white; border:none; padding:5px 10px; border-radius:4px; cursor:pointer;">Remover Ponto</button></div>`;
                        marker.bindPopup(popupContent).openPopup();
                        marcadoresManuais[id] = marker; map.flyTo(latlng, 16); this._input.blur(); return;
                    } else { alert("A coordenada está fora da área do mapa."); return; }
                }
            }
        }
        originalSubmit.call(this);
    };

    map.addControl(searchControl);
    setTimeout(function() {
        var inputElement = searchControl._input;
        if (inputElement) {
            inputElement.removeEventListener('keyup', searchControl._handleKeypress);
            inputElement.addEventListener('input', function(e) {
                var text = this.value;
                if (text.length === 0) {
                    searchControl._recordsCache = {}; searchControl._tooltip.innerHTML = ''; searchControl._hideTooltip(); return;
                }
                if (text.length >= searchControl.options.minLength) {
                    searchControl._recordsCache = {}; searchControl._fillRecordsCache();
                    var jsonret = searchControl._filterData(text, searchControl._recordsCache);
                    if (typeof searchControl._handleAutores === 'function') searchControl._handleAutores(jsonret);
                }
            });
        }
    }, 100);

    searchControl.on('search:locationfound', function(e) {
        searchControl.collapse();
        if (e.text) {
            let configAlvo = e.layer && e.layer.featureConfig ? e.layer.featureConfig : null;
            if (configAlvo && configAlvo.munFilterEnabled) {
                adicionarTagBusca(e.text, e.layer);
            } 
            else {
                map.flyTo(e.latlng, 19, { animate: true, duration: 4.1 }); 
                if (configAlvo) {
                    let layerData = allLayers[configAlvo.id];
                    if (layerData && layerData.layer && layerData.layer.eachLayer) {
                        let encontrou = null;
                        layerData.layer.eachLayer(l => {
                            if (l.feature && l.feature.properties) {
                                if (String(l.feature.properties[configAlvo.searchField]).trim() === e.text.trim()) {
                                    encontrou = l;
                                }
                            }
                        });
                        if (encontrou) {
                            map.once('moveend', function() {
                                if (layerData.layer.zoomToShowLayer) {
                                    layerData.layer.zoomToShowLayer(encontrou, function() {
                                        encontrou.openPopup();
                                    });
                                } else {
                                    encontrou.openPopup();
                                }
                                if (window.adicionarTagPonto) {
                                    let coord = encontrou.getLatLng ? encontrou.getLatLng() : e.latlng;
                                    window.adicionarTagPonto(e.text, coord);
                                }
                            });
                        }
                    }
                }
            }
        }
    });
}

window.removerMarcador = function(id) {
    if (marcadoresManuais[id]) { map.removeLayer(marcadoresManuais[id]); delete marcadoresManuais[id]; }
};

function configurarControleLegenda() {
    var legend = L.control({position: 'bottomleft'});
    legend.onAdd = function (map) {
        var div = L.DomUtil.create('div', 'info legend');
        div.id = 'map-legend-container';
        div.style.backgroundColor = '#ffffff'; div.style.padding = '8px'; div.style.borderRadius = '5px';
        div.style.boxShadow = '0 0 15px rgba(0,0,0,0.3)'; div.style.maxHeight = '400px'; div.style.overflowY = 'auto';
        div.style.minWidth = '50px'; div.style.minHeight = '50px';
        div.style.clipPath = 'circle(0px at 0% 100%)'; div.style.webkitClipPath = 'circle(0px at 0% 100%)';
        
        // NOVO: A transição controla também o bottom de forma fluida
        div.style.transition = 'clip-path 0.5s ease-in-out, -webkit-clip-path 0.5s ease-in-out, left 0.3s ease, bottom 0.4s ease';
        
        div.style.overflow = 'hidden';
        div.style.position = 'absolute';
        div.style.bottom = '10px';
        div.style.left = '10px';
        return div;
    };
    legend.addTo(map);
}

let legendaTimeout = null;
let legendaAtual = null;

function atualizarLegenda() {
    const div = document.getElementById('map-legend-container');
    if (!div) return;
    
    let novasLegendas = [];
    for (let id in allLayers) {
        if (map.hasLayer(allLayers[id].layer)) {
            const conf = allLayers[id].config;
            if (conf.legendIcon) novasLegendas.push(conf.legendIcon);
        }
    }
    const legendaString = novasLegendas.join(',');
    if (legendaString === legendaAtual) return;
    if (legendaTimeout) clearTimeout(legendaTimeout);
    
    if (novasLegendas.length === 0) { 
        fecharLegendaClipPath(div); 
        legendaAtual = null; 
        reposicionarLegendas(); // Volta pro lugar
        return; 
    }
    if (!legendaAtual && novasLegendas.length > 0) { 
        abrirLegendaClipPath(div, novasLegendas); 
        legendaAtual = legendaString; 
        reposicionarLegendas(); // Empurra se precisar
        setTimeout(reposicionarLegendas, 500); // Recalcula quando as imagens carregarem
        return; 
    }
    if (legendaAtual && novasLegendas.length > 0) { 
        trocarLegendaClipPath(div, novasLegendas); 
        legendaAtual = legendaString; 
        setTimeout(reposicionarLegendas, 550);
    }
}

function fecharLegendaClipPath(div) {
    div.style.clipPath = 'circle(0px at 0% 100%)'; div.style.webkitClipPath = 'circle(0px at 0% 100%)';
}

function abrirLegendaClipPath(div, legendas) {
    div.innerHTML = "";
    legendas.forEach(legendIcon => { div.innerHTML += `<div style="margin-top:5px; margin-bottom:5px;"><img src="${legendIcon}" style="max-width:220px; display:block;"></div>`; });
    legendaTimeout = setTimeout(() => { div.style.clipPath = 'circle(150% at 0% 100%)'; div.style.webkitClipPath = 'circle(150% at 0% 100%)'; }, 50);
}

function trocarLegendaClipPath(div, legendas) {
    div.style.clipPath = 'circle(0px at 0% 100%)'; div.style.webkitClipPath = 'circle(0px at 0% 100%)';
    legendaTimeout = setTimeout(() => {
        div.innerHTML = "";
        legendas.forEach(legendIcon => { div.innerHTML += `<div style="margin-top:5px; margin-bottom:5px;"><img src="${legendIcon}" style="max-width:220px; display:block;"></div>`; });
        legendaTimeout = setTimeout(() => { div.style.clipPath = 'circle(150% at 0% 100%)'; div.style.webkitClipPath = 'circle(150% at 0% 100%)'; }, 50);
    }, 500);
}

function configurarCamadaNoMenu(config) {
    try {
        let layerLeaflet;
        const paneName = `pane-${config.id}`;
        const ehRaster = (config.tipo === "raster") || (config.isRaster === true);
        const ehParquet = (config.tipo === "parquet");

        if (ehParquet) {
            layerLeaflet = L.featureGroup();
            layerLeaflet.dadosCarregados = true; 
        } else if (ehRaster) {
            const url = config.raster?.url || config.url; 
            const bounds = config.raster?.bounds || config.bounds; 
            if (!url || !bounds) return;
            layerLeaflet = L.imageOverlay(url, bounds, { pane: paneName, opacity: config.raster?.opacity ?? 1.0, interactive: false });
            layerLeaflet.dadosCarregados = true;
        } else if (config.isPoint) {
            if (typeof L.markerClusterGroup === 'function') {
                layerLeaflet = L.markerClusterGroup({
                    showCoverageOnHover: false, maxClusterRadius: 35, clusterPane: paneName,
                    iconCreateFunction: function(cluster) {
                        var childCount = cluster.getChildCount();
                        var c = ' marker-cluster-';
                        if (childCount < 10) c += 'small'; else if (childCount < 50) c += 'medium'; else c += 'large';
                        return new L.DivIcon({ html: '<div><span>' + childCount + '</span></div>', className: 'marker-cluster' + c, iconSize: new L.Point(40, 40) });
                    }
                });
            } else {
                layerLeaflet = L.geoJSON(null, { pane: paneName });
            }
            layerLeaflet.dadosCarregados = false;
        } else {
            layerLeaflet = L.geoJSON(null, { pane: paneName });
            layerLeaflet.dadosCarregados = false;
        }

        allLayers[config.id] = { layer: layerLeaflet, config: config };

        if (config.menuVisible !== false) {
            if (config.group && config.group.trim() !== "") {
                groupedControl.addOverlay(layerLeaflet, config.label, config.group);
            } else {
                groupedControl.addOverlay(layerLeaflet, config.label);
            }
        }

        if (config.visible) {
            setTimeout(() => {
                if (!ehRaster && !ehParquet) carregarDadosReais(layerLeaflet, config);
                layerLeaflet.addTo(map);
            }, 150);
        }

        layerLeaflet.on('add', function() {
            if (!this.dadosCarregados && !ehRaster && !ehParquet) {
                carregarDadosReais(this, config);
            }
        });

    } catch (erro) {
        console.error(`[ERRO CRÍTICO] Falha ao construir a camada: ${config.label}`, erro);
    }
}

async function carregarDadosReais(layerLeaflet, config) {
    try {
        const res = await fetch(config.url);
        if (!res.ok) throw new Error(`Falha HTTP ${res.status}`);
        const geojsonData = await res.json();
        
        layerLeaflet._rawGeoJsonData = geojsonData;
        layerLeaflet._layerDataConfig = config;

        let dadosParaRenderizar = window.filtrarGeoJsonPorMunicipios(geojsonData, config);

        const paneName = `pane-${config.id}`;
        const calcularEstilo = (feature) => {
            let finalStyle = { pane: paneName, weight: 0, color: "transparent", fillOpacity: 1 };
            if (config.styleConfig.mode === "simple") {
                const s = config.styleConfig.style;
                finalStyle.fillColor = s.fillColor; 
                if (s.color) finalStyle.color = s.color; 
                if (s.weight !== undefined) finalStyle.weight = s.weight; 
                if (s.fillOpacity !== undefined) finalStyle.fillOpacity = s.fillOpacity;
            } else if (config.styleConfig.mode === "advanced") {
                const propName = config.styleConfig.prop; 
                const regras = config.styleConfig.rules; 
                let valor = feature.properties[propName];
                if (valor === undefined) {
                    const key = Object.keys(feature.properties).find(k => k.toLowerCase() === propName.toLowerCase());
                    if (key) valor = feature.properties[key];
                }
                let matchFound = false;
                for (let regra of regras) {
                    if (regra.filterType === "null" && (valor === null || valor === "")) { matchFound = true; Object.assign(finalStyle, regra.style); break; }
                    if (regra.filterType === "not_null" && valor !== null && valor !== "") { matchFound = true; Object.assign(finalStyle, regra.style); break; }
                    if (regra.filterType === "equal" && String(valor) === String(regra.value)) { matchFound = true; Object.assign(finalStyle, regra.style); break; }
                    if (regra.filterType === "range" && valor !== null) { 
                        let valNum = parseFloat(String(valor).replace(',', '.'));
                        if (!isNaN(valNum) && valNum >= regra.min && valNum <= regra.max) { matchFound = true; Object.assign(finalStyle, regra.style); break; } 
                    }
                }
                if (!matchFound && config.styleConfig.defaultStyle) Object.assign(finalStyle, config.styleConfig.defaultStyle);
            }
            return finalStyle;
        };

        if (config.searchEnabled && config.searchField) { 
            const searchFeatures = geojsonData.features.map(f => {
                const searchableFeat = JSON.parse(JSON.stringify(f));
                searchableFeat.properties.SEARCH_LABEL = f.properties[config.searchField] || "";
                return searchableFeat;
            });
            const searchGeoJson = L.geoJSON(searchFeatures, {
                pointToLayer: (f, ll) => {
                    return L.circleMarker(ll, { radius: 0, stroke: false, fill: false, interactive: false, pane: 'shadowPane' });
                },
                onEachFeature: (feature, layer) => {
                    layer.featureConfig = config; 
                },
                style: { opacity: 0, fillOpacity: 0, color: 'transparent', weight: 0 }
            });
            searchLayerGroup.addLayer(searchGeoJson);
        }

        if (config.isPoint && typeof L.markerClusterGroup === 'function') {
            const pointsLayer = L.geoJSON(dadosParaRenderizar, {
                pointToLayer: (feature, latlng) => {
                    const style = calcularEstilo(feature);
                    if (config.iconUrl) return L.marker(latlng, { icon: L.icon({ iconUrl: config.iconUrl, iconSize: [24, 24], iconAnchor: [12, 12], popupAnchor: [0, -12] }), pane: paneName });
                    return L.circleMarker(latlng, { ...style, radius: 6, weight: 1, color: style.color === "transparent" ? "#fff" : style.color });
                },
                onEachFeature: (feature, layer) => {
                    layer.featureConfig = config; 
                    configurarPopupLimpo(feature, layer, config.popupFields);
                    if (config.tooltipField && feature.properties && feature.properties[config.tooltipField]) {
                        layer.bindTooltip(String(feature.properties[config.tooltipField]), { direction: 'top', offset: [0, -10], opacity: 0.9 });
                    }
                }
            });
            layerLeaflet.addLayer(pointsLayer);
            layerLeaflet._geoJsonLayer = pointsLayer; 
        } else {
            layerLeaflet.options.style = calcularEstilo;
            layerLeaflet.options.onEachFeature = (feature, layer) => {
                layer.options.originalStyle = calcularEstilo(feature);
                layer.featureConfig = config;
                configurarPopupLimpo(feature, layer, config.popupFields);
                if (config.tooltipField && feature.properties && feature.properties[config.tooltipField]) {
                    layer.bindTooltip(String(feature.properties[config.tooltipField]), { sticky: true, direction: 'auto', className: 'custom-tooltip' });
                }
            };
            layerLeaflet.addData(dadosParaRenderizar);
        }
        layerLeaflet.dadosCarregados = true;
    } catch (err) { console.warn(`Erro: ${config.label}`, err); }
}

function configurarPopupLimpo(feature, layer, camposPermitidos) {
    if (feature.properties) {
        if (layer.options) layer.options.interactive = true; 
        let configLayer = layer.featureConfig;
        if (!configLayer) {
            for(let id in allLayers) {
                let r = allLayers[id].layer;
                if(r === layer || (r.hasLayer && r.hasLayer(layer))) { configLayer = allLayers[id].config; break; }
            }
        }

        const limpar = (texto) => {
            if (!texto) return "";
            return String(texto).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
        };

        let html = '<div style="max-height: 300px; overflow-y: auto; overflow-x: hidden; word-break: break-word; white-space: normal;">';
        let dadosEncontrados = 0;
        let htmlTabela = '<table style="width:100%; border-collapse:collapse;">';
        
        if (camposPermitidos && Object.keys(camposPermitidos).length > 0) {
            if (camposPermitidos["_popup_desativado_"]) return;
            for (let campoReal in camposPermitidos) {
                let alvo = limpar(campoReal);
                let chaveEncontrada = Object.keys(feature.properties).find(k => limpar(k) === alvo);
                if (chaveEncontrada) {
                    let valor = feature.properties[chaveEncontrada];
                    let config = camposPermitidos[campoReal]; 
                    if (typeof config === 'string') config = { alias: config, tipo: 'inline_label' };
                    let valorParaExibir = valor;
                    let isVazio = (valor === null || valor === undefined || String(valor).trim() === "");
                    if (isVazio) valorParaExibir = '<span style="color:#999; font-style:italic;">sem informação</span>';
                    else if (typeof valor === 'number' && !Number.isInteger(valor)) valorParaExibir = valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
                    
                    dadosEncontrados++;
                    let styleVal = config.destaque ? "font-weight:bold; font-size:1.1em; color:#007bff;" : "";
                    
                    if (config.tipo === 'no_label') htmlTabela += `<tr><td colspan="2" style="text-align:center; ${styleVal}">${valorParaExibir}</td></tr>`;
                    else htmlTabela += `<tr><td style="padding:4px; border-bottom:1px solid #eee; color:#666; width:40%; vertical-align:top;"><strong>${config.alias}</strong></td><td style="padding:4px; border-bottom:1px solid #eee; ${styleVal} white-space:pre-wrap; word-break:break-word; vertical-align:top;">${valorParaExibir}</td></tr>`;
                }
            }
        }
        
        if (dadosEncontrados === 0) {
            htmlTabela = '<table style="width:100%; border-collapse:collapse;">';
            if (camposPermitidos && Object.keys(camposPermitidos).length > 0) htmlTabela += '<tr><td colspan="2" style="background:#fff3cd; color:#856404; padding:5px; font-size:10px; text-align:center;">⚠️ Exibindo dados brutos (verifique config)</td></tr>';
            for (let prop in feature.properties) {
                let valor = feature.properties[prop];
                if (valor !== null && valor !== undefined && String(valor).trim() !== "") {
                    dadosEncontrados++;
                    htmlTabela += `<tr><td style="padding:4px; border-bottom:1px solid #eee; color:#666;"><strong>${prop}</strong></td><td style="padding:4px; border-bottom:1px solid #eee;">${valor}</td></tr>`;
                }
            }
        }
        htmlTabela += '</table>';

        let htmlImagens = "";
        if (configLayer && configLayer.manualImageKey && configLayer.manualImagesMap) {
            let valorChave = feature.properties[configLayer.manualImageKey];
            let valorString = String(valorChave || "").trim().toLowerCase(); 
            let dadosImagem = null;
            if (configLayer.manualImagesMap) {
                for (let chaveJSON in configLayer.manualImagesMap) {
                    if (chaveJSON.trim().toLowerCase() === valorString) { dadosImagem = configLayer.manualImagesMap[chaveJSON]; break; }
                }
                if (!dadosImagem) {
                    let alvoImg = limpar(valorChave);
                    for (let chaveJSON in configLayer.manualImagesMap) {
                        if (limpar(chaveJSON) === alvoImg) { dadosImagem = configLayer.manualImagesMap[chaveJSON]; break; }
                    }
                }
            }
            if (dadosImagem) {
                let listaImagens = (Array.isArray(dadosImagem)) ? dadosImagem : [dadosImagem];
                if (listaImagens.length > 0) {
                    popupImagensAtual = listaImagens; 
                    let dadosStr = JSON.stringify(listaImagens).replace(/"/g, '&quot;');
                    htmlImagens += `<div class="mini-gallery-container" onclick="abrirGaleria(${dadosStr})" title="Clique para ampliar">`;
                    listaImagens.forEach((img, idx) => { let activeClass = (idx === 0) ? 'active' : ''; htmlImagens += `<div class="mini-gallery-slide ${activeClass}" style="background-image: url('${img}');"></div>`; });
                    htmlImagens += `</div>`;
                    if (listaImagens.length > 1) {
                        htmlImagens += `<div class="mini-gallery-dots">`;
                        listaImagens.forEach((_, idx) => { let activeClass = (idx === 0) ? 'active' : ''; htmlImagens += `<div class="mini-dot ${activeClass}"></div>`; });
                        htmlImagens += `</div>`;
                    }
                }
            }
        }
        html += htmlImagens + htmlTabela + '</div>';
        if (dadosEncontrados > 0 || htmlImagens !== "") layer.bindPopup(html, { maxWidth: 320, className: 'custom-popup', closeButton: true, autoPan: true });
    }
}

window.atualizarCoresDosGrupos = function() {
    const grupos = document.querySelectorAll('.leaflet-control-layers-group');
    grupos.forEach(grupo => {
        const titulo = grupo.querySelector('.leaflet-control-layers-group-name');
        if (!titulo) return;
        const checkboxes = grupo.querySelectorAll('input[type="checkbox"]');
        let temAtivo = false;
        checkboxes.forEach(chk => { if (chk.checked) temAtivo = true; });
        if (temAtivo) titulo.classList.add('grupo-ativo');
        else titulo.classList.remove('grupo-ativo');
    });
};

function configurarBotaoMenu(container) {
    if (!container) return;
    L.DomEvent.disableClickPropagation(container); L.DomEvent.disableScrollPropagation(container);
    if (!container.querySelector('.navicon')) container.insertAdjacentHTML('afterbegin', '<div class="navicon"><div></div></div>');
    const navIcon = container.querySelector('.navicon');
    if (navIcon) navIcon.addEventListener('click', function(e) { e.preventDefault(); e.stopPropagation(); container.classList.toggle('is-open'); });
}

function reordenarMenuVisualmente(listaConfig) {
    const container = document.querySelector('.leaflet-control-layers-overlays');
    if (!container) return;
    const gruposMovidos = new Set();
    listaConfig.forEach(config => {
        if (config.group && config.group.trim() !== "") {
            if (!gruposMovidos.has(config.group)) {
                const titulos = container.querySelectorAll('.leaflet-control-layers-group-name');
                for (let t of titulos) {
                    if (t.innerText.replace(/[▼►]/g, "").trim() === config.group.trim()) {
                        container.appendChild(t.closest('.leaflet-control-layers-group'));
                        gruposMovidos.add(config.group); break;
                    }
                }
            }
        } else {
            const labels = container.querySelectorAll('label');
            for (let l of labels) { if (l.innerText.trim() === config.label.trim()) { container.appendChild(l); break; } }
        }
    });
}

window.moverSlide = function(id, direcao, total) {
    if (typeof carouselStates[id] === 'undefined') carouselStates[id] = 0;
    let atual = carouselStates[id]; let novo = atual + direcao;
    if (novo < 0) novo = total - 1; if (novo >= total) novo = 0;
    carouselStates[id] = novo;
    const track = document.getElementById('track_' + id); const counter = document.getElementById('count_' + id);
    if (track) track.style.transform = `translateX(-${novo * 100}%)`;
    if (counter) counter.innerText = `${novo + 1}/${total}`;
};

window.abrirGaleria = function(imagens) {
    if (!Array.isArray(imagens)) imagens = [imagens];
    galeriaImagens = imagens; galeriaIndice = 0;
    const modal = document.getElementById('gallery-modal');
    const containerSlides = document.getElementById('gallery-slides');
    const containerDots = document.getElementById('gallery-dots');
    containerSlides.innerHTML = ''; containerDots.innerHTML = '';
    imagens.forEach((imgSrc, index) => {
        const slide = document.createElement('div');
        slide.className = index === 0 ? 'gallery-slide active' : 'gallery-slide';
        const img = document.createElement('img'); img.src = imgSrc; img.draggable = false; 
        adicionarZoomPan(img);
        slide.appendChild(img); containerSlides.appendChild(slide);
        const dot = document.createElement('div');
        dot.className = index === 0 ? 'gallery-dot active' : 'gallery-dot';
        dot.onclick = function(e) { e.stopPropagation(); irParaSlide(index); }; 
        containerDots.appendChild(dot);
    });
    modal.style.display = 'block';
    pararTimerGaleria();
    if (imagens.length > 1) { containerDots.style.display = 'flex'; iniciarTimerGaleria(); } else { containerDots.style.display = 'none'; }
};

window.fecharGaleria = function() { document.getElementById('gallery-modal').style.display = 'none'; pararTimerGaleria(); };

window.irParaSlide = function(index) {
    const slides = document.querySelectorAll('.gallery-slide');
    const dots = document.querySelectorAll('.gallery-dot');
    const imgAnterior = slides[galeriaIndice].querySelector('img');
    if(imgAnterior) resetarImagem(imgAnterior);
    slides.forEach(s => s.classList.remove('active')); dots.forEach(d => d.classList.remove('active'));
    let proximo = index;
    if (proximo >= slides.length) proximo = 0; if (proximo < 0) proximo = slides.length - 1;
    galeriaIndice = proximo;
    if(slides[proximo]) slides[proximo].classList.add('active');
    if(dots[proximo]) dots[proximo].classList.add('active');
    pararTimerGaleria(); iniciarTimerGaleria();
};

function iniciarTimerGaleria() {
    if (galeriaImagens.length <= 1) return;
    galeriaIntervalo = setInterval(() => { irParaSlide(galeriaIndice + 1); }, 2500);
}
function pararTimerGaleria() { if (galeriaIntervalo) clearInterval(galeriaIntervalo); }

function adicionarZoomPan(img) {
    let scale = 1; let pointX = 0; let pointY = 0; let startX = 0; let startY = 0; let panning = false;
    const setTransform = () => { img.style.transform = `translate(${pointX}px, ${pointY}px) scale(${scale})`; };
    img.addEventListener('wheel', function(e) {
        e.preventDefault(); pararTimerGaleria();
        const scaleSensitivity = 0.1; const delta = -Math.sign(e.deltaY); const oldScale = scale;
        scale += delta * scaleSensitivity;
        if (scale < 1) scale = 1; if (scale > 5) scale = 5;
        if (scale > 1) {
            const rect = img.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2; const centerY = rect.top + rect.height / 2;
            const mouseX = e.clientX - centerX; const mouseY = e.clientY - centerY;
            const factor = scale / oldScale;
            pointX -= mouseX * (factor - 1); pointY -= mouseY * (factor - 1);
        } else { pointX = 0; pointY = 0; }
        setTransform();
    });
    let evCache = []; let prevDiff = -1;
    img.onpointerdown = function(e) {
        e.preventDefault(); pararTimerGaleria(); evCache.push(e);
        if (evCache.length === 1 && scale > 1) { panning = true; startX = e.clientX - pointX; startY = e.clientY - pointY; img.style.cursor = 'grabbing'; img.style.transition = 'none'; }
    };
    img.onpointermove = function(e) {
        const index = evCache.findIndex(ev => ev.pointerId === e.pointerId);
        if (index >= 0) evCache[index] = e;
        if (evCache.length === 2) {
            const curDiff = Math.hypot(evCache[0].clientX - evCache[1].clientX, evCache[0].clientY - evCache[1].clientY);
            if (prevDiff > 0) {
                const diff = curDiff - prevDiff;
                scale += diff * 0.01;
                if (scale < 1) scale = 1; if (scale > 5) scale = 5;
                if(scale === 1) { pointX = 0; pointY = 0; }
                setTransform();
            }
            prevDiff = curDiff; return;
        }
        if (panning && scale > 1 && evCache.length === 1) { e.preventDefault(); pointX = e.clientX - startX; pointY = e.clientY - startY; setTransform(); }
    };
    const pointerUpHandler = function(e) {
        const index = evCache.findIndex(ev => ev.pointerId === e.pointerId);
        if (index >= 0) evCache.splice(index, 1);
        if (evCache.length < 2) prevDiff = -1;
        if (evCache.length === 0) { panning = false; img.style.cursor = 'grab'; img.style.transition = 'transform 0.1s linear'; if(scale <= 1) { scale = 1; pointX = 0; pointY = 0; setTransform(); } }
    };
    img.onpointerup = pointerUpHandler; img.onpointercancel = pointerUpHandler; img.onpointerout = pointerUpHandler; img.onpointerleave = pointerUpHandler;
    let lastTap = 0;
    img.addEventListener('click', function(e) {
        const currentTime = new Date().getTime(); const tapLength = currentTime - lastTap; pararTimerGaleria();
        if (tapLength < 300 && tapLength > 0) { if (scale > 1) { scale = 1; pointX = 0; pointY = 0; } else { scale = 2.5; } setTransform(); }
        lastTap = currentTime;
    });
}

function resetarImagem(img) { img.style.transform = `translate(0px, 0px) scale(1)`; }

const modalEl = document.getElementById('gallery-modal');
if (modalEl) {
    modalEl.addEventListener('click', function(e) {
        const classe = e.target.classList;
        if (e.target.id === 'gallery-modal' || classe.contains('gallery-container') || classe.contains('gallery-slides') || classe.contains('gallery-slide') || classe.contains('close-modal')) { fecharGaleria(); }
    });
}

function verificarBotaoANM(configGlobal) {
    if (configGlobal && configGlobal.title) {
        if (configGlobal.title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes("mineracao")) criarBotaoANM();
    }
}

function criarBotaoANM() {
    const sidebar = document.createElement('div');
    sidebar.id = 'anm-sidebar'; sidebar.className = 'anm-sidebar';
    sidebar.innerHTML = `<iframe src="https://sistemas.anm.gov.br/SCM/Extra/site/admin/dadosProcesso.aspx"></iframe>`;
    document.body.appendChild(sidebar);

    const btn = document.createElement('div');
    btn.className = 'anm-search-btn'; btn.title = "Consultar Processo ANM";
    btn.onclick = function() {
        const side = document.getElementById('anm-sidebar');
        if (side.classList.contains('open')) { side.classList.remove('open'); btn.classList.remove('open'); } else { side.classList.add('open'); btn.classList.add('open'); }
    };
    const mapDiv = document.getElementById('map');
    if (mapDiv) mapDiv.appendChild(btn);
}

map.on('dragstart', function() {
    map.eachLayer(function(layer) { if (layer.closeTooltip) layer.closeTooltip(); });
    document.querySelectorAll('.leaflet-interactive').forEach(function(el) { el.style.pointerEvents = 'none'; });
});

map.on('dragend', function() {
    document.querySelectorAll('.leaflet-interactive').forEach(function(el) { el.style.pointerEvents = ''; });
});

const dropdownHtml = `<div id="download-dropdown" class="download-dropdown"></div>`;
if (!document.getElementById('download-dropdown')) document.body.insertAdjacentHTML('beforeend', dropdownHtml);

let camadaAlvoDownload = null;

function abrirMenuDownload(e, layerId) {
    const dropdown = document.getElementById('download-dropdown');
    const config = allLayers[layerId].config; 
    if (dropdown.style.display === 'block' && camadaAlvoDownload === layerId) { dropdown.style.display = 'none'; camadaAlvoDownload = null; return; }
    camadaAlvoDownload = layerId;
    
    const ehCamadaVisual = config.isRaster === true || config.tipo === "raster" || config.tipo === "parquet";
    
    let htmlContent = "";
    if (!ehCamadaVisual) {
        htmlContent += `<div class="dl-header">BAIXAR DADOS COMO:</div>
                        <div class="dl-item" onclick="executarDownload('geojson')">📄 GeoJSON (.geojson)</div>
                        <div class="dl-item" onclick="executarDownload('kml')">📍 Google Earth (.kml)</div>
                        <div class="dl-item" onclick="executarDownload('xlsx')">📗 Excel (.xlsx)</div>
                        <div class="dl-item" onclick="executarDownload('csv')">📊 Planilha (.csv)</div>`;
    }
    
    let temInfo = config.infoFonte || config.infoData || config.infoDesc;
    if (temInfo) {
        if (!ehCamadaVisual) htmlContent += `<div style="border-top:1px solid #eee; margin: 4px 0;"></div>`;
        htmlContent += `<div class="dl-header" style="background:#f9f9f9;">INFORMAÇÕES:</div>`;
        if (config.infoFonte) htmlContent += `<div class="info-item"><b>Fonte:</b> ${config.infoFonte}</div>`;
        if (config.infoData) htmlContent += `<div class="info-item"><b>Atualização:</b> ${config.infoData}</div>`;
        if (config.infoDesc) htmlContent += `<div class="info-item"><b>Desc:</b> ${config.infoDesc}</div>`;
    }
    
    if (ehCamadaVisual && !temInfo) {
        htmlContent += `<div class="info-item" style="font-style:italic; text-align:center; padding-top:10px;">Camada visual<br>Sem informações extras.</div>`;
    }
    
    dropdown.innerHTML = htmlContent;

    const menuLeaflet = document.querySelector('.leaflet-control-layers');
    if (menuLeaflet && dropdown.parentNode !== menuLeaflet) menuLeaflet.appendChild(dropdown);
    dropdown.style.display = 'block';
    
    let posX = e.clientX; let posY = e.clientY;
    const larguraMenu = dropdown.offsetWidth || 180; const alturaMenu = dropdown.offsetHeight || 150;
    if (posX + larguraMenu > window.innerWidth) posX = e.clientX - larguraMenu - 5;
    if (posY + alturaMenu > window.innerHeight) posY = e.clientY - alturaMenu - 5;
    dropdown.style.left = posX + 'px'; dropdown.style.top = posY + 'px';
    
    const fecharMenu = (evt) => {
        dropdown.style.display = 'none';
        document.removeEventListener('click', fecharMenu);
        const containerLayers = document.querySelector('.leaflet-control-layers');
        if (containerLayers) containerLayers.removeEventListener('click', fecharMenu);
    };
    setTimeout(() => {
        document.addEventListener('click', fecharMenu);
        const containerLayers = document.querySelector('.leaflet-control-layers');
        if (containerLayers) containerLayers.addEventListener('click', fecharMenu);
    }, 10);
}

function executarDownload(formato) {
    if (!camadaAlvoDownload) return;
    const camadaInfo = allLayers[camadaAlvoDownload];
    const config = camadaInfo.config;
    if (!camadaInfo.layer.dadosCarregados) { alert("Para exportar os dados, ative a camada no mapa primeiro para carregá-los da base."); return; }
    const rawGeoJson = camadaInfo.layer.toGeoJSON();
    let camposPermitidos = config.popupFields || {};
    const isDesativado = camposPermitidos["_popup_desativado_"];
    const limpa = (texto) => String(texto).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
    let mapaChaves = {};
    if (!isDesativado) { for (let cReal in camposPermitidos) mapaChaves[limpa(cReal)] = camposPermitidos[cReal].alias || cReal; }
    
    let featuresFiltradas = []; let arrayParaPlanilha = []; 
    rawGeoJson.features.forEach(feat => {
        let newProps = {};
        if (!isDesativado && Object.keys(mapaChaves).length > 0) {
            for (let propOrig in feat.properties) {
                let pLimpo = limpa(propOrig);
                if (mapaChaves[pLimpo]) newProps[mapaChaves[pLimpo]] = feat.properties[propOrig];
            }
        } else {
            if(isDesativado) newProps = {"Aviso": "Dados restritos."}; else newProps = feat.properties;
        }
        featuresFiltradas.push({ type: "Feature", geometry: feat.geometry, properties: newProps });
        let itemPlanilha = { ...newProps };
        if (feat.geometry && feat.geometry.type === "Point") {
            itemPlanilha["Latitude"] = feat.geometry.coordinates[1];
            itemPlanilha["Longitude"] = feat.geometry.coordinates[0];
        }
        arrayParaPlanilha.push(itemPlanilha);
    });

    const finalGeoJson = { type: "FeatureCollection", features: featuresFiltradas };
    const fileName = config.id + "_dados";

    try {
        if (formato === 'geojson') {
            const blob = new Blob([JSON.stringify(finalGeoJson, null, 2)], {type: "application/json"});
            salvarArquivo(blob, fileName + ".geojson");
        } 
        else if (formato === 'kml') {
            if (typeof tokml !== 'undefined') {
                const kmlString = tokml(finalGeoJson);
                const blob = new Blob([kmlString], {type: "application/vnd.google-earth.kml+xml"});
                salvarArquivo(blob, fileName + ".kml");
            } else alert("Biblioteca KML não carregou. Verifique sua conexão com a internet.");
        }
        else if (formato === 'csv') {
            const csvStr = converterParaCSV(arrayParaPlanilha);
            const blob = new Blob(["\uFEFF" + csvStr], {type: "text/csv;charset=utf-8;"});
            salvarArquivo(blob, fileName + ".csv");
        }
        else if (formato === 'xlsx') {
            if (typeof XLSX !== 'undefined') {
                const ws = XLSX.utils.json_to_sheet(arrayParaPlanilha);
                const wb = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb, ws, "Dados_Filtrados");
                XLSX.writeFile(wb, fileName + ".xlsx");
            } else alert("Biblioteca do Excel não carregou. Verifique sua conexão com a internet.");
        }
    } catch (err) { alert("Erro ao exportar os dados."); console.error(err); }
    document.getElementById('download-dropdown').style.display = 'none';
}

function salvarArquivo(blob, nome) {
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = nome;
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
}

function converterParaCSV(arr) {
    if (arr.length === 0) return "Nenhum dado encontrado";
    const chaves = Object.keys(arr[0]); const cabecalho = chaves.join(";") + "\n";
    const linhas = arr.map(obj => {
        return chaves.map(k => {
            let val = obj[k];
            if (val === null || val === undefined) return "";
            val = String(val).replace(/"/g, '""'); if (val.search(/("|,|\n|;)/g) >= 0) val = `"${val}"`; return val;
        }).join(";");
    }).join("\n");
    return cabecalho + linhas;
}

window.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        const loader = document.getElementById('loader');
        if (loader) { loader.style.opacity = '0'; setTimeout(() => { loader.style.display = 'none'; }, 500); }
    }, 3000);
});

const contextMenu = document.createElement('div');
contextMenu.className = 'custom-context-menu';
contextMenu.innerHTML = `
    <div class="context-menu-item" id="copy-coords">
        <span>📋 Copiar Coordenadas</span>
    </div>
`;
document.body.appendChild(contextMenu);

let pontoClicado = null;

map.on('contextmenu', function(e) {
    pontoClicado = e.latlng;
    contextMenu.style.display = 'block';
    contextMenu.style.left = e.containerPoint.x + 'px';
    contextMenu.style.top = (e.containerPoint.y + 84) + 'px'; 
});

document.addEventListener('click', function() {
    contextMenu.style.display = 'none';
});

document.getElementById('copy-coords').addEventListener('click', function() {
    if (pontoClicado) {
        const texto = `${pontoClicado.lat.toFixed(6)}, ${pontoClicado.lng.toFixed(6)}`;
        navigator.clipboard.writeText(texto).then(() => {
            const aviso = document.createElement('div');
            aviso.innerText = "Coordenadas copiadas!";
            aviso.style = "position:fixed; bottom:20px; left:50%; transform:translateX(-50%); background:#1351B4; color:white; padding:10px 20px; border-radius:20px; z-index:6000; font-size:12px;";
            document.body.appendChild(aviso);
            setTimeout(() => aviso.remove(), 2000);
        }).catch(err => { console.error('Erro ao copiar: ', err); });
    }
});

window.aplicarFiltroMunicipios = function() {
    for (let id in allLayers) {
        let item = allLayers[id];
        let config = item.config;
        let layerLeaflet = item.layer;

        if (config && config.munFilterEnabled && !config.isRaster && layerLeaflet.dadosCarregados && config.tipo !== "heatmap_parquet") {
            let rawData = layerLeaflet._rawGeoJsonData;
            if (!rawData) continue;

            let dadosFiltrados = window.filtrarGeoJsonPorMunicipios(rawData, config);

            if (config.isPoint && typeof L.markerClusterGroup === 'function') {
                let geoJsonLayer = layerLeaflet._geoJsonLayer;
                if (geoJsonLayer) {
                    layerLeaflet.clearLayers(); 
                    geoJsonLayer.clearLayers(); 
                    geoJsonLayer.addData(dadosFiltrados); 
                    layerLeaflet.addLayer(geoJsonLayer); 
                }
            } else {
                layerLeaflet.clearLayers(); 
                layerLeaflet.addData(dadosFiltrados); 
            }
        }
    }
};

// ===================================================================
// MOTOR PARQUET HEATMAP 
// ===================================================================

let parquetN = 0;
let parquetLatArr = new Float64Array(0);
let parquetLngArr = new Float64Array(0);
let parquetConsumoArr = new Float32Array(0);

const PISO_PCT = 0.20;
const TETO_PCT = 0.995;
const GAMMA = 1.0;
const CELL_K = 1.0;

let globalHeatLayer = null;
let parquetTemPontosVisiveis = false;
let parquetBinsAtual = new Map();
let parquetCellAtual = 1;
let parquetMinWAtual = 0;
let parquetAmpWAtual = 1;

let parquetWasmInit = null;
let parquetRead = null;
let arrowTableFromIPC = null;
let parquetCarregamentoAtual = 0;
let parquetFramePending = false;

const fmtNumHeat = num => Math.round(num).toLocaleString('pt-BR');
const cellSizeDeg = (zoom, raioPx) => (raioPx * 360) / (256 * Math.pow(2, zoom)) * CELL_K;

const percentil = (ordenado, p) => {
    if (!ordenado.length) return 0;
    const idx = Math.min(Math.floor((ordenado.length - 1) * p), ordenado.length - 1);
    return ordenado[idx];
};

const kWhNaPosicao = (t) => {
    const norm = Math.pow(Math.min(Math.max(t, 0), 1), 1 / GAMMA);
    return Math.expm1(parquetMinWAtual + norm * parquetAmpWAtual);
};

const pesoDaCelula = (soma) => {
    if (parquetAmpWAtual === 0) return 1.0; 
    const norm = Math.min(Math.max((Math.log1p(soma) - parquetMinWAtual) / parquetAmpWAtual, 0), 1);
    return Math.pow(norm, GAMMA);
};

function criarHeatLayerOtimizado(options) {
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ctxOptions) {
        if (type === '2d') ctxOptions = Object.assign({ willReadFrequently: true }, ctxOptions);
        return originalGetContext.call(this, type, ctxOptions);
    };
    const layer = L.heatLayer([], options).addTo(map);
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    return layer;
}

async function carregarDadosParquet(arquivoParquet) {
    parquetCarregamentoAtual++;
    const carregamento = parquetCarregamentoAtual;

    if (globalHeatLayer) {
        map.removeLayer(globalHeatLayer);
        globalHeatLayer = null;
    }
    parquetN = 0;
    parquetBinsAtual.clear();
    parquetTemPontosVisiveis = false;
    
    const tooltipEl = document.getElementById('hover-tooltip');
    const lblCount = document.getElementById('visible-count');
    if(tooltipEl) tooltipEl.classList.add('hidden');
    if(lblCount) lblCount.innerText = 'Carregando...';

    try {
        if (!parquetWasmInit) {
            const parquetWasm = await import("https://cdn.jsdelivr.net/npm/parquet-wasm@0.5.0/esm/arrow1.js");
            parquetWasmInit = parquetWasm.default;
            parquetRead = parquetWasm.readParquet;
            
            const arrow = await import("https://cdn.jsdelivr.net/npm/apache-arrow@16.0.0/+esm");
            arrowTableFromIPC = arrow.tableFromIPC;
            
            await parquetWasmInit("https://cdn.jsdelivr.net/npm/parquet-wasm@0.5.0/esm/arrow1_bg.wasm");
        }

        const res = await fetch(arquivoParquet);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const parquetBytes = new Uint8Array(await res.arrayBuffer());
        const wasmTable = parquetRead(parquetBytes);
        const table = arrowTableFromIPC(wasmTable.intoIPCStream());

        if (carregamento !== parquetCarregamentoAtual) return;

        const colGeometry = table.getChild("geometry");
        const colConsumo = table.getChild("Consumo_Total");

        const numRows = table.numRows;
        const latBuf = new Float64Array(numRows);
        const lngBuf = new Float64Array(numRows);
        const consumoBuf = new Float32Array(numRows);
        let validCount = 0;

        for (let i = 0; i < numRows; i++) {
            const wkb = colGeometry.get(i);
            if (!wkb) continue;
            const view = new DataView(wkb.buffer, wkb.byteOffset, wkb.byteLength);
            const isLittleEndian = view.getUint8(0) === 1;
            const lng = view.getFloat64(5, isLittleEndian);
            const lat = view.getFloat64(13, isLittleEndian);
            const consumo = colConsumo.get(i);
            if (!isNaN(lat) && !isNaN(lng) && !isNaN(consumo)) {
                latBuf[validCount] = lat;
                lngBuf[validCount] = lng;
                consumoBuf[validCount] = consumo;
                validCount++;
            }
        }

        parquetN = validCount;
        parquetLatArr = latBuf.subarray(0, parquetN);
        parquetLngArr = lngBuf.subarray(0, parquetN);
        parquetConsumoArr = consumoBuf.subarray(0, parquetN);

        if (parquetN) {
            globalHeatLayer = criarHeatLayerOtimizado({
                radius: 16, blur: 12, minOpacity: 0.05, max: 1.0,
                gradient: { 0.0: '#0000ff', 0.35: '#00ffff', 0.6: '#00ff00', 0.8: '#ffff00', 1.0: '#ff0000' }
            });
            map.off('moveend zoomend', agendarAtualizacaoParquet);
            map.on('moveend zoomend', agendarAtualizacaoParquet);
            agendarAtualizacaoParquet();
        } else {
            if(lblCount) lblCount.innerText = 'Nenhum dado encontrado.';
        }
    } catch (err) {
        if (carregamento !== parquetCarregamentoAtual) return;
        console.error(`Erro ao carregar ${arquivoParquet}:`, err);
        if(lblCount) lblCount.innerText = 'Erro ao carregar dados.';
    }
}

function desligarParquet() {
    parquetCarregamentoAtual++;
    if (globalHeatLayer) {
        map.removeLayer(globalHeatLayer);
        globalHeatLayer = null;
    }
    map.off('moveend zoomend', agendarAtualizacaoParquet);
    const legend = document.getElementById('dynamic-legend');
    if(legend) {
        legend.classList.remove('active');
        reposicionarLegendas(); // Recalcula quando o heatmap apagar
    }
    const tooltip = document.getElementById('hover-tooltip');
    if(tooltip) tooltip.classList.add('hidden');
    parquetN = 0;
    parquetBinsAtual.clear();
}

function agendarAtualizacaoParquet() {
    if (!parquetFramePending) { 
        parquetFramePending = true; 
        requestAnimationFrame(atualizarTudoDinamicoParquet); 
    }
}

function atualizarTudoDinamicoParquet() {
    parquetFramePending = false;
    if (!parquetN) return;

    const b = map.getBounds();
    const west = b.getWest(), east = b.getEast(), south = b.getSouth(), north = b.getNorth();
    const zoom = map.getZoom();

    let raio, blur;
    switch (true) {
        case (zoom <= 6):  raio = 12; blur = 8;  break;
        case (zoom <= 9):  raio = 13; blur = 9;  break;
        case (zoom <= 12): raio = 15; blur = 11; break;
        case (zoom <= 15): raio = 16; blur = 12; break;
        default:           raio = 18; blur = 14; break;
    }

    const cell = cellSizeDeg(zoom, raio);
    const bins = new Map();
    let totalVisiveis = 0;

    for (let i = 0; i < parquetN; i++) {
        const lat = parquetLatArr[i], lng = parquetLngArr[i];
        if (lat >= south && lat <= north && lng >= west && lng <= east) {
            totalVisiveis++;
            const gx = Math.floor(lng / cell);
            const gy = Math.floor(lat / cell);
            const key = `${gx}_${gy}`; 
            
            let c = bins.get(key);
            if (!c) { c = { s: 0, n: 0, la: 0, lo: 0 }; bins.set(key, c); }
            c.s += parquetConsumoArr[i]; c.n++; c.la += lat; c.lo += lng;
        }
    }

    const lblCount = document.getElementById('visible-count');
    if(lblCount) lblCount.innerText = fmtNumHeat(totalVisiveis);
    parquetTemPontosVisiveis = totalVisiveis > 0;

    if (!parquetTemPontosVisiveis) {
        if (globalHeatLayer) globalHeatLayer.setLatLngs([]);
        const tooltipEl = document.getElementById('hover-tooltip');
        if(tooltipEl) tooltipEl.classList.add('hidden');
        parquetBinsAtual = bins;
        return;
    }

    const somas = [];
    for (const c of bins.values()) somas.push(c.s);
    somas.sort((x, y) => x - y);

    let pisoS = percentil(somas, PISO_PCT);
    let tetoS = percentil(somas, TETO_PCT);
    
    if (pisoS === tetoS) {
        pisoS = 0; 
    }
    
    parquetMinWAtual = Math.log1p(pisoS);
    const maxW = Math.log1p(tetoS);
    parquetAmpWAtual = (maxW - parquetMinWAtual) > 0 ? (maxW - parquetMinWAtual) : 0;
    parquetCellAtual = cell;

    const pts = new Array(bins.size);
    let k = 0;
    for (const c of bins.values()) {
        pts[k++] = [c.la / c.n, c.lo / c.n, pesoDaCelula(c.s)];
    }

    if (globalHeatLayer) {
        globalHeatLayer.setOptions({ radius: raio, blur: blur, max: 1.0, maxZoom: zoom });
        globalHeatLayer.setLatLngs(pts);
    }
    parquetBinsAtual = bins;

    const lblMin = document.getElementById('lbl-min');
    const lblMid = document.getElementById('lbl-mid');
    const lblMax = document.getElementById('lbl-max');
    if(lblMin) lblMin.innerText = `> ${fmtNumHeat(pisoS)} kWh`;
    if(lblMid) lblMid.innerText = `~ ${fmtNumHeat(kWhNaPosicao(0.5))} kWh`;
    if(lblMax) lblMax.innerText = `≥ ${fmtNumHeat(tetoS)} kWh`;
}

// HOVER DO PARQUET
let parquetMouseFramePending = false;
let parquetLastX = 0, parquetLastY = 0;

map.getContainer().addEventListener('mousemove', (e) => {
    // === NOVO: ESCUDO CONTRA MENU E POPUPS ===
    // Se o mouse estiver passando sobre botões, menus, popups ou legendas, esconde a caixa e aborta
    if (e.target.closest('.leaflet-control, .sidebar, .topbar, .leaflet-popup, .legend-card')) {
        const tooltipEl = document.getElementById('hover-tooltip');
        if (tooltipEl) tooltipEl.classList.add('hidden');
        return;
    }

    parquetLastX = e.clientX; 
    parquetLastY = e.clientY;
    if (parquetMouseFramePending || !parquetTemPontosVisiveis) return;
    parquetMouseFramePending = true;

    requestAnimationFrame(() => {
        parquetMouseFramePending = false;
        const tooltipEl = document.getElementById('hover-tooltip');
        if(!tooltipEl) return;

        const rect = map.getContainer().getBoundingClientRect();
        const ll = map.containerPointToLatLng([parquetLastX - rect.left, parquetLastY - rect.top]);

        const gx = Math.floor(ll.lng / parquetCellAtual);
        const gy = Math.floor(ll.lat / parquetCellAtual);
        const key = `${gx}_${gy}`;
        const c = parquetBinsAtual.get(key);

        if (!c) { 
            tooltipEl.classList.add('hidden'); 
            return; 
        }

        const peso = pesoDaCelula(c.s);
        let faixa = "Baixo (Azul)", cor = "#0000ff";
        if (peso >= 0.8)       { faixa = "Pico da tela (Vermelho)"; cor = "#ff0000"; }
        else if (peso >= 0.6)  { faixa = "Alto (Amarelo)";          cor = "#ffff00"; }
        else if (peso >= 0.35) { faixa = "Médio (Verde)";           cor = "#00ff00"; }
        else if (peso >= 0.15) { faixa = "Médio-baixo (Ciano)";     cor = "#00ffff"; }

        tooltipEl.innerHTML = `
            <div style="margin-bottom:4px;">
                <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${cor};margin-right:6px;"></span>
                <b>Nível na Tela:</b> ${faixa}
            </div>
            <b>Consumo acumulado:</b> ${fmtNumHeat(c.s)} kWh<br>
            <b>Postes na área:</b> ${fmtNumHeat(c.n)}
        `;
        tooltipEl.style.left = `${parquetLastX}px`;
        tooltipEl.style.top = `${parquetLastY}px`;
        tooltipEl.classList.remove('hidden');
    });
});

map.getContainer().addEventListener('mouseleave', () => {
    const tooltipEl = document.getElementById('hover-tooltip');
    if(tooltipEl) tooltipEl.classList.add('hidden');
});

// Inicializa a aplicação geral do Atlas
iniciarAtlas();