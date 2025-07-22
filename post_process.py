import re

def modify_qgis_map_html(html_file_path, layers_to_defer):
    with open(html_file_path, 'r', encoding='utf-8') as f:
        content = f.read()

    modified_content = content
    for layer_name in layers_to_defer:
        json_var_name = layer_name.replace('layer_', 'json_')
        pattern = rf"var ({re.escape(layer_name)}) = new L.geoJson\({re.escape(json_var_name)}, {{"
        replacement = rf"var \1 = new L.geoJson(null, {{"
        modified_content = re.sub(pattern, replacement, modified_content)
        print(f"Modificado: {layer_name}")

    with open(html_file_path, 'w', encoding='utf-8') as f:
        f.write(modified_content)

if __name__ == "__main__":
    html_file = "mapa_qgis.html"

    all_data_layers = [
        "data/TerritriosdeDesenvolvimento_2.js",
        "data/Municpios_3.js",
        "data/readeaplicaodaLeidaMataAtlnticaPI_4.js",
        "data/CorredorEcolgicoConfusesSerradaCapivaraPI_5.js",
        "data/TerrasIndgenas_6.js",
        "data/UnidadesdeConservaoEstadualPI_7.js",
        "data/UnidadesdeConservaoFederalPIICMBIO2023_8.js",
        "data/ZonadeAmortecimentodasUCsPI3Km_9.js",
        "data/LinhaImperial_10.js",
        "data/reaLitgio_11.js",
        "data/DGC_14.js",
        "data/DECapuradoanual_15.js",
        "data/DEClimiteanual_16.js",
        "data/FECapuradoanual_17.js",
        "data/FEClimiteanual_18.js",
        "data/OperacaoSolar_19.js",
        "data/OperaoHdrica_20.js",
        "data/OperaoFssil_21.js",
        "data/OperaoElica_22.js",
        "data/OperaoBiomassa_23.js",
        "data/ConstruonoiniciadaElica_24.js",
        "data/ConstruonoiniciadaSolar_25.js",
        "data/ConstruoSolar_26.js",
        "data/EmpreendimentosInfraplanejado_27.js",
        "data/Linhadetransmisso138kVplanejada_28.js",
        "data/Linhadedistribuio138kVSimplificado_29.js",
        "data/Linhadedistribuio345kVSimplificado_30.js",
        "data/Linhadetransmisso69k_31.js",
        "data/Linhadetransmisso138kV_32.js",
        "data/Linhadetransmisso230kV_33.js",
        "data/Linhadetransmisso500kV_34.js",
        "data/SubestaesMdia_35.js",
        "data/SubestaesAlta_36.js"
    ]

    initially_loaded_scripts = [
        "data/Municpios_3.js",
        "data/LinhaImperial_10.js",
        "data/reaLitgio_11.js",
        "data/Linhadetransmisso69k_31.js",
        "data/Linhadetransmisso138kV_32.js",
        "data/Linhadetransmisso230kV_33.js",
        "data/Linhadetransmisso500kV_34.js"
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