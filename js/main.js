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
// FUNÇÕES PARA ADICIONAR NO INÍCIO DO ARQUIVO (ANTES DA LINHA 16)
// ===================================================================

/**
 * Adiciona representações visuais (ícones) e botões de download no menu
 */
function adicionarIconesMenuCamadas() {
    
    // Função de limpeza nuclear para comparação de texto
    const limparNuclear = (texto) => {
        if (!texto) return "";
        return texto.toString().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
    };

    const labelsMenu = document.querySelectorAll('.leaflet-control-layers-overlays label span');

    for (let id in allLayers) {
        const config = allLayers[id].config;
        
        // Pula se a camada estiver configurada para não aparecer no menu
        if (config.menuVisible === false) continue;

        const nomeAlvo = limparNuclear(config.label);

        // Varre os itens do menu HTML para encontrar o par correto
        for (let labelHTML of labelsMenu) {
            const textoHTML = labelHTML.textContent;
            
            // Ignora botões "..." ou textos vazios
            if (textoHTML === "..." || textoHTML.trim() === "") continue;

            // 1. O nome bate?
            if (limparNuclear(textoHTML) === nomeAlvo) {
                
                // 2. Essa linha já recebeu o botão de 3 pontos? (Evita duplicatas com mesmo nome)
                if (labelHTML.querySelector('.layer-options-btn')) {
                    continue; // Pula para achar o próximo slot vazio na lista
                }

                // ==========================================
                // PARTE A: ÍCONE (Apenas para Estilos Simples)
                // ==========================================
                if (config.styleConfig && config.styleConfig.mode !== "advanced") {
                    if (!labelHTML.querySelector('.layer-icon')) {
                        const icon = criarIconeCamada(config);
                        if (icon) {
                            labelHTML.insertBefore(icon, labelHTML.firstChild);
                        }
                    }
                }

                // ==========================================
                // PARTE B: Botão de Opções (Para TODAS as Camadas agora)
                // ==========================================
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

                // Interrompe o loop pois já achamos e preenchemos essa camada
                break; 
            }
        }
    }
}

/**
 * Cria o elemento HTML do ícone baseado na configuração da camada
 */
function criarIconeCamada(config) {
    const style = config.styleConfig.style;
    if (!style) return null;
    
    const container = document.createElement('span');
    container.className = 'layer-icon';
    container.style.display = 'inline-block';
    container.style.marginRight = '8px';
    container.style.verticalAlign = 'middle';
    
    // CASO 1: Camada com SVG (iconUrl)
    if (config.iconUrl && config.isPoint) {
        const img = document.createElement('img');
        img.src = config.iconUrl;
        img.style.width = '20px';
        img.style.height = '20px';
        img.style.verticalAlign = 'middle';
        container.appendChild(img);
        return container;
    }
    
    // CASO 2: Ponto (círculo)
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
    
    // CASO 3: Linha
    if (style.fillColor === 'transparent' || style.fillOpacity === 0) {
        const line = document.createElement('span');
        line.style.display = 'inline-block';
        line.style.width = '20px';
        // MELHORIA: Garante que a linha no menu tenha no mínimo 3px para ser visível
        line.style.height = '3px'; 
        line.style.backgroundColor = style.color || '#000';
        line.style.verticalAlign = 'middle';
        // Ajuste para centralizar visualmente a linha em relação ao texto
        line.style.marginBottom = '2px'; 
        container.appendChild(line);
        return container;
    }
    
    // CASO 4: Polígono (quadrado)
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

        // ===================================
        // CORREÇÃO DE Z-INDEX
        // ===================================
        if (map.getPane('tooltipPane')) map.getPane('tooltipPane').style.zIndex = 6000;
        if (map.getPane('popupPane'))   map.getPane('popupPane').style.zIndex = 7000;

        // 1. Carrega configurações globais
        try {
            const respConfig = await fetch('js/config.json');
            if (respConfig.ok) {
                const conf = await respConfig.json();
                
                // Muda o título da aba do navegador
                if (conf.title) document.title = conf.title;
                
                // ==========================================
                // NOVO: Injeta o título na Barra Superior
                // ==========================================
                if (conf.title) {
                    const tituloBarra = document.getElementById('project-title');
                    if (tituloBarra) {
                        tituloBarra.innerText = conf.title.toUpperCase(); // Coloca em maiúsculo para ficar elegante
                    }
                }
                
                if (typeof verificarBotaoANM === 'function') verificarBotaoANM(conf);
                if (typeof adicionarBotaoSobre === 'function') adicionarBotaoSobre();
            }
        } catch (e) { console.warn("Config.json não encontrado ou com erro."); }

        // ==================================================================
        // 2. CARREGAMENTO DOS DADOS (PROCESSAMENTO NÃO-BLOQUEANTE)
        // ==================================================================
        if (typeof _ATLAS_DATA === 'undefined' || !_ATLAS_DATA) {
            console.error("ERRO CRÍTICO: Variável _ATLAS_DATA não encontrada.");
            return;
        }

        console.log("Descompactando base64...");
        
        // Passo 1: Decodificação em Promessa (libera a UI por um frame)
        const jsonString = await new Promise(resolve => {
            setTimeout(() => {
                const binaryString = window.atob(_ATLAS_DATA);
                const bytes = new Uint8Array(binaryString.length);
                for (let i = 0; i < binaryString.length; i++) {
                    bytes[i] = binaryString.charCodeAt(i);
                }
                resolve(new TextDecoder('utf-8').decode(bytes));
            }, 50); // Dá 50ms pro mapa renderizar o fundo branco/satélite
        });

        console.log("Lendo JSON...");
        
        // Passo 2: Parse do JSON também com pequeno atraso para não congelar
        let listaConfig = await new Promise(resolve => {
            setTimeout(() => {
                resolve(JSON.parse(jsonString));
            }, 50);
        });

        // 3. Ordenação
        listaConfig.sort((a, b) => {
            const valorA = (a.ordem[0] * 1000) + (a.ordem[1] || 0);
            const valorB = (b.ordem[0] * 1000) + (b.ordem[1] || 0);
            return valorB - valorA;
        });

        // 4. Criação de Panes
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

        // 5. Controle do Menu
        if (groupedControl) map.removeControl(groupedControl);
        
        const options = {
            collapsed: window.innerWidth < 768, 
            groupCheckboxes: false, 
            position: 'topright'
        };
        
        groupedControl = L.control.groupedLayers(baseMaps, {}, options).addTo(map);

        // Ajuste do Scroll Menu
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
            }
            const newContainer = this._container.querySelector('.leaflet-control-layers-list');
            if (newContainer) newContainer.scrollTop = lastScrollPos;
        };

        const containerMenu = groupedControl.getContainer();
        configurarBotaoMenu(containerMenu);
        configurarControleBusca();
        configurarControleLegenda();

        // =========================================================
        // 6. CONFIGURA CAMADAS (FILA VIP PARA CAMADAS VISÍVEIS)
        // =========================================================
        
        // Separa quem tem que ligar agora e quem fica só no menu
        const camadasVisiveis = listaConfig.filter(c => c.visible);
        const camadasOcultas = listaConfig.filter(c => !c.visible);

        console.log(`Carregando ${camadasVisiveis.length} camadas prioritárias...`);

        // 1. Dispara as camadas Visíveis IMEDIATAMENTE (sem delay)
        // Isso faz o download dos dados começar no milissegundo zero.
        camadasVisiveis.forEach(config => {
            configurarCamadaNoMenu(config);
        });

        // Arruma o menu só para as que já entraram
        if (typeof reordenarMenuVisualmente === 'function') reordenarMenuVisualmente(listaConfig);

        // 2. Constrói os botões das camadas Ocultas em "Segundo Plano"
        await new Promise(resolve => {
            let index = 0;
            function renderizarProximaOculta() {
                if (index < camadasOcultas.length) {
                    configurarCamadaNoMenu(camadasOcultas[index]);
                    index++;
                    
                    if (index % 5 === 0) {
                        setTimeout(renderizarProximaOculta, 15);
                    } else {
                        renderizarProximaOculta();
                    }
                } else {
                    resolve();
                }
            }
            renderizarProximaOculta();
        });

        // 3. Garante que o menu final fique na ordem certinha
        if (typeof reordenarMenuVisualmente === 'function') reordenarMenuVisualmente(listaConfig);
        if (typeof configurarClicksGrupos === 'function') configurarClicksGrupos();

        // =========================================================
        // MARCADOR DE FIM, LOG DE PERFORMANCE E REMOÇÃO DO LOADER
        // =========================================================
        const tempoFim = performance.now();
        const tempoTotalMs = (tempoFim - tempoInicio);
        console.log(`%c✅ Mapa processado em ${(tempoTotalMs / 1000).toFixed(2)} segundos.`, "color: #00cc00; font-weight: bold; font-size: 14px;");

        // Lógica do Tempo Mínimo (2 Segundos / 2000ms)
        // Se carregou em 500ms, ele espera mais 1500ms para tirar o loader.
        // Se demorou 3000ms, a conta dá negativa (0), então tira na hora.
        const tempoRestante = Math.max(0, 2000 - tempoTotalMs);

        setTimeout(() => {
            const loader = document.getElementById('loader');
            if (loader) {
                loader.style.opacity = '0'; // Inicia a animação de desaparecer do CSS
                setTimeout(() => {
                    loader.style.display = 'none'; // Some definitivamente do código
                }, 500); // Espera 0.5s do fade-out do CSS terminar
            }
        }, tempoRestante);
        // =========================================================

        // =========================================================
        // 7. EVENTOS DE ATIVAÇÃO / VINCULADAS
        // =========================================================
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
        });

        setTimeout(() => {
            if (typeof reordenarMenuVisualmente === 'function') reordenarMenuVisualmente(listaConfig);
            if (typeof configurarClicksGrupos === 'function') configurarClicksGrupos();
        }, 500);

        // Lógica da Galeria do Popup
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

    } catch (erro) {
        console.error("ERRO FATAL:", erro);
    }
}
// === GERENCIAMENTO DE ESTADO DOS GRUPOS ===
function salvarEstadoGrupos() {
    const grupos = document.querySelectorAll('.leaflet-control-layers-group');
    grupos.forEach(g => {
        const nome = g.querySelector('.leaflet-control-layers-group-name');
        if (nome && g.classList.contains('aberto')) {
            const texto = nome.innerText.replace(/[▼►]/g, "").trim();
            gruposAbertos.add(texto);
        }
    });
}

