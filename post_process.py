import re

def modify_qgis_map_html(html_file_path, layers_to_defer):
    with open(html_file_path, 'r', encoding='utf-8') as f:
        content = f.read()

    modified_content = content
    for layer_name in layers_to_defer:
        json_var_name = layer_name.replace('layer_', 'json_')
        
        # Corrigido: Duplique as chaves literais para a f-string
        pattern = rf"var ({re.escape(layer_name)}) = new L.geoJson\({re.escape(json_var_name)}, {{"
        # Corrigido: Duplique as chaves literais para a f-string
        replacement = rf"var \1 = new L.geoJson(null, {{"
        
        modified_content = re.sub(pattern, replacement, modified_content)
        print(f"Modificado: {layer_name}")

    with open(html_file_path, 'w', encoding='utf-8') as f:
        f.write(modified_content)

if __name__ == "__main__":
    html_file = "mapa_qgis.html"
    
    all_data_layers = [
        "data/TerritriodeDesenvolvimento_2.js",
        "data/Municpios_3.js",
        "data/readeaplicaodaLeidaMataAtlnticaPI_4.js",
        "data/CorredorEcolgicoConfusesSerradaCapivaraPI_5.js",
        "data/UnidadesdeConservaoEstadualPI_6.js",
        "data/UnidadesdeConservaoFederalPIICMBIO2023_7.js",
        "data/ZonadeAmortecimentodasUCsPI3Km_8.js",
        "data/LinhaImperial_9.js",
        "data/reaLitgio_10.js",
        "data/DGC_13.js",
        "data/DECapuradoanual_14.js",
        "data/DEClimiteanual_15.js",
        "data/FECapuradoanual_16.js",
        "data/FEClimiteanual_17.js",
        "data/OperacaoSolar_18.js",
        "data/OperaoHdrica_19.js",
        "data/OperaoFssil_20.js",
        "data/OperaoElica_21.js",
        "data/OperaoBiomassa_22.js",
        "data/ConstruonoiniciadaElica_23.js",
        "data/ConstruonoiniciadaSolar_24.js",
        "data/ConstruoSolar_25.js",
        "data/EmpreendimentosInfraplanejado_26.js",
        "data/Linhadetransmisso138kVplanejada_27.js",
        "data/Linhadedistribuio138kVSimplificado_28.js",
        "data/Linhadedistribuio345kVSimplificado_29.js",
        "data/Linhadetransmisso69k_30.js",
        "data/Linhadetransmisso138kV_31.js",
        "data/Linhadetransmisso230kV_32.js",
        "data/Linhadetransmisso500kV_33.js",
        "data/SubestaesMdia_34.js",
        "data/SubestaesAlta_35.js"
    ]

    initially_loaded_scripts = [
        "data/Municpios_3.js",
        "data/LinhaImperial_9.js",
        "data/reaLitgio_10.js",
        "data/Linhadetransmisso69k_30.js",
        "data/Linhadetransmisso138kV_31.js",
        "data/Linhadetransmisso230kV_32.js",
        "data/Linhadetransmisso500kV_33.js"
    ]

    initially_loaded_layers = set([
        f"layer_{script.replace('data/', '').replace('.js', '')}" 
        for script in initially_loaded_scripts
    ])

    deferred_layers = [
        f"layer_{script.replace('data/', '').replace('.js', '')}" 
        for script in all_data_layers 
        if f"layer_{script.replace('data/', '').replace('.js', '')}" not in initially_loaded_layers
    ]

    modify_qgis_map_html(html_file, deferred_layers)
    print("Modificação concluída. Verifique o arquivo mapa_qgis.html")