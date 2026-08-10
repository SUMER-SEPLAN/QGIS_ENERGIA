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
    // Se o filtro não estiver ativo na camada ou a busca estiver vazia, retorna tudo.
    if (!config.munFilterEnabled || typeof locaisSelecionados === 'undefined' || locaisSelecionados.length === 0) {
        return rawData;
    }
    
    // Recorta as feições do JSON antes de entregar pro mapa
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
// FUNÇÕES PARA ADICIONAR NO INÍCIO DO ARQUIVO
// ===================================================================

/**
 * Adiciona representações visuais (ícones) e botões de download no menu
 */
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

                // ÍCONE
                if (config.styleConfig && config.styleConfig.mode !== "advanced") {
                    if (!labelHTML.querySelector('.layer-icon')) {
                        const icon = criarIconeCamada(config);
                        if (icon) labelHTML.insertBefore(icon, labelHTML.firstChild);
                    }
                }

                // BOTÃO 3 PONTOS (Volta a aparecer para todas as camadas)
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

async function iniciarAtlas() {
    try {
        const tempoInicio = performance.now();
        console.log("Iniciando carregamento assíncrono...");

        if (map.getPane('tooltipPane')) map.getPane('tooltipPane').style.zIndex = 6000;
        if (map.getPane('popupPane'))   map.getPane('popupPane').style.zIndex = 7000;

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

        console.log("Lendo configurações de camadas...");
        await new Promise(resolve => setTimeout(resolve, 50));
        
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

        console.log(`Carregando ${camadasVisiveis.length} camadas prioritárias...`);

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
        console.log(`%c✅ Mapa processado em ${(tempoTotalMs / 1000).toFixed(2)} segundos.`, "color: #00cc00; font-weight: bold; font-size: 14px;");

        const tempoRestante = Math.max(0, 2000 - tempoTotalMs);
        setTimeout(() => {
            const loader = document.getElementById('loader');
            if (loader) {
                loader.style.opacity = '0'; 
                setTimeout(() => loader.style.display = 'none', 500); 
            }
        }, tempoRestante);

        map.on('overlayadd', function(e) {
            const idAtivado = getIdByLayer(e.layer);
            if (!idAtivado) return;
            const config = allLayers[idAtivado].config;
            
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
            const idDesativado = getIdByLayer(e.layer);
            if (!idDesativado) return;
            const config = allLayers[idDesativado].config;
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

function getIdByLayer(leafletLayer) {
    for (let id in allLayers) if (allLayers[id].layer === leafletLayer) return id;
    return null;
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
        if (!ld.layer || !ld.layer.eachLayer || ld.config.isRaster) continue;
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
        if (!layerData.layer || layerData.config.isRaster) continue;

        let isMunFilterLayer = !!layerData.config.munFilterEnabled;

        // Se NÃO tem filtro ativo, apenas restaura o estilo original de todas as camadas
        if (!temFiltroAtivo) {
            if (layerData.layer.eachLayer) {
                layerData.layer.eachLayer(l => {
                    let estiloBase = l.options ? (l.options.originalStyle || layerData.config.styleConfig?.defaultStyle || {}) : {};
                    if (l.setStyle) l.setStyle(estiloBase);
                });
            }
            continue;
        }

        // --- DAQUI PARA BAIXO, EXISTE PELO MENOS UM MUNICÍPIO FILTRADO ---

        // Se for a camada Global de Municípios, criamos a máscara a partir do dado BRUTO intacto
        if (isMunFilterLayer) {
            let rawData = layerData.layer._rawGeoJsonData;
            if (!rawData || !rawData.features) continue;

            let campoBusca = layerData.config.searchField;

            // Oculta a camada vetorial comum para não dar conflito com a máscara
            if (layerData.layer.eachLayer) {
                layerData.layer.eachLayer(l => {
                    if (l.setStyle) l.setStyle({ fillOpacity: 0, color: 'transparent', weight: 0 });
                });
            }

            // Lê do GeoJSON original para garantir que acha o Piauí inteiro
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
        // Se for outra camada qualquer (ex: Pontos das Subestações), mantém o estilo normal delas
        else {
            if (layerData.layer.eachLayer) {
                layerData.layer.eachLayer(l => {
                    let estiloBase = l.options ? (l.options.originalStyle || layerData.config.styleConfig?.defaultStyle || {}) : {};
                    if (l.setStyle) l.setStyle(estiloBase);
                });
            }
        }
    }

    // Aplica as máscaras visualmente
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
            
            // SE FOR FILTRO GLOBAL (MUNICÍPIO): Usa a sua função original 
            // que já cuida de dar o zoom adequado para a área e ativa a máscara branca
            if (configAlvo && configAlvo.munFilterEnabled) {
                adicionarTagBusca(e.text, e.layer);
            } 
            // SE FOR PONTO SIMPLES
            else {
                // 1. Inicia o voo suave para o ponto exato no nível 19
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
                            // 2. Espera o voo terminar para então abrir o popup e criar a tag
                            map.once('moveend', function() {
                                
                                // Resolve o cluster e abre a caixinha de informação
                                if (layerData.layer.zoomToShowLayer) {
                                    layerData.layer.zoomToShowLayer(encontrou, function() {
                                        encontrou.openPopup();
                                    });
                                } else {
                                    encontrou.openPopup();
                                }
                                
                                // GERA A TAG E O EFEITO NEON EM VOLTA DO PONTO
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
        div.style.transition = 'clip-path 0.5s ease-in-out, -webkit-clip-path 0.5s ease-in-out';
        div.style.overflow = 'hidden';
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
    
    if (novasLegendas.length === 0) { fecharLegendaClipPath(div); legendaAtual = null; return; }
    if (!legendaAtual && novasLegendas.length > 0) { abrirLegendaClipPath(div, novasLegendas); legendaAtual = legendaString; return; }
    if (legendaAtual && novasLegendas.length > 0) { trocarLegendaClipPath(div, novasLegendas); legendaAtual = legendaString; }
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
        const ehPMTiles = (config.tipo === "pmtiles");

        if (ehPMTiles) {
            if (typeof pmtiles === 'undefined') {
                console.error(`[ERRO] A biblioteca PMTiles não foi carregada no HTML. Camada '${config.label}' ignorada.`);
                return; 
            }
            
            const p = new pmtiles.PMTiles(config.url);
            
            layerLeaflet = pmtiles.leafletRasterLayer(p, {
                pane: paneName,
                maxZoom: 21,
                maxNativeZoom: config.maxNativeZoom || 18,
                opacity: 0.7,
                // CORREÇÃO DOS FANTASMAS DE ZOOM:
                keepBuffer: 0,          // Não guarda tiles antigos ao mudar de zoom
                updateWhenIdle: true,   // Atualiza a tela só quando o movimento parar
                // 1. DESTRAVA O ZOOM: Se não tiver dados no local, carrega um pixel invisível
                errorTileUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
            });

            // 2. LIXEIRA FORÇADA EXTREMA: Limpa os níveis de zoom antigos diretamente do DOM do Leaflet
            map.on('zoomend', function() {
                if (map.hasLayer(layerLeaflet)) {
                    setTimeout(() => {
                        if (layerLeaflet._levels) {
                            // Vasculha todos os níveis de zoom que o Leaflet guardou
                            for (let z in layerLeaflet._levels) {
                                // Se o nível guardado for diferente do zoom em que estamos agora...
                                if (z != layerLeaflet._tileZoom) {
                                    // Remove o container de imagens fantasmas da tela (DOM)
                                    if (layerLeaflet._levels[z].el && layerLeaflet._levels[z].el.parentNode) {
                                        layerLeaflet._levels[z].el.parentNode.removeChild(layerLeaflet._levels[z].el);
                                    }
                                    // Apaga da memória do mapa
                                    delete layerLeaflet._levels[z];
                                }
                            }
                        }
                    }, 250); // O delay de 250ms garante que a limpeza ocorra logo após a animação de zoom acabar
                }
            });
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
            // Adiciona a camada ao menu nativamente. 
            // Como não é mais "exclusiveGroup", o Leaflet criará um Checkbox!
            if (config.group && config.group.trim() !== "") {
                groupedControl.addOverlay(layerLeaflet, config.label, config.group);
            } else {
                groupedControl.addOverlay(layerLeaflet, config.label);
            }
        }

        if (config.visible) {
            setTimeout(() => {
                if (!ehRaster && !ehPMTiles) carregarDadosReais(layerLeaflet, config);
                layerLeaflet.addTo(map);
            }, 150);
        }

        layerLeaflet.on('add', function() {
            if (!this.dadosCarregados && !ehRaster && !ehPMTiles) {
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
        
        // GUARDA OS DADOS BRUTOS INTACTOS
        layerLeaflet._rawGeoJsonData = geojsonData;
        layerLeaflet._layerDataConfig = config;

        // === PRÉ-FILTRAGEM PODEROSA ===
        // Aqui o JSON já é filtrado antes mesmo do Leaflet sonhar em renderizar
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
                // ADICIONADO: onEachFeature garante que polígonos (municípios) também recebam a identificação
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

var carouselStates = {}; 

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
    // Pega todos os grupos do menu
    const grupos = document.querySelectorAll('.leaflet-control-layers-group');
    
    grupos.forEach(grupo => {
        const titulo = grupo.querySelector('.leaflet-control-layers-group-name');
        if (!titulo) return;

        // Verifica todas as caixinhas de seleção dentro deste grupo
        const checkboxes = grupo.querySelectorAll('input[type="checkbox"]');
        let temAtivo = false;
        
        checkboxes.forEach(chk => {
            if (chk.checked) temAtivo = true;
        });
        
        // Se tiver pelo menos um ativo, pinta de azul. Se não, tira a cor.
        if (temAtivo) {
            titulo.classList.add('grupo-ativo');
        } else {
            titulo.classList.remove('grupo-ativo');
        }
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
// ===================================================================
// INJEÇÃO DINÂMICA DE CAMADAS EM NUVEM (FIREBASE / PMTILES)
// ===================================================================
// Adicionamos aqui para evitar que o plugin do QGIS sobrescreva os dados
if (typeof _ATLAS_DATA !== 'undefined') {
    const urlR2 = "https://pub-a0a7e1374656416fb137af51d28ac072.r2.dev/mapa_calor_consumo";

    _ATLAS_DATA.push(
        {
            id: "calor_baixa",
            label: "Intensidade - Baixa Tensão",
            group: "Intensidade de Consumo kWh (2024)",
            tipo: "pmtiles",
            url: `${urlR2}/baixa/baixa.pmtiles`,
            maxNativeZoom: 18,
            legendBaseUrl: `${urlR2}/baixa/legendas/`,
            legendIcon: `${urlR2}/baixa/legendas/legenda_z6.png`,
            visible: false,
            menuVisible: true,
            ordem: [40]
        },
        {
            id: "calor_media",
            label: "Intensidade - Media Tensão",
            group: "Intensidade de Consumo kWh (2024)",
            tipo: "pmtiles",
            url: `${urlR2}/media/media.pmtiles`,
            maxNativeZoom: 18,
            legendBaseUrl: `${urlR2}/media/legendas/`,
            legendIcon: `${urlR2}/media/legendas/legenda_z6.png`,
            visible: false,
            menuVisible: true,
            ordem: [40]
        },
        {
            id: "calor_alta",
            label: "Intensidade - Alta Tensão",
            group: "Intensidade de Consumo kWh (2024)",
            tipo: "pmtiles",
            url: `${urlR2}/alta/alta.pmtiles`,
            maxNativeZoom: 18,
            legendBaseUrl: `${urlR2}/alta/legendas/`,
            legendIcon: `${urlR2}/alta/legendas/legenda_z6.png`,
            visible: false,
            menuVisible: true,
            ordem: [40]
        }
    );
}

iniciarAtlas();
// REGRA DE EXCLUSIVIDADE: Garante que apenas um Mapa de Calor fique ligado por vez
map.on('overlayadd', function(e) {
    // 1. Encontra qual foi a camada que o usuário acabou de ligar
    let camadaLigada = Object.values(allLayers).find(item => item.config.label === e.name);
    
    // 2. Verifica se ela pertence ao grupo de Mapas de Calor (NOME ATUALIZADO AQUI)
    if (camadaLigada && camadaLigada.config.group === "Intensidade de Consumo kWh (2024)") {
        
        // 3. Varre o dicionário de camadas e desliga as outras do mesmo grupo
        for (let id in allLayers) {
            let outraCamada = allLayers[id];
            
            // (NOME ATUALIZADO AQUI TAMBÉM)
            if (outraCamada.config.group === "Intensidade de Consumo kWh (2024)" && outraCamada.config.label !== e.name) {
                
                // Se a outra camada estiver no mapa, nós a removemos
                if (map.hasLayer(outraCamada.layer)) {
                    map.removeLayer(outraCamada.layer);
                }
                
                // 4. Força a caixinha HTML a desmarcar no painel visual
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
});
const dropdownHtml = `<div id="download-dropdown" class="download-dropdown"></div>`;
if (!document.getElementById('download-dropdown')) document.body.insertAdjacentHTML('beforeend', dropdownHtml);

let camadaAlvoDownload = null;

function abrirMenuDownload(e, layerId) {
    const dropdown = document.getElementById('download-dropdown');
    const config = allLayers[layerId].config; 
    if (dropdown.style.display === 'block' && camadaAlvoDownload === layerId) { dropdown.style.display = 'none'; camadaAlvoDownload = null; return; }
    camadaAlvoDownload = layerId;
    
    // REGRA RESTAURADA: Verifica se a camada é Raster ou PMTiles
    const ehCamadaVisual = config.isRaster === true || config.tipo === "raster" || config.tipo === "pmtiles";
    
    let htmlContent = "";
    
    // Se NÃO for camada visual, mostra as opções de baixar
    if (!ehCamadaVisual) {
        htmlContent += `<div class="dl-header">BAIXAR DADOS COMO:</div>
                        <div class="dl-item" onclick="executarDownload('geojson')">📄 GeoJSON (.geojson)</div>
                        <div class="dl-item" onclick="executarDownload('kml')">📍 Google Earth (.kml)</div>
                        <div class="dl-item" onclick="executarDownload('xlsx')">📗 Excel (.xlsx)</div>
                        <div class="dl-item" onclick="executarDownload('csv')">📊 Planilha (.csv)</div>`;
    }
    
    let temInfo = config.infoFonte || config.infoData || config.infoDesc;
    if (temInfo) {
        // Coloca a linha divisória apenas se os botões de download estiverem visíveis acima
        if (!ehCamadaVisual) htmlContent += `<div style="border-top:1px solid #eee; margin: 4px 0;"></div>`;
        
        htmlContent += `<div class="dl-header" style="background:#f9f9f9;">INFORMAÇÕES:</div>`;
        if (config.infoFonte) htmlContent += `<div class="info-item"><b>Fonte:</b> ${config.infoFonte}</div>`;
        if (config.infoData) htmlContent += `<div class="info-item"><b>Atualização:</b> ${config.infoData}</div>`;
        if (config.infoDesc) htmlContent += `<div class="info-item"><b>Desc:</b> ${config.infoDesc}</div>`;
    }
    
    // Se for camada visual e não tiver nenhuma info, avisa o usuário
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

// ===================================================================
// LÓGICA DE MENU DE CONTEXTO (BOTÃO DIREITO)
// ===================================================================

// Cria o elemento do menu no HTML dinamicamente
const contextMenu = document.createElement('div');
contextMenu.className = 'custom-context-menu';
contextMenu.innerHTML = `
    <div class="context-menu-item" id="copy-coords">
        <span>📋 Copiar Coordenadas</span>
    </div>
`;
document.body.appendChild(contextMenu);

let pontoClicado = null;

// Escuta o clique direito no mapa
map.on('contextmenu', function(e) {
    pontoClicado = e.latlng;
    
    // Posiciona o menu onde o mouse clicou
    contextMenu.style.display = 'block';
    contextMenu.style.left = e.containerPoint.x + 'px';
    contextMenu.style.top = (e.containerPoint.y + 84) + 'px'; // Ajuste de 84px por causa da sua topbar
});

// Fecha o menu ao clicar em qualquer outro lugar
document.addEventListener('click', function() {
    contextMenu.style.display = 'none';
});

// Ação de copiar ao clicar no item do menu
document.getElementById('copy-coords').addEventListener('click', function() {
    if (pontoClicado) {
        const texto = `${pontoClicado.lat.toFixed(6)}, ${pontoClicado.lng.toFixed(6)}`;
        
        // Usa a API moderna de área de transferência
        navigator.clipboard.writeText(texto).then(() => {
            // Feedback visual simples (opcional)
            const aviso = document.createElement('div');
            aviso.innerText = "Coordenadas copiadas!";
            aviso.style = "position:fixed; bottom:20px; left:50%; transform:translateX(-50%); background:#1351B4; color:white; padding:10px 20px; border-radius:20px; z-index:6000; font-size:12px;";
            document.body.appendChild(aviso);
            
            setTimeout(() => aviso.remove(), 2000);
        }).catch(err => {
            console.error('Erro ao copiar: ', err);
        });
    }
});

// ===================================================================
// MOTOR DE ATUALIZAÇÃO GERAL (PROCESSA ATÉ CAMADAS INVISÍVEIS)
// ===================================================================
window.aplicarFiltroMunicipios = function() {
    for (let id in allLayers) {
        let item = allLayers[id];
        let config = item.config;
        let layerLeaflet = item.layer;

        // Ao remover a trava "map.hasLayer", ele atualiza o JSON mesmo das camadas
        // que estão com a caixinha desmarcada no menu!
        if (config && config.munFilterEnabled && !config.isRaster && layerLeaflet.dadosCarregados) {
            
            let rawData = layerLeaflet._rawGeoJsonData;
            if (!rawData) continue;

            // Passa pelo novo motor de recorte de JSON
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