function restaurarEstadoGrupos() {
    const grupos = document.querySelectorAll('.leaflet-control-layers-group');
    grupos.forEach(g => {
        const nome = g.querySelector('.leaflet-control-layers-group-name');
        if (nome) {
            const texto = nome.innerText.replace(/[▼►]/g, "").trim();
            if (gruposAbertos.has(texto)) {
                g.classList.add('aberto');
            }
        }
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
                
                // Salva scroll ao clicar no grupo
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

// === LÓGICA AUXILIAR ===
function getIdByLayer(leafletLayer) {
    for (let id in allLayers) {
        if (allLayers[id].layer === leafletLayer) return id;
    }
    return null;
}

function isCamadaNecessaria(targetId, ignoreId) {
    for (let id in allLayers) {
        if (id === ignoreId) continue;
        if (map.hasLayer(allLayers[id].layer)) {
            const links = allLayers[id].config.linkedLayers;
            if (links && links.map(l => l.trim().toLowerCase()).includes(targetId)) {
                return true;
            }
        }
    }
    return false;
}

// Variável para guardar os marcadores e poder apagá-los depois
var marcadoresManuais = {}; 
var contadorMarcadores = 0;

function configurarControleBusca() {
    searchLayerGroup.addTo(map);

    // 1. Pane para marcadores
    if (!map.getPane('pane-marcadores')) {
        map.createPane('pane-marcadores');
        map.getPane('pane-marcadores').style.zIndex = 9000;
    }
    
    // 2. Configura Plugin
    searchControl = new L.Control.Search({
        layer: searchLayerGroup,
        propertyName: 'SEARCH_LABEL',
        marker: false,
        textPlaceholder: 'Busca... ou lat, lon',
        initial: false,
        zoom: null,
        autoType: false,
        minLength: 1,
        delayType: 100, // Pequeno delay para melhor performance
        
        moveToLocation: function(latlng, title, map) {},

        // === FILTRO COM NORMALIZAÇÃO DE ACENTOS ===
        filterData: function(text, records) {
            var jsons = {}; 
            
            // Limpa acentos do que foi digitado
            var textClean = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
            
            // Varre todos os registros
            for(var key in records) {
                // Limpa acentos do nome da cidade
                var keyClean = key.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
                
                // Se combinar, adiciona na lista
                if(keyClean.indexOf(textClean) > -1 ) {
                    jsons[key] = records[key];
                }
            }
            return jsons;
        }
    });

    // 3. Sobrescrita do Enter (Lógica de Coordenada)
    var originalSubmit = searchControl._handleSubmit;
    searchControl._handleSubmit = function() {
        var valor = this._input.value.trim();
        
        // Se parece coordenada
        if (/[0-9]/.test(valor) && valor.includes(',')) {
            var limpo = valor.replace(/[()]/g, '');
            var partes = limpo.split(',');
            if (partes.length === 2) {
                var lat = parseFloat(partes[0].trim());
                var lng = parseFloat(partes[1].trim());
                if (!isNaN(lat) && !isNaN(lng)) {
                    var latlng = L.latLng(lat, lng);
                    var areaPermitida = L.latLngBounds(initialBounds);
                    if (areaPermitida.contains(latlng)) {
                        var id = 'marker_' + (contadorMarcadores++);
                        var marker = L.marker(latlng, { pane: 'pane-marcadores' }).addTo(map);
                        var popupContent = `<div style="text-align:center;"><b>Coordenada:</b><br>${lat}, ${lng}<br><br><button onclick="removerMarcador('${id}')" style="background:#ff4d4d; color:white; border:none; padding:5px 10px; border-radius:4px; cursor:pointer;">Remover Ponto</button></div>`;
                        marker.bindPopup(popupContent).openPopup();
                        marcadoresManuais[id] = marker;
                        map.flyTo(latlng, 16);
                        this._input.blur();
                        return;
                    } else { alert("A coordenada está fora da área do mapa."); return; }
                }
            }
        }
        // Se não for coordenada, deixa o plugin buscar o texto
        originalSubmit.call(this);
    };

    // === CORREÇÃO COMPLETA: Interceptar input e forçar atualização ===
    map.addControl(searchControl);
    
    // Aguarda o DOM estar pronto
    setTimeout(function() {
        var inputElement = searchControl._input;
        
        if (inputElement) {
            // Remove listeners antigos que podem estar causando problema
            inputElement.removeEventListener('keyup', searchControl._handleKeypress);
            
            // Adiciona novo listener que sempre atualiza a lista
           inputElement.addEventListener('input', function(e) {
                var text = this.value;
                
                // Se o campo está vazio, limpa tudo
                if (text.length === 0) {
                    searchControl._recordsCache = {};
                    searchControl._tooltip.innerHTML = '';
                    searchControl._hideTooltip(); // Garante que esconde
                    return;
                }
                
                // Se tem texto suficiente, força atualização
                if (text.length >= searchControl.options.minLength) {
                    // Limpa o cache anterior
                    searchControl._recordsCache = {};
                    
                    // Força o plugin a recalcular
                    searchControl._fillRecordsCache();
                    
                    // Filtra os resultados
                    var jsonret = searchControl._filterData(text, searchControl._recordsCache);
                    
                    // === AQUI ESTAVA O ERRO ===
                    // Antigo (Erro): searchControl._handleJsonp(jsonret);
                    // Novo (Correto): Usa _handleAutores para processar e exibir a lista
                    if (typeof searchControl._handleAutores === 'function') {
                        searchControl._handleAutores(jsonret);
                    }
                }
            });
        }
    }, 100);

    // 4. EVENTO: LOCAL ENCONTRADO (Zoom + Holograma)
    searchControl.on('search:locationfound', function(e) {
        
        // Abre o popup se tiver
        if (e.layer._popup) e.layer.openPopup();
        
        // A. Se for POLÍGONO
        if (e.layer instanceof L.Polygon || e.layer instanceof L.MultiPolygon) {
            map.flyToBounds(e.layer.getBounds(), { padding: [50, 50], maxZoom: 14 });

            if (e.layer._path) {
                e.layer._path.classList.add('hologram-effect');
                setTimeout(() => {
                    e.layer._path.classList.remove('hologram-effect');
                }, 4000); 
            }
        } 
        
        // B. Se for PONTO
        else {
            map.flyTo(e.latlng, 16);
            if (e.layer.setStyle) {
                var originalColor = e.layer.options.fillColor || e.layer.options.color;
                e.layer.setStyle({fillColor: '#3f0', color: '#0f0'}); 
                setTimeout(function() { 
                    if (e.layer.options.originalStyle) e.layer.setStyle(e.layer.options.originalStyle);
                    else e.layer.setStyle({fillColor: originalColor, color: originalColor});
                }, 3000);
            }
        }
    });
}

// === FUNÇÃO GLOBAL PARA REMOVER MARCADOR ===
// Precisa ser "window." para o HTML do botão conseguir acessar
window.removerMarcador = function(id) {
    if (marcadoresManuais[id]) {
        map.removeLayer(marcadoresManuais[id]); // Remove do mapa
        delete marcadoresManuais[id]; // Remove da memória
    }
};

// === LEGENDA COM ANIMAÇÃO CLIP-PATH (SURGE DO CANTO INFERIOR ESQUERDO) ===
function configurarControleLegenda() {
    var legend = L.control({position: 'bottomleft'});
    legend.onAdd = function (map) {
        var div = L.DomUtil.create('div', 'info legend');
        div.id = 'map-legend-container';
        
        // Fundo BRANCO SÓLIDO
        div.style.backgroundColor = '#ffffff'; 
        div.style.padding = '8px'; 
        div.style.borderRadius = '5px';
        div.style.boxShadow = '0 0 15px rgba(0,0,0,0.3)'; 
        div.style.maxHeight = '400px'; 
        div.style.overflowY = 'auto';
        div.style.minWidth = '50px';
        div.style.minHeight = '50px';
        
        // ANIMAÇÃO COM CLIP-PATH (começa fechado no canto INFERIOR ESQUERDO)
        // Usando bottom e left em porcentagem para sempre pegar o canto
        div.style.clipPath = 'circle(0px at 0% 100%)';
        div.style.webkitClipPath = 'circle(0px at 0% 100%)';
        div.style.transition = 'clip-path 0.5s ease-in-out, -webkit-clip-path 0.5s ease-in-out';
        div.style.webkitTransition = 'clip-path 0.5s ease-in-out, -webkit-clip-path 0.5s ease-in-out';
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
    
    // Coleta as legendas ativas
    let novasLegendas = [];
    for (let id in allLayers) {
        if (map.hasLayer(allLayers[id].layer)) {
            const conf = allLayers[id].config;
            if (conf.legendIcon) {
                novasLegendas.push(conf.legendIcon);
            }
        }
    }
    
    const legendaString = novasLegendas.join(',');
    
    // Se não mudou, não faz nada
    if (legendaString === legendaAtual) return;
    
    // Limpa timeout anterior
    if (legendaTimeout) clearTimeout(legendaTimeout);
    
    // CASO 1: Não tem legendas (FECHAR)
    if (novasLegendas.length === 0) {
        fecharLegendaClipPath(div);
        legendaAtual = null;
        return;
    }
    
    // CASO 2: Não tinha e agora tem (ABRIR)
    if (!legendaAtual && novasLegendas.length > 0) {
        abrirLegendaClipPath(div, novasLegendas);
        legendaAtual = legendaString;
        return;
    }
    
    // CASO 3: Tinha e mudou (TROCAR COM ANIMAÇÃO)
    if (legendaAtual && novasLegendas.length > 0) {
        trocarLegendaClipPath(div, novasLegendas);
        legendaAtual = legendaString;
    }
}

function fecharLegendaClipPath(div) {
    // Fecha para um círculo pequeno no canto INFERIOR ESQUERDO (0% horizontal, 100% vertical)
    div.style.clipPath = 'circle(0px at 0% 100%)';
    div.style.webkitClipPath = 'circle(0px at 0% 100%)';
}

function abrirLegendaClipPath(div, legendas) {
    // Atualiza conteúdo
    div.innerHTML = "";
    legendas.forEach(legendIcon => {
        div.innerHTML += `<div style="margin-top:5px; margin-bottom:5px;">
            <img src="${legendIcon}" style="max-width:220px; display:block;">
        </div>`;
    });
    
    // Pequeno delay para garantir renderização
    legendaTimeout = setTimeout(() => {
        // Abre para um círculo grande expandindo do canto INFERIOR ESQUERDO
        div.style.clipPath = 'circle(150% at 0% 100%)';
        div.style.webkitClipPath = 'circle(150% at 0% 100%)';
    }, 50);
}

function trocarLegendaClipPath(div, legendas) {
    // 1. Fecha com animação clip-path para o canto INFERIOR ESQUERDO
    div.style.clipPath = 'circle(0px at 0% 100%)';
    div.style.webkitClipPath = 'circle(0px at 0% 100%)';
    
    // 2. Após 500ms (tempo da animação), troca conteúdo
    legendaTimeout = setTimeout(() => {
        div.innerHTML = "";
        legendas.forEach(legendIcon => {
            div.innerHTML += `<div style="margin-top:5px; margin-bottom:5px;">
                <img src="${legendIcon}" style="max-width:220px; display:block;">
            </div>`;
        });
        
        // 3. Pequeno delay e abre com clip-path do canto INFERIOR ESQUERDO
        legendaTimeout = setTimeout(() => {
            div.style.clipPath = 'circle(150% at 0% 100%)';
            div.style.webkitClipPath = 'circle(150% at 0% 100%)';
        }, 50);
    }, 500);
}

// === CONFIGURAÇÃO DA CAMADA (COM SUPORTE A RASTER PNG ÚNICO) ===
function configurarCamadaNoMenu(config) {
    let layerLeaflet;
    const paneName = `pane-${config.id}`;

    // -----------------------------
    // 1) RASTER (PNG único)
    // -----------------------------
    const ehRaster = (config.tipo === "raster") || (config.isRaster === true);

    if (ehRaster) {
        const url = config.raster?.url || config.url; // compat
        const bounds = config.raster?.bounds || config.bounds; // compat
        const opacity = config.raster?.opacity ?? 1.0;

        if (!url || !bounds) {
            console.warn("Raster sem url/bounds:", config);
            return;
        }

        layerLeaflet = L.imageOverlay(url, bounds, {
            pane: paneName,
            opacity: opacity,
            interactive: false
        });

        // Raster já nasce carregado (não tem fetch de geojson)
        layerLeaflet.dadosCarregados = true;
    }

    // -----------------------------
    // 2) VETOR - PONTOS (Cluster)
    // -----------------------------
    else if (config.isPoint) {
        if (typeof L.markerClusterGroup === 'function') {
            layerLeaflet = L.markerClusterGroup({
                showCoverageOnHover: false,
                maxClusterRadius: 35,
                clusterPane: paneName,
                iconCreateFunction: function(cluster) {
                    var childCount = cluster.getChildCount();
                    var c = ' marker-cluster-';
                    if (childCount < 10) c += 'small';
                    else if (childCount < 50) c += 'medium';
                    else c += 'large';
                    return new L.DivIcon({
                        html: '<div><span>' + childCount + '</span></div>',
                        className: 'marker-cluster' + c,
                        iconSize: new L.Point(40, 40)
                    });
                }
            });
        } else {
            layerLeaflet = L.geoJSON(null, { pane: paneName });
        }
        layerLeaflet.dadosCarregados = false;
    }

    // -----------------------------
    // 3) VETOR - POLÍGONOS/LINHAS
    // -----------------------------
    else {
        layerLeaflet = L.geoJSON(null, { pane: paneName });
        layerLeaflet.dadosCarregados = false;
    }

    // Registra na lista global
    allLayers[config.id] = { layer: layerLeaflet, config: config };

    // Adiciona ao Menu de Camadas
    if (config.menuVisible !== false) {
        if (config.group && config.group.trim() !== "") {
            groupedControl.addOverlay(layerLeaflet, config.label, config.group);
        } else {
            groupedControl.addOverlay(layerLeaflet, config.label);
        }
    }

    // =========================================================
    // EXIBIÇÃO INICIAL (COM DESBLOQUEIO DE TELA)
    // =========================================================
    if (config.visible) {
        // Colocamos um pequeno atraso de 150ms.
        // Isso dá tempo pro navegador "respirar", desenhar o fundo do mapa,
        // o menu e tirar a tela branca ANTES de fazer o trabalho pesado dos dados.
        setTimeout(() => {
            if (!ehRaster) {
                carregarDadosReais(layerLeaflet, config);
            }
            layerLeaflet.addTo(map);
        }, 150);
    }

    // Lazy Load (só pra vetor que for ligado depois manualmente)
    layerLeaflet.on('add', function() {
        if (!this.dadosCarregados && !ehRaster) {
            carregarDadosReais(this, config);
        }
    });
}

// === CARREGAR DADOS (Versão Corrigida com 'Cola' da Configuração) ===
async function carregarDadosReais(layerLeaflet, config) {
    try {
        const res = await fetch(config.url);
        if (!res.ok) throw new Error(`Falha HTTP ${res.status}`);
        const geojsonData = await res.json();
        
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
                pointToLayer: (f, ll) => L.circleMarker(ll, {radius:1, stroke:false, fill:false}), 
                style: {opacity: 0, fillOpacity: 0} 
            });
            searchLayerGroup.addLayer(searchGeoJson);
        }

        // === CASO 1: PONTOS ===
        if (config.isPoint && typeof L.markerClusterGroup === 'function') {
            const pointsLayer = L.geoJSON(geojsonData, {
                pointToLayer: (feature, latlng) => {
                    const style = calcularEstilo(feature);
                    if (config.iconUrl) {
                        return L.marker(latlng, {
                            icon: L.icon({
                                iconUrl: config.iconUrl,
                                iconSize: [24, 24], iconAnchor: [12, 12], popupAnchor: [0, -12]
                            }), pane: paneName
                        });
                    }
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
        } 
        
        // === CASO 2: POLÍGONOS ===
        else {
            layerLeaflet.options.style = calcularEstilo;
            layerLeaflet.options.onEachFeature = (feature, layer) => {
                layer.options.originalStyle = calcularEstilo(feature);
                layer.featureConfig = config;

                configurarPopupLimpo(feature, layer, config.popupFields);

                if (config.tooltipField && feature.properties && feature.properties[config.tooltipField]) {
                    layer.bindTooltip(String(feature.properties[config.tooltipField]), {
                        sticky: true, direction: 'auto', className: 'custom-tooltip'
                    });
                }
            };
            layerLeaflet.addData(geojsonData);
        }
        layerLeaflet.dadosCarregados = true;
    } catch (err) { console.warn(`Erro: ${config.label}`, err); }
}

// Variável global para o carrossel (Mantenha no topo ou solta no arquivo)
var carouselStates = {}; 

// === FUNÇÃO POPUP ATUALIZADA (BLINDADA E COM TRATAMENTO DE VAZIOS) ===
function configurarPopupLimpo(feature, layer, camposPermitidos) {
    if (feature.properties) {
        if (layer.options) layer.options.interactive = true; 
        
        // 1. Recupera a configuração da camada
        let configLayer = layer.featureConfig;
        if (!configLayer) {
            for(let id in allLayers) {
                let r = allLayers[id].layer;
                if(r === layer || (r.hasLayer && r.hasLayer(layer))) { configLayer = allLayers[id].config; break; }
            }
        }

        // Função auxiliar para limpar textos (remove acentos, espaços e deixa minúsculo)
        const limpar = (texto) => {
            if (!texto) return "";
            return String(texto).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
        };

        let html = '<div style="max-height: 300px; overflow-y: auto; overflow-x: hidden;">';
        let dadosEncontrados = 0;

        // 2. MONTAGEM DA TABELA DE DADOS
        let htmlTabela = '<table style="width:100%; border-collapse:collapse;">';
        
        // MODO A: Usa a configuração definida no Plugin
        if (camposPermitidos && Object.keys(camposPermitidos).length > 0) {
            if (camposPermitidos["_popup_desativado_"]) return;

            for (let campoReal in camposPermitidos) {
                // Tenta encontrar a chave no GeoJSON ignorando diferenças de escrita
                let alvo = limpar(campoReal);
                let chaveEncontrada = Object.keys(feature.properties).find(k => limpar(k) === alvo);

                if (chaveEncontrada) {
                    let valor = feature.properties[chaveEncontrada];
                    let config = camposPermitidos[campoReal]; 
                    if (typeof config === 'string') config = { alias: config, tipo: 'inline_label' };
                    
                    // LÓGICA DE VALOR VAZIO VS VALOR REAL
                    let valorParaExibir = valor;
                    let isVazio = (valor === null || valor === undefined || String(valor).trim() === "");

                    if (isVazio) {
                        // Se vazio, mostra mensagem padrão
                        valorParaExibir = '<span style="color:#999; font-style:italic;">sem informação</span>';
                    } else {
                        // Se numérico decimal, formata PT-BR
                        if (typeof valor === 'number' && !Number.isInteger(valor)) {
                            valorParaExibir = valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
                        }
                    }

                    dadosEncontrados++;
                    let styleVal = config.destaque ? "font-weight:bold; font-size:1.1em; color:#007bff;" : "";
                    
                    // Renderiza a linha
                    if (config.tipo === 'no_label') {
                        htmlTabela += `<tr><td colspan="2" style="text-align:center; ${styleVal}">${valorParaExibir}</td></tr>`;
                    } else {
                        htmlTabela += `<tr>
                            <td style="padding:4px; border-bottom:1px solid #eee; color:#666; width:40%;"><strong>${config.alias}</strong></td>
                            <td style="padding:4px; border-bottom:1px solid #eee; ${styleVal}">${valorParaExibir}</td>
                        </tr>`;
                    }
                }
            }
        }
        
        // MODO B: FALLBACK (Se a configuração falhar ou não existir, mostra tudo)
        if (dadosEncontrados === 0) {
            htmlTabela = '<table style="width:100%; border-collapse:collapse;">';
            // Aviso discreto (só aparece se cair no modo de segurança)
            if (camposPermitidos && Object.keys(camposPermitidos).length > 0) {
                htmlTabela += '<tr><td colspan="2" style="background:#fff3cd; color:#856404; padding:5px; font-size:10px; text-align:center;">⚠️ Exibindo dados brutos (verifique config)</td></tr>';
            }
            
            for (let prop in feature.properties) {
                let valor = feature.properties[prop];
                // No modo bruto, escondemos vazios para não poluir
                if (valor !== null && valor !== undefined && String(valor).trim() !== "") {
                    dadosEncontrados++;
                    htmlTabela += `<tr>
                        <td style="padding:4px; border-bottom:1px solid #eee; color:#666;"><strong>${prop}</strong></td>
                        <td style="padding:4px; border-bottom:1px solid #eee;">${valor}</td>
                    </tr>`;
                }
            }
        }
        htmlTabela += '</table>';

        // 3. IMAGENS (Mini Galeria)
        let htmlImagens = "";
        if (configLayer && configLayer.manualImageKey && configLayer.manualImagesMap) {
            let valorChave = feature.properties[configLayer.manualImageKey];
            let valorString = String(valorChave || "").trim().toLowerCase(); 
            let dadosImagem = null;
            
            // Busca Imagem (Tentativa 1: Exata)
            if (configLayer.manualImagesMap) {
                for (let chaveJSON in configLayer.manualImagesMap) {
                    if (chaveJSON.trim().toLowerCase() === valorString) {
                        dadosImagem = configLayer.manualImagesMap[chaveJSON]; break;
                    }
                }
                // Busca Imagem (Tentativa 2: Limpa/Agressiva)
                if (!dadosImagem) {
                    let alvoImg = limpar(valorChave);
                    for (let chaveJSON in configLayer.manualImagesMap) {
                        if (limpar(chaveJSON) === alvoImg) {
                            dadosImagem = configLayer.manualImagesMap[chaveJSON]; break;
                        }
                    }
                }
            }
            
            if (dadosImagem) {
                let listaImagens = (Array.isArray(dadosImagem)) ? dadosImagem : [dadosImagem];
                if (listaImagens.length > 0) {
                    popupImagensAtual = listaImagens; 
                    let dadosStr = JSON.stringify(listaImagens).replace(/"/g, '&quot;');
                    htmlImagens += `<div class="mini-gallery-container" onclick="abrirGaleria(${dadosStr})" title="Clique para ampliar">`;
                    listaImagens.forEach((img, idx) => {
                        let activeClass = (idx === 0) ? 'active' : '';
                        htmlImagens += `<div class="mini-gallery-slide ${activeClass}" style="background-image: url('${img}');"></div>`;
                    });
                    htmlImagens += `</div>`;
                    
                    // Bolinhas da galeria
                    if (listaImagens.length > 1) {
                        htmlImagens += `<div class="mini-gallery-dots">`;
                        listaImagens.forEach((_, idx) => {
                            let activeClass = (idx === 0) ? 'active' : '';
                            htmlImagens += `<div class="mini-dot ${activeClass}"></div>`;
                        });
                        htmlImagens += `</div>`;
                    }
                }
            }
        }

        // Montagem Final
        html += htmlImagens + htmlTabela + '</div>';
        
        // Só vincula o popup se tiver conteúdo
        if (dadosEncontrados > 0 || htmlImagens !== "") {
            layer.bindPopup(html, { maxWidth: 320, className: 'custom-popup', closeButton: true, autoPan: true });
        }
    }
}

function configurarBotaoMenu(container) {
    if (!container) return;
    L.DomEvent.disableClickPropagation(container);
    L.DomEvent.disableScrollPropagation(container);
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
                        gruposMovidos.add(config.group);
                        break;
                    }
                }
            }
        } else {
            const labels = container.querySelectorAll('label');
            for (let l of labels) { if (l.innerText.trim() === config.label.trim()) { container.appendChild(l); break; } }
        }
    });
}
// === FUNÇÃO GLOBAL PARA MOVER O CARROSSEL ===
window.moverSlide = function(id, direcao, total) {
    if (typeof carouselStates[id] === 'undefined') carouselStates[id] = 0;
    
    let atual = carouselStates[id];
    let novo = atual + direcao;

    // Loop infinito (se passar do último, volta pro primeiro)
    if (novo < 0) novo = total - 1;
    if (novo >= total) novo = 0;

    carouselStates[id] = novo;

    const track = document.getElementById('track_' + id);
    const counter = document.getElementById('count_' + id);

    if (track) {
        track.style.transform = `translateX(-${novo * 100}%)`;
    }
    if (counter) {
        counter.innerText = `${novo + 1}/${total}`;
    }
};

// ============================================================
// LÓGICA DA GALERIA MODAL (Tela Cheia)
// ============================================================

window.abrirGaleria = function(imagens) {
    // Garante que é um array
    if (!Array.isArray(imagens)) imagens = [imagens];
    
    galeriaImagens = imagens;
    galeriaIndice = 0;
    
    const modal = document.getElementById('gallery-modal');
    const containerSlides = document.getElementById('gallery-slides');
    const containerDots = document.getElementById('gallery-dots');
    
    // Limpa conteúdo anterior
    containerSlides.innerHTML = '';
    containerDots.innerHTML = '';
    
    // Cria Slides e Dots
    imagens.forEach((imgSrc, index) => {
        // 1. Slide (Div com background-image para usar cover)
        const slide = document.createElement('div');
        slide.className = index === 0 ? 'gallery-slide active' : 'gallery-slide';
        slide.style.backgroundImage = `url('${imgSrc}')`;
        containerSlides.appendChild(slide);
        
        // 2. Dot (Bolinha)
        const dot = document.createElement('div');
        dot.className = index === 0 ? 'gallery-dot active' : 'gallery-dot';
        dot.onclick = function() { irParaSlide(index); }; // Clique manual
        containerDots.appendChild(dot);
    });
    
    // Mostra Modal
    modal.style.display = 'block';
    
    // Inicia Timer se tiver mais de 1 imagem
    if (imagens.length > 1) {
        containerDots.style.display = 'flex'; // Mostra bolinhas
        iniciarTimerGaleria();
    } else {
        containerDots.style.display = 'none'; // Esconde bolinhas se for só 1
    }
};

window.fecharGaleria = function() {
    const modal = document.getElementById('gallery-modal');
    modal.style.display = 'none';
    pararTimerGaleria();
};

window.irParaSlide = function(index) {
    const slides = document.querySelectorAll('.gallery-slide');
    const dots = document.querySelectorAll('.gallery-dot');
    
    // Remove classe ativa atual
    slides[galeriaIndice].classList.remove('active');
    if(dots[galeriaIndice]) dots[galeriaIndice].classList.remove('active');
    
    // Atualiza índice
    galeriaIndice = index;
    if (galeriaIndice >= slides.length) galeriaIndice = 0;
    if (galeriaIndice < 0) galeriaIndice = slides.length - 1;
    
    // Adiciona classe ativa nova
    slides[galeriaIndice].classList.add('active');
    if(dots[galeriaIndice]) dots[galeriaIndice].classList.add('active');
    
    // Reinicia o timer para dar tempo de ver a nova foto
    pararTimerGaleria();
    iniciarTimerGaleria();
};

function iniciarTimerGaleria() {
    if (galeriaImagens.length <= 1) return;
    
    // Muda a cada 2.5 segundos (2500ms)
    galeriaIntervalo = setInterval(() => {
        irParaSlide(galeriaIndice + 1);
    }, 2500);
}

function pararTimerGaleria() {
    if (galeriaIntervalo) clearInterval(galeriaIntervalo);
}

// Fecha ao clicar fora da imagem
document.getElementById('gallery-modal').addEventListener('click', function(e) {
    if (e.target === this) fecharGaleria();
});





// ============================================================
// FUNÇÕES DA GALERIA TELA CHEIA (COM ZOOM, PAN E TOUCH)
// ============================================================

window.abrirGaleria = function(imagens) {
    if (!Array.isArray(imagens)) imagens = [imagens];
    galeriaImagens = imagens;
    galeriaIndice = 0;
    
    const modal = document.getElementById('gallery-modal');
    const containerSlides = document.getElementById('gallery-slides');
    const containerDots = document.getElementById('gallery-dots');
    
    containerSlides.innerHTML = '';
    containerDots.innerHTML = '';
    
    imagens.forEach((imgSrc, index) => {
        // Cria container do slide
        const slide = document.createElement('div');
        slide.className = index === 0 ? 'gallery-slide active' : 'gallery-slide';
        
        // Cria a IMAGEM REAL (não background)
        const img = document.createElement('img');
        img.src = imgSrc;
        img.draggable = false; // Impede o fantasma do drag nativo
        
        // Ativa a mágica do Zoom na imagem
        adicionarZoomPan(img);
        
        slide.appendChild(img);
        containerSlides.appendChild(slide);
        
        // Cria Dot
        const dot = document.createElement('div');
        dot.className = index === 0 ? 'gallery-dot active' : 'gallery-dot';
        dot.onclick = function(e) { e.stopPropagation(); irParaSlide(index); }; 
        containerDots.appendChild(dot);
    });
    
    modal.style.display = 'block';
    
    pararTimerGaleria();
    if (imagens.length > 1) {
        containerDots.style.display = 'flex';
        iniciarTimerGaleria();
    } else {
        containerDots.style.display = 'none';
    }
};

window.fecharGaleria = function() {
    document.getElementById('gallery-modal').style.display = 'none';
    pararTimerGaleria();
};

window.irParaSlide = function(index) {
    const slides = document.querySelectorAll('.gallery-slide');
    const dots = document.querySelectorAll('.gallery-dot');
    
    // Reseta o zoom da imagem que está saindo (opcional, mas bom pra memória)
    const imgAnterior = slides[galeriaIndice].querySelector('img');
    if(imgAnterior) resetarImagem(imgAnterior);

    slides.forEach(s => s.classList.remove('active'));
    dots.forEach(d => d.classList.remove('active'));
    
    let proximo = index;
    if (proximo >= slides.length) proximo = 0;
    if (proximo < 0) proximo = slides.length - 1;
    
    galeriaIndice = proximo;
    
    if(slides[proximo]) slides[proximo].classList.add('active');
    if(dots[proximo]) dots[proximo].classList.add('active');
    
    // Reseta o timer para dar tempo de ver
    pararTimerGaleria();
    iniciarTimerGaleria();
};

function iniciarTimerGaleria() {
    if (galeriaImagens.length <= 1) return;
    galeriaIntervalo = setInterval(() => { irParaSlide(galeriaIndice + 1); }, 2500);
}

function pararTimerGaleria() {
    if (galeriaIntervalo) clearInterval(galeriaIntervalo);
}

// === ENGINE DE ZOOM E PAN (CORRIGIDO PARA CENTRO) ===
function adicionarZoomPan(img) {
    let scale = 1;
    let pointX = 0;
    let pointY = 0;
    let startX = 0;
    let startY = 0;
    let panning = false;

    // Aplica as mudanças visuais
    const setTransform = () => {
        img.style.transform = `translate(${pointX}px, ${pointY}px) scale(${scale})`;
    };

    // 1. ZOOM COM SCROLL (Mouse)
    img.addEventListener('wheel', function(e) {
        e.preventDefault();
        pararTimerGaleria();

        // Limites de zoom
        const scaleSensitivity = 0.1;
        const delta = -Math.sign(e.deltaY);
        const oldScale = scale;
        
        // Calcula novo zoom
        scale += delta * scaleSensitivity;
        if (scale < 1) scale = 1;
        if (scale > 5) scale = 5;

        // SE TIVER ZOOM: Calcula compensação para dar zoom onde o mouse está
        if (scale > 1) {
            const rect = img.getBoundingClientRect();
            // Centro atual da imagem na tela
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            
            // Distância do mouse até o centro
            const mouseX = e.clientX - centerX;
            const mouseY = e.clientY - centerY;
            
            // Fator de crescimento
            const factor = scale / oldScale;
            
            // Empurra a imagem na direção oposta para manter o mouse no lugar
            pointX -= mouseX * (factor - 1);
            pointY -= mouseY * (factor - 1);
        } else {
            // SE O ZOOM FOR 1 (ou menor), RESETA PARA O CENTRO
            pointX = 0;
            pointY = 0;
        }

        setTransform();
    });

    // 2. ARRASTAR E TOUCH (Pinça)
    let evCache = [];
    let prevDiff = -1;

    img.onpointerdown = function(e) {
        e.preventDefault();
        pararTimerGaleria();
        evCache.push(e);
        
        // Inicia arrasto apenas se tiver zoom
        if (evCache.length === 1 && scale > 1) {
            panning = true;
            // Salva onde clicou, descontando o que já moveu
            startX = e.clientX - pointX;
            startY = e.clientY - pointY;
            img.style.cursor = 'grabbing';
            img.style.transition = 'none'; // Remove transição para arrasto rápido
        }
    };

    img.onpointermove = function(e) {
        const index = evCache.findIndex(ev => ev.pointerId === e.pointerId);
        if (index >= 0) evCache[index] = e;

        // CASO A: PINÇA (2 Dedos - Zoom)
        if (evCache.length === 2) {
            const curDiff = Math.hypot(
                evCache[0].clientX - evCache[1].clientX,
                evCache[0].clientY - evCache[1].clientY
            );

            if (prevDiff > 0) {
                const diff = curDiff - prevDiff;
                const oldScale = scale;
                
                // Sensibilidade do dedo
                scale += diff * 0.01;
                
                if (scale < 1) scale = 1; 
                if (scale > 5) scale = 5;

                // Lógica simples de zoom central para pinça (mais estável)
                if(scale === 1) { pointX = 0; pointY = 0; }
                
                setTransform();
            }
            prevDiff = curDiff;
            return;
        }

        // CASO B: ARRASTAR (1 Dedo/Mouse)
        if (panning && scale > 1 && evCache.length === 1) {
            e.preventDefault();
            pointX = e.clientX - startX;
            pointY = e.clientY - startY;
            setTransform();
        }
    };

    const pointerUpHandler = function(e) {
        const index = evCache.findIndex(ev => ev.pointerId === e.pointerId);
        if (index >= 0) evCache.splice(index, 1);
        
        if (evCache.length < 2) prevDiff = -1;

        if (evCache.length === 0) {
            panning = false;
            img.style.cursor = 'grab';
            img.style.transition = 'transform 0.1s linear'; // Devolve a suavidade
            
            // Se soltou e o zoom é 1, garante centralização
            if(scale <= 1) {
                scale = 1; pointX = 0; pointY = 0;
                setTransform();
            }
        }
    };

    img.onpointerup = pointerUpHandler;
    img.onpointercancel = pointerUpHandler;
    img.onpointerout = pointerUpHandler;
    img.onpointerleave = pointerUpHandler;

    // 3. DUPLO CLIQUE (Reset ou Zoom Max)
    let lastTap = 0;
    img.addEventListener('click', function(e) {
        const currentTime = new Date().getTime();
        const tapLength = currentTime - lastTap;
        pararTimerGaleria();

        if (tapLength < 300 && tapLength > 0) {
            if (scale > 1) {
                // Reseta
                scale = 1; pointX = 0; pointY = 0;
            } else {
                // Zoom de 2.5x no ponto clicado
                scale = 2.5;
                // Ajuste grosseiro para centralizar onde clicou
                // (Para precisão perfeita, usaria a lógica do wheel, mas assim já resolve)
            }
            setTransform();
        }
        lastTap = currentTime;
    });
}

function resetarImagem(img) {
    // Reseta zoom ao trocar de slide
    img.style.transform = `translate(0px, 0px) scale(1)`;
}

// Evento de clique fora (Overlay)
const modalEl = document.getElementById('gallery-modal');
if (modalEl) {
    modalEl.addEventListener('click', function(e) {
        // Verifica se clicou no fundo preto, nos containers vazios ou no botão X
        // Se clicar na IMAGEM ou nos DOTS, não entra aqui e não fecha
        const classe = e.target.classList;
        if (e.target.id === 'gallery-modal' || 
            classe.contains('gallery-container') || 
            classe.contains('gallery-slides') || 
            classe.contains('gallery-slide') || 
            classe.contains('close-modal')) {
            fecharGaleria();
        }
    });
}

// ============================================================
// FUNÇÃO BOTÃO ANM (MINERAÇÃO)
// ============================================================
function verificarBotaoANM(configGlobal) {
    // Verifica título no config.json
    if (configGlobal && configGlobal.title) {
        const tituloNormalizado = configGlobal.title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        
        // Se tiver mineração/mineracao no nome, cria o botão
        if (tituloNormalizado.includes("mineracao")) {
            criarBotaoANM();
        }
    }
}

function criarBotaoANM() {
    // 1. Cria o Sidebar (Container do Iframe)
    const sidebar = document.createElement('div');
    sidebar.id = 'anm-sidebar';
    sidebar.className = 'anm-sidebar';
    sidebar.innerHTML = `<iframe src="https://sistemas.anm.gov.br/SCM/Extra/site/admin/dadosProcesso.aspx"></iframe>`;
    document.body.appendChild(sidebar);

    // 2. Cria o Botão Verde Redondo (52px)
    const btn = document.createElement('div');
    btn.className = 'anm-search-btn';
    btn.title = "Consultar Processo ANM";
    
    // Evento de Clique
    btn.onclick = function() {
        const side = document.getElementById('anm-sidebar');
        
        // Alterna classe .open (que controla posição, cor e Z-Index no CSS)
        if (side.classList.contains('open')) {
            side.classList.remove('open');
            btn.classList.remove('open');
        } else {
            side.classList.add('open');
            btn.classList.add('open');
        }
    };

    // Adiciona o botão ao container do mapa
    // Usamos o container do mapa para ele herdar o posicionamento relativo se necessário
    const mapDiv = document.getElementById('map');
    if (mapDiv) mapDiv.appendChild(btn);
}

// ============================================================
// SOLUÇÃO DEFINITIVA: ANTI-TOOLTIPS TRAVADOS AO ARRASTAR
// ============================================================
map.on('dragstart', function() {
    // 1. Fecha qualquer tooltip aberto no momento do clique inicial
    map.eachLayer(function(layer) {
        if (layer.closeTooltip) layer.closeTooltip();
    });
    
    // 2. Desliga a sensibilidade do mouse em todos os polígonos/pontos
    // Isso impede que eles ativem enquanto você roda a setinha segurando o clique
    document.querySelectorAll('.leaflet-interactive').forEach(function(el) {
        el.style.pointerEvents = 'none';
    });
});

map.on('dragend', function() {
    // 3. Religa a sensibilidade do mouse ao soltar o botão
    document.querySelectorAll('.leaflet-interactive').forEach(function(el) {
        el.style.pointerEvents = ''; // Volta ao estado normal
    });
});
iniciarAtlas();
// ============================================================
// SISTEMA DE EXPORTAÇÃO (FILTRADO POR POPUP) E MENU 3 PONTOS
// ============================================================

// Cria o container do Menu VAZIO (o HTML será gerado dinamicamente na hora de abrir)
const dropdownHtml = `<div id="download-dropdown" class="download-dropdown"></div>`;
if (!document.getElementById('download-dropdown')) {
    document.body.insertAdjacentHTML('beforeend', dropdownHtml);
}

let camadaAlvoDownload = null;

function abrirMenuDownload(e, layerId) {
    const dropdown = document.getElementById('download-dropdown');
    const config = allLayers[layerId].config; 

    // Lógica de Toggle (Fecha se clicar de novo no mesmo botão)
    if (dropdown.style.display === 'block' && camadaAlvoDownload === layerId) {
        dropdown.style.display = 'none';
        camadaAlvoDownload = null;
        return; 
    }

    camadaAlvoDownload = layerId;
    
    // =========================================================
    // CONSTRUÇÃO DINÂMICA DO CONTEÚDO DO MENU
    // =========================================================
    let htmlContent = "";
    
    // 1. DADOS PARA DOWNLOAD
    if (!config.isRaster) {
        htmlContent += `
            <div class="dl-header">BAIXAR DADOS COMO:</div>
            <div class="dl-item" onclick="executarDownload('geojson')">📄 GeoJSON (.geojson)</div>
            <div class="dl-item" onclick="executarDownload('kml')">📍 Google Earth (.kml)</div>
            <div class="dl-item" onclick="executarDownload('xlsx')">📗 Excel (.xlsx)</div>
            <div class="dl-item" onclick="executarDownload('csv')">📊 Planilha (.csv)</div>
        `;
    }

    // 2. INFORMAÇÕES
    let temInfo = config.infoFonte || config.infoData || config.infoDesc;
    
    if (temInfo) {
        if (!config.isRaster) {
            htmlContent += `<div style="border-top:1px solid #eee; margin: 4px 0;"></div>`;
        }
        
        htmlContent += `<div class="dl-header" style="background:#f9f9f9;">INFORMAÇÕES:</div>`;
        
        if (config.infoFonte) htmlContent += `<div class="info-item"><b>Fonte:</b> ${config.infoFonte}</div>`;
        if (config.infoData) htmlContent += `<div class="info-item"><b>Atualização:</b> ${config.infoData}</div>`;
        if (config.infoDesc) htmlContent += `<div class="info-item"><b>Desc:</b> ${config.infoDesc}</div>`;
    }
    
    // 3. FALLBACK
    if (config.isRaster && !temInfo) {
        htmlContent += `<div class="info-item" style="font-style:italic; text-align:center; padding-top:10px;">Camada visual<br>Sem informações extras.</div>`;
    }

    dropdown.innerHTML = htmlContent;

    // =========================================================
    // POSICIONAMENTO
    // =========================================================
    const menuLeaflet = document.querySelector('.leaflet-control-layers');
    if (menuLeaflet && dropdown.parentNode !== menuLeaflet) {
        menuLeaflet.appendChild(dropdown);
    }

    dropdown.style.display = 'block';
    
    let posX = e.clientX; 
    let posY = e.clientY;
    const larguraMenu = dropdown.offsetWidth || 180; 
    const alturaMenu = dropdown.offsetHeight || 150;

    if (posX + larguraMenu > window.innerWidth) posX = e.clientX - larguraMenu - 5;
    if (posY + alturaMenu > window.innerHeight) posY = e.clientY - alturaMenu - 5;

    dropdown.style.left = posX + 'px';
    dropdown.style.top = posY + 'px';
    
    // =========================================================
    // LÓGICA DE FECHAMENTO (CORRIGIDA)
    // =========================================================
    const fecharMenu = (evt) => {
        dropdown.style.display = 'none';
        
        // Remove os ouvintes para não pesar a memória
        document.removeEventListener('click', fecharMenu);
        const containerLayers = document.querySelector('.leaflet-control-layers');
        if (containerLayers) containerLayers.removeEventListener('click', fecharMenu);
    };
    
    // Adiciona delay para não fechar imediatamente
    setTimeout(() => {
        // 1. Ouve cliques no site geral
        document.addEventListener('click', fecharMenu);
        
        // 2. Ouve cliques dentro do próprio menu de camadas (MUDANÇA IMPORTANTE)
        // O Leaflet bloqueia a propagação, então precisamos ouvir o container diretamente
        const containerLayers = document.querySelector('.leaflet-control-layers');
        if (containerLayers) {
            containerLayers.addEventListener('click', fecharMenu);
        }
    }, 10);
}

function executarDownload(formato) {
    if (!camadaAlvoDownload) return;
    const camadaInfo = allLayers[camadaAlvoDownload];
    const config = camadaInfo.config;
    
    // Trava de Segurança: Como o mapa tem Lazy Load, a camada precisa estar ligada
    if (!camadaInfo.layer.dadosCarregados) {
        alert("Para exportar os dados, ative a camada no mapa primeiro para carregá-los da base.");
        return;
    }

    const rawGeoJson = camadaInfo.layer.toGeoJSON();
    let camposPermitidos = config.popupFields || {};
    const isDesativado = camposPermitidos["_popup_desativado_"];
    
    const limpa = (texto) => String(texto).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
    
    // Mapeia os campos permitidos para seus respectivos Aliases (Nomes Bonitos)
    let mapaChaves = {};
    if (!isDesativado) {
        for (let cReal in camposPermitidos) {
            mapaChaves[limpa(cReal)] = camposPermitidos[cReal].alias || cReal;
        }
    }
    
    let featuresFiltradas = [];
    let arrayParaPlanilha = []; 
    
    // Processamento das feições (Filtro)
    rawGeoJson.features.forEach(feat => {
        let newProps = {};
        
        // Se houver configuração de popup, extrai APENAS esses dados e renomeia para o Alias
        if (!isDesativado && Object.keys(mapaChaves).length > 0) {
            for (let propOrig in feat.properties) {
                let pLimpo = limpa(propOrig);
                if (mapaChaves[pLimpo]) {
                    newProps[mapaChaves[pLimpo]] = feat.properties[propOrig];
                }
            }
        } else {
            // Se o popup estiver desativado ou sem config, barra os dados (ou envia cru se preferir)
            if(isDesativado) newProps = {"Aviso": "Dados restritos."};
            else newProps = feat.properties;
        }
        
        featuresFiltradas.push({
            type: "Feature",
            geometry: feat.geometry,
            properties: newProps
        });
        
        // Separa dados para Planilhas (CSV/Excel) - Adiciona Lat/Lon se for Ponto
        let itemPlanilha = { ...newProps };
        if (feat.geometry && feat.geometry.type === "Point") {
            itemPlanilha["Latitude"] = feat.geometry.coordinates[1];
            itemPlanilha["Longitude"] = feat.geometry.coordinates[0];
        }
        arrayParaPlanilha.push(itemPlanilha);
    });

    const finalGeoJson = { type: "FeatureCollection", features: featuresFiltradas };
    const fileName = config.id + "_dados";

    // EXPORTADORES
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
            } else {
                alert("Biblioteca KML não carregou. Verifique sua conexão com a internet.");
            }
        }
        else if (formato === 'csv') {
            const csvStr = converterParaCSV(arrayParaPlanilha);
            const blob = new Blob(["\uFEFF" + csvStr], {type: "text/csv;charset=utf-8;"}); // \uFEFF força o Excel a ler Acentos(UTF-8)
            salvarArquivo(blob, fileName + ".csv");
        }
        else if (formato === 'xlsx') {
            if (typeof XLSX !== 'undefined') {
                const ws = XLSX.utils.json_to_sheet(arrayParaPlanilha);
                const wb = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb, ws, "Dados_Filtrados");
                XLSX.writeFile(wb, fileName + ".xlsx");
            } else {
                alert("Biblioteca do Excel não carregou. Verifique sua conexão com a internet.");
            }
        }
    } catch (err) {
        alert("Erro ao exportar os dados.");
        console.error(err);
    }
    
    document.getElementById('download-dropdown').style.display = 'none';
}

function salvarArquivo(blob, nome) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function converterParaCSV(arr) {
    if (arr.length === 0) return "Nenhum dado encontrado";
    const chaves = Object.keys(arr[0]);
    const cabecalho = chaves.join(";") + "\n";
    const linhas = arr.map(obj => {
        return chaves.map(k => {
            let val = obj[k];
            if (val === null || val === undefined) return "";
            val = String(val).replace(/"/g, '""'); // escapa aspas
            if (val.search(/("|,|\n|;)/g) >= 0) val = `"${val}"`; 
            return val;
        }).join(";");
    }).join("\n");
    return cabecalho + linhas;
}
/* ============================================================ */
/* CONTROLE DE TEMPO DO LOADER (EXATOS 3 SEGUNDOS)              */
/* ============================================================ */
window.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        const loader = document.getElementById('loader');
        if (loader) {
            // Inicia o esmaecimento (fade out)
            loader.style.opacity = '0'; 
            
            // Espera a animação de meio segundo terminar e remove da tela
            setTimeout(() => {
                loader.style.display = 'none';
            }, 500);
        }
    }, 3000); // 3000 milissegundos = 3 segundos
});