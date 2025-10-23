// Variáveis globais
let bancoDados = new Map(); // Usar Map para melhor performance
let modalImportar, modalOverlay, textareaDados, resultadoContainer, statusCard, fileInputJson, btnImportarArquivoJson;
let modalRelatorio; // Nova variável para modal de relatório
let processandoDados = false;

// Configurações de performance
const CONFIG = {
    CHUNK_SIZE: 100, // Processar dados em chunks de 100 linhas
    DEBOUNCE_DELAY: 300, // Delay para debounce na busca
    MAX_LOCALSTORAGE_SIZE: 5 * 1024 * 1024, // 5MB limite para localStorage
    COMPRESSION_ENABLED: true
};

// Inicialização do aplicativo
document.addEventListener('DOMContentLoaded', function() {
    inicializarElementos();
    carregarDadosSalvos();
    configurarEventListeners();
    
    // Foco automático no campo de input
    document.getElementById('inputObjeto').focus();
});

// Inicializar referências dos elementos DOM
function inicializarElementos() {
    modalImportar = document.getElementById("modalImportar");
    fileInputJson = document.getElementById("fileInputJson");
    btnImportarArquivoJson = document.getElementById("btnImportarArquivoJson");
    modalRelatorio = document.getElementById('modalRelatorio');
    modalOverlay = document.getElementById('modalOverlay');
    textareaDados = document.getElementById('textareaDados');
    resultadoContainer = document.getElementById('resultadoContainer');
    statusCard = document.getElementById('statusCard');
}

// Configurar todos os event listeners
function configurarEventListeners() {
    // Botão importar dados
    document.getElementById("btnImportarDados").addEventListener("click", abrirModal);
    // Novo botão exportar dados
    document.getElementById("btnExportarDados").addEventListener("click", exportarDadosJSON);
    
    // Botão relatório
    document.getElementById('btnRelatorio').addEventListener('click', abrirRelatorio);
    
    // Botão avaliar
    document.getElementById('btnAvaliar').addEventListener('click', avaliarObjeto);
    
    // Enter no campo de input
    document.getElementById('inputObjeto').addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            avaliarObjeto();
        }
    });
    
    // Modal importar - botões
    document.getElementById("btnProcessarDados").addEventListener("click", processarDadosColados);
    btnImportarArquivoJson.addEventListener("click", importarJsonDoArquivo);
    document.getElementById('btnCancelar').addEventListener('click', fecharModal);
    document.querySelector('.close').addEventListener('click', fecharModal);
    
    // Modal relatório - botões
    document.getElementById('btnExportarRelatorio').addEventListener('click', exportarRelatorio);
    document.getElementById('btnFecharRelatorio').addEventListener('click', fecharRelatorio);
    document.querySelector('.close-relatorio').addEventListener('click', fecharRelatorio);
    
    // Fechar modal clicando no overlay
    modalOverlay.addEventListener('click', function(e) {
        if (modalImportar.classList.contains('show')) {
            fecharModal();
        } else if (modalRelatorio.classList.contains('show')) {
            fecharRelatorio();
        }
    });
    
    // Fechar modal com ESC
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') {
            if (modalImportar.classList.contains('show')) {
                fecharModal();
            } else if (modalRelatorio.classList.contains('show')) {
                fecharRelatorio();
            }
        }
    });
}

// Funções do Modal
function abrirModal() {
    modalImportar.classList.add('show');
    modalOverlay.classList.add('show');
    textareaDados.focus();
}

function fecharModal() {
    modalImportar.classList.remove('show');
    modalOverlay.classList.remove('show');
    textareaDados.value = '';
}

// Funções do Modal de Relatório
function abrirRelatorio() {
    if (bancoDados.size === 0) {
        alert('Nenhum banco de dados carregado. Importe os dados primeiro.');
        return;
    }
    
    gerarRelatorio();
    modalRelatorio.classList.add('show');
    modalOverlay.classList.add('show');
}

function fecharRelatorio() {
    modalRelatorio.classList.remove('show');
    modalOverlay.classList.remove('show');
}

// Função para exportar dados JSON
function importarJsonDoArquivo() {
    if (fileInputJson.files.length === 0) {
        alert("Por favor, selecione um arquivo JSON para importar.");
        return;
    }

    const file = fileInputJson.files[0];
    const reader = new FileReader();

    reader.onload = function(event) {
        const jsonContent = event.target.result;
        importarDadosJSON(jsonContent);
    };

    reader.onerror = function() {
        alert("Erro ao ler o arquivo.");
    };

    reader.readAsText(file);
}

function exportarDadosJSON() {
    if (bancoDados.size === 0) {
        alert("Nenhum dado para exportar.");
        return;
    }

    const dadosArray = Array.from(bancoDados.entries()).map(([codigo, dados]) => ({
        codigo: codigo,
        prazo: dados.prazo,
        prazoTexto: dados.prazoTexto
    }));

    const jsonContent = JSON.stringify(dadosArray, null, 2);
    const blob = new Blob([jsonContent], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = `dados-objetos-${new Date().toISOString().split("T")[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    alert("Dados exportados com sucesso para JSON!");
}

// Função para importar dados JSON
function importarDadosJSON(jsonString) {
    try {
        const dadosImportados = JSON.parse(jsonString);
        if (!Array.isArray(dadosImportados)) {
            throw new Error("Formato JSON inválido. Esperado um array de objetos.");
        }

        const novoBancoDados = new Map();
        dadosImportados.forEach(item => {
            if (item.codigo && item.prazo && item.prazoTexto) {
                novoBancoDados.set(item.codigo, { prazo: item.prazo, prazoTexto: item.prazoTexto });
            } else {
                console.warn("Item com formato inválido ignorado durante a importação:", item);
            }
        });

        bancoDados = novoBancoDados;
        console.log("Banco de dados após importação JSON:", bancoDados);
        salvarDados(); // Salva os dados importados no localStorage
        alert("Dados importados com sucesso!");
        fecharModal();
        // Atualiza a interface sem recarregar a página
        gerarRelatorio();
        // Se houver um objeto no campo de input, reavalia-o com os novos dados
        const inputObjeto = document.getElementById('inputObjeto');
        if (inputObjeto && inputObjeto.value.trim() !== '') {
            avaliarObjeto();
        }
    } catch (error) {
        alert("Erro ao importar dados JSON: " + error.message);
        console.error("Erro de importação JSON:", error);
    }
}

// Modificar processarDados para aceitar JSON ou texto tabulado
function processarDadosColados() {
    if (processandoDados) return;
    processandoDados = true;

    const dadosBrutos = textareaDados.value.trim();
    if (!dadosBrutos) {
        alert("Por favor, cole os dados no campo de texto.");
        processandoDados = false;
        return;
    }



    // Lógica existente para dados tabulados
    const linhas = dadosBrutos.split("\n").filter(line => line.trim() !== ''); // Ignora linhas vazias
    const novosDados = new Map();
    let linhasProcessadas = 0;

    function processarChunk() {
        const chunk = linhas.slice(linhasProcessadas, linhasProcessadas + CONFIG.CHUNK_SIZE);
        if (chunk.length === 0) {
            bancoDados = novosDados;
            salvarDados();
            alert("Dados processados e salvos com sucesso!");
            fecharModal();
            gerarRelatorio();
            processandoDados = false;
            fileInputJson.value = ''; // Limpa o input de arquivo após o processamento
            return;
        }

        chunk.forEach(linha => {
            const colunas = linha.split("\t");
            if (colunas.length >= 2) {
                const codigo = colunas[0].trim();
                const prazoTexto = colunas[1].trim();
                if (codigo && prazoTexto) {
                    const prazo = new Date(prazoTexto + "T23:59:59"); // Garante que o prazo é até o final do dia
                    if (!isNaN(prazo.getTime())) {
                        novosDados.set(codigo, { prazo: prazo.toISOString(), prazoTexto: prazoTexto });
                    } else {
                        console.warn(`Linha ignorada (data inválida): ${linha}`);
                    }
                } else {
                    console.warn(`Linha ignorada (código ou prazo vazio): ${linha}`);
                }
            } else {
                console.warn(`Linha ignorada (formato inválido): ${linha}`);
            }
        });

        linhasProcessadas += chunk.length;
        setTimeout(processarChunk, 0);
    }

    processarChunk();
}

// Função para gerar relatório
function gerarRelatorio() {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    
    // Contadores
    let totalObjetos = bancoDados.size;
    let vencidos = 0;
    let venceHoje = 0;
    let noPrazo = 0;
    
    // Contadores por sigla
    const siglas = new Map();
    
    // Processar cada objeto
    for (const [codigo, dados] of bancoDados) {
        // Calcular status do prazo
        const prazoDat = new Date(dados.prazo);
        prazoDat.setHours(0, 0, 0, 0);
        const diferencaDias = Math.ceil((prazoDat - hoje) / (1000 * 60 * 60 * 24));
        
        if (diferencaDias < 0) {
            vencidos++;
        } else if (diferencaDias === 0) {
            venceHoje++;
        } else {
            noPrazo++;
        }
        
        // Extrair sigla (primeiras 2 letras)
        const sigla = codigo.substring(0, 2);
        siglas.set(sigla, (siglas.get(sigla) || 0) + 1);
    }
    
    // Atualizar cards de resumo
    document.getElementById('totalObjetos').textContent = totalObjetos;
    document.getElementById('totalVencidos').textContent = vencidos;
    document.getElementById('totalVenceHoje').textContent = venceHoje;
    document.getElementById('totalNoPrazo').textContent = noPrazo;
    
    // Gerar tabela de status
    gerarTabelaStatus(vencidos, venceHoje, noPrazo, totalObjetos);
    
    // Gerar tabela de siglas
    gerarTabelaSiglas(siglas, totalObjetos);
}

// Gerar tabela de status de prazo
function gerarTabelaStatus(vencidos, venceHoje, noPrazo, total) {
    const tbody = document.querySelector('#tabelaStatus tbody');
    tbody.innerHTML = '';
    
    const dados = [
        { status: 'Vencidos', quantidade: vencidos, cor: '#f44336' },
        { status: 'Vence Hoje', quantidade: venceHoje, cor: '#ff9800' },
        { status: 'No Prazo', quantidade: noPrazo, cor: '#4caf50' }
    ];
    
    dados.forEach(item => {
        const percentual = total > 0 ? ((item.quantidade / total) * 100).toFixed(1) : 0;
        const row = tbody.insertRow();
        
        row.innerHTML = `
            <td style="color: ${item.cor}; font-weight: bold;">${item.status}</td>
            <td>${item.quantidade}</td>
            <td>${percentual}%</td>
        `;
    });
}

// Gerar tabela de siglas
function gerarTabelaSiglas(siglas, total) {
    const tbody = document.querySelector('#tabelaSiglas tbody');
    tbody.innerHTML = '';
    
    // Converter Map para array e ordenar por quantidade (decrescente)
    const siglasArray = Array.from(siglas.entries())
        .sort((a, b) => b[1] - a[1]);
    
    siglasArray.forEach(([sigla, quantidade]) => {
        const percentual = total > 0 ? ((quantidade / total) * 100).toFixed(1) : 0;
        const row = tbody.insertRow();
        
        row.innerHTML = `
            <td style="font-weight: bold; color: #2196F3;">${sigla}</td>
            <td>${quantidade}</td>
            <td>${percentual}%</td>
        `;
    });
}

// Exportar relatório
function exportarRelatorio() {
    if (bancoDados.size === 0) {
        alert('Nenhum dado para exportar.');
        return;
    }
    
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    
    // Gerar dados do relatório
    const relatorio = {
        dataGeracao: new Date().toISOString(),
        resumo: {
            totalObjetos: bancoDados.size,
            vencidos: 0,
            venceHoje: 0,
            noPrazo: 0
        },
        porSigla: {},
        porStatus: {},
        detalhes: []
    };
    
    // Processar dados
    for (const [codigo, dados] of bancoDados) {
        const prazoDat = new Date(dados.prazo);
        prazoDat.setHours(0, 0, 0, 0);
        const diferencaDias = Math.ceil((prazoDat - hoje) / (1000 * 60 * 60 * 24));
        
        let status;
        if (diferencaDias < 0) {
            status = 'Vencido';
            relatorio.resumo.vencidos++;
        } else if (diferencaDias === 0) {
            status = 'Vence Hoje';
            relatorio.resumo.venceHoje++;
        } else {
            status = 'No Prazo';
            relatorio.resumo.noPrazo++;
        }
        
        // Sigla
        const sigla = codigo.substring(0, 2);
        relatorio.porSigla[sigla] = (relatorio.porSigla[sigla] || 0) + 1;
        
        // Status
        relatorio.porStatus[status] = (relatorio.porStatus[status] || 0) + 1;
        
        // Detalhes
        relatorio.detalhes.push({
            codigo,
            prazo: dados.prazoTexto,
            status,
            diasRestantes: diferencaDias
        });
    }
    
    // Criar arquivo CSV
    let csvContent = 'data:text/csv;charset=utf-8,';
    
    // Cabeçalho
    csvContent += 'RELATÓRIO DE OBJETOS\\n';
    csvContent += `Data de Geração: ${new Date().toLocaleString('pt-BR')}\\n\\n`;
    
    // Resumo
    csvContent += 'RESUMO GERAL\\n';
    csvContent += 'Status,Quantidade,Percentual\\n';
    csvContent += `Total de Objetos,${relatorio.resumo.totalObjetos},100%\\n`;
    csvContent += `Vencidos,${relatorio.resumo.vencidos},${((relatorio.resumo.vencidos/relatorio.resumo.totalObjetos)*100).toFixed(1)}%\\n`;
    csvContent += `Vence Hoje,${relatorio.resumo.venceHoje},${((relatorio.resumo.venceHoje/relatorio.resumo.totalObjetos)*100).toFixed(1)}%\\n`;
    csvContent += `No Prazo,${relatorio.resumo.noPrazo},${((relatorio.resumo.noPrazo/relatorio.resumo.totalObjetos)*100).toFixed(1)}%\\n\\n`;
    
    // Por sigla
    csvContent += 'POR SIGLA INICIAL\\n';
    csvContent += 'Sigla,Quantidade,Percentual\\n';
    Object.entries(relatorio.porSigla)
        .sort((a, b) => b[1] - a[1])
        .forEach(([sigla, quantidade]) => {
            const perc = ((quantidade/relatorio.resumo.totalObjetos)*100).toFixed(1);
            csvContent += `${sigla},${quantidade},${perc}%\\n`;
        });
    
    // Criar e baixar arquivo
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `relatorio-objetos-${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    alert('Relatório exportado com sucesso!');
}

// Mostrar indicador de progresso
function mostrarProgresso(texto) {
    const btnProcessar = document.getElementById('btnProcessarDados');
    btnProcessar.textContent = texto;
    btnProcessar.disabled = true;
}

// Esconder indicador de progresso
function esconderProgresso() {
    const btnProcessar = document.getElementById('btnProcessarDados');
    btnProcessar.textContent = 'Processar Dados';
    btnProcessar.disabled = false;
}

// Processar dados em chunks para melhor performance
async function processarDadosColados() {
    if (processandoDados) return;
    
    const dadosTexto = textareaDados.value.trim();
    
    if (!dadosTexto) {
        alert('Por favor, cole os dados antes de processar.');
        return;
    }
    
    try {
        processandoDados = true;
        mostrarProgresso('Processando...');
        
        const linhas = dadosTexto.split('\n').filter(linha => linha.trim());
        let dadosProcessados = 0;
        let erros = 0;
        
        // Limpar banco de dados anterior
        bancoDados.clear();
        
        // Processar em chunks para não travar a interface
        for (let i = 0; i < linhas.length; i += CONFIG.CHUNK_SIZE) {
            const chunk = linhas.slice(i, i + CONFIG.CHUNK_SIZE);
            const progresso = Math.round((i / linhas.length) * 100);
            
            mostrarProgresso(`Processando... ${progresso}%`);
            
            // Processar chunk
            chunk.forEach((linha, index) => {
                const colunas = linha.split('\t');
                
                if (colunas.length >= 12) {
                    const objeto = colunas[0].trim().toUpperCase(); // Normalizar para maiúsculo
                    const prazoTexto = colunas[11].trim();
                    
                    if (objeto && prazoTexto) {
                        const prazoDate = converterData(prazoTexto);
                        
                        if (prazoDate) {
                            bancoDados.set(objeto, {
                                prazo: prazoDate,
                                prazoTexto: prazoTexto
                            });
                            dadosProcessados++;
                        } else {
                            erros++;
                        }
                    }
                } else {
                    erros++;
                    console.warn(`Linha ${i + index + 1} não possui colunas suficientes:`, linha);
                }
            });
            
            // Permitir que a interface respire
            await new Promise(resolve => setTimeout(resolve, 10));
        }
        
        mostrarProgresso('Salvando...');
        await salvarDados();
        
        let mensagem = `Dados processados com sucesso!\n${dadosProcessados} objetos importados.`;
        if (erros > 0) {
            mensagem += `\n${erros} linhas com erro foram ignoradas.`;
        }
        
        alert(mensagem);
        fecharModal();
        
    } catch (error) {
        console.error('Erro ao processar dados:', error);
        alert('Erro ao processar os dados. Verifique o formato e tente novamente.');
    } finally {
        processandoDados = false;
        esconderProgresso();
    }
}

// Converter string de data DD/MM/YYYY para objeto Date (otimizada)
function converterData(dataTexto) {
    try {
        // Cache para datas já convertidas
        if (!converterData.cache) {
            converterData.cache = new Map();
        }
        
        if (converterData.cache.has(dataTexto)) {
            return new Date(converterData.cache.get(dataTexto));
        }
        
        const partes = dataTexto.split('/');
        if (partes.length === 3) {
            const dia = parseInt(partes[0], 10);
            const mes = parseInt(partes[1], 10) - 1;
            const ano = parseInt(partes[2], 10);
            
            const data = new Date(ano, mes, dia);
            
            // Verificar se a data é válida
            if (data.getFullYear() === ano && data.getMonth() === mes && data.getDate() === dia) {
                converterData.cache.set(dataTexto, data.getTime());
                return data;
            }
        }
    } catch (error) {
        console.error('Erro ao converter data:', dataTexto, error);
    }
    return null;
}

// Avaliar objeto (otimizada para busca rápida)
function avaliarObjeto() {
    const inputObjeto = document.getElementById('inputObjeto');
    const codigoObjeto = inputObjeto.value.trim().toUpperCase(); // Normalizar para maiúsculo
    
    if (!codigoObjeto) {
        alert('Por favor, digite o código do objeto.');
        inputObjeto.focus();
        return;
    }
    
    if (bancoDados.size === 0) {
        alert('Nenhum banco de dados carregado. Importe os dados primeiro.');
        return;
    }
    
    // Busca direta no Map (O(1) complexity)
    const dadosObjeto = bancoDados.get(codigoObjeto);
    
    if (!dadosObjeto) {
        exibirResultado({
            codigo: codigoObjeto,
            status: 'nao-encontrado',
            mensagem: 'Objeto não encontrado no banco de dados'
        });
        return;
    }
    
    // Calcular status do prazo
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    
    const prazoDat = new Date(dadosObjeto.prazo);
    prazoDat.setHours(0, 0, 0, 0);
    
    const diferencaDias = Math.ceil((prazoDat - hoje) / (1000 * 60 * 60 * 24));
    
    let status, mensagem, classeCSS;
    
    if (diferencaDias < 0) {
        status = 'vencido';
        classeCSS = 'vencido';
        const diasAtraso = Math.abs(diferencaDias);
        mensagem = `VENCIDO HÁ ${diasAtraso} DIA${diasAtraso !== 1 ? 'S' : ''}`;
    } else if (diferencaDias === 0) {
        status = 'vence-hoje';
        classeCSS = 'vence-hoje';
        mensagem = 'VENCE HOJE';
    } else {
        status = 'no-prazo';
        classeCSS = 'no-prazo';
        mensagem = `${diferencaDias} DIA${diferencaDias !== 1 ? 'S' : ''} RESTANTE${diferencaDias !== 1 ? 'S' : ''}`;
    }
    
    exibirResultado({
        codigo: codigoObjeto,
        status: status,
        classeCSS: classeCSS,
        prazoTexto: dadosObjeto.prazoTexto,
        diasRestantes: diferencaDias,
        mensagem: mensagem
    });
    
    // Limpar campo e focar novamente
    inputObjeto.value = '';
    inputObjeto.focus();
}

// Exibir resultado na tela
function exibirResultado(resultado) {
    const objetoCodigo = document.getElementById('objetoCodigo');
    const prazoData = document.getElementById('prazoData');
    const diasRestantes = document.getElementById('diasRestantes');
    const statusMensagem = document.getElementById('statusMensagem');
    
    // Atualizar conteúdo
    objetoCodigo.textContent = resultado.codigo;
    statusMensagem.textContent = resultado.mensagem;
    
    if (resultado.status === 'nao-encontrado') {
        statusCard.className = 'status-card vencido';
        prazoData.textContent = '-';
        diasRestantes.textContent = '';
    } else {
        statusCard.className = `status-card ${resultado.classeCSS}`;
        prazoData.textContent = resultado.prazoTexto;
        
        if (resultado.diasRestantes < 0) {
            diasRestantes.textContent = `${Math.abs(resultado.diasRestantes)} dias em atraso`;
        } else if (resultado.diasRestantes === 0) {
            diasRestantes.textContent = 'Vence hoje';
        } else {
            diasRestantes.textContent = `${resultado.diasRestantes} dias restantes`;
        }
    }
    
    // Mostrar container de resultado
    resultadoContainer.classList.remove('hidden');
    
    // Scroll suave para o resultado
    resultadoContainer.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// Compressão simples para localStorage
function comprimirDados(dados) {
    if (!CONFIG.COMPRESSION_ENABLED) return dados;
    
    try {
        // Implementação básica de compressão
        const jsonString = JSON.stringify(dados);
        return btoa(jsonString); // Base64 encoding
    } catch (error) {
        console.warn('Erro na compressão, usando dados não comprimidos:', error);
        return dados;
    }
}

// Descompressão para localStorage
function descomprimirDados(dados) {
    if (!CONFIG.COMPRESSION_ENABLED) return dados;
    
    try {
        if (typeof dados === 'string' && dados.length > 0) {
            const jsonString = atob(dados); // Base64 decoding
            return JSON.parse(jsonString);
        }
        return dados;
    } catch (error) {
        console.warn('Erro na descompressão, tentando dados não comprimidos:', error);
        return dados;
    }
}

// Salvar dados no localStorage (otimizada)
async function salvarDados() {
    try {
        const dadosParaSalvar = {};
        
        // Converter Map para objeto e datas para string
        for (const [codigo, dados] of bancoDados) {
            dadosParaSalvar[codigo] = {
                prazo: dados.prazo.toISOString(),
                prazoTexto: dados.prazoTexto
            };
        }
        
        const dadosString = comprimirDados(JSON.stringify(dadosParaSalvar));
        
        // Verificar tamanho antes de salvar
        if (dadosString.length > CONFIG.MAX_LOCALSTORAGE_SIZE) {
            console.warn('Dados muito grandes para localStorage, salvando apenas metadados');
            localStorage.setItem('avaliadorPrazos_metadados', JSON.stringify({
                totalObjetos: bancoDados.size,
                ultimaAtualizacao: new Date().toISOString(),
                tamanhoOriginal: dadosString.length,
                comprimido: CONFIG.COMPRESSION_ENABLED
            }));
            return;
        }
        
        localStorage.setItem('avaliadorPrazos_bancoDados', dadosString);
        localStorage.setItem('avaliadorPrazos_ultimaAtualizacao', new Date().toISOString());
        localStorage.setItem('avaliadorPrazos_totalObjetos', bancoDados.size.toString());
        
        console.log(`Dados salvos no localStorage: ${bancoDados.size} objetos`);
    } catch (error) {
        console.error('Erro ao salvar dados:', error);
        
        // Tentar salvar sem compressão se houver erro
        if (CONFIG.COMPRESSION_ENABLED) {
            CONFIG.COMPRESSION_ENABLED = false;
            await salvarDados();
        }
    }
}

// Carregar dados do localStorage (otimizada)
function carregarDadosSalvos() {
    console.log("Iniciando carregarDadosSalvos...");
    console.log("localStorage avaliadorPrazos_bancoDados:", localStorage.getItem("avaliadorPrazos_bancoDados"));
    try {
        const dadosSalvos = localStorage.getItem('avaliadorPrazos_bancoDados');
        
        if (dadosSalvos) {
            const dadosParseados = JSON.parse(descomprimirDados(dadosSalvos));
            bancoDados.clear();
            
            // Converter objeto para Map e strings de data para objetos Date
            for (const [codigo, dados] of Object.entries(dadosParseados)) {
                bancoDados.set(codigo, {
                    prazo: new Date(dados.prazo),
                    prazoTexto: dados.prazoTexto
                });
            }
            
            const ultimaAtualizacao = localStorage.getItem('avaliadorPrazos_ultimaAtualizacao');
            if (ultimaAtualizacao) {
                const dataAtualizacao = new Date(ultimaAtualizacao).toLocaleString('pt-BR');
                console.log(`Dados carregados: ${bancoDados.size} objetos (${dataAtualizacao})`);
            }
        }
    } catch (error) {
        console.error('Erro ao carregar dados salvos:', error);
        bancoDados.clear();
        
        // Limpar localStorage corrompido
        localStorage.removeItem('avaliadorPrazos_bancoDados');
        localStorage.removeItem('avaliadorPrazos_ultimaAtualizacao');
    }
}

// Função para limpar dados (otimizada)
function limparDados() {
    if (confirm('Tem certeza que deseja limpar todos os dados salvos?')) {
        localStorage.removeItem('avaliadorPrazos_bancoDados');
        localStorage.removeItem('avaliadorPrazos_ultimaAtualizacao');
        localStorage.removeItem('avaliadorPrazos_totalObjetos');
        localStorage.removeItem('avaliadorPrazos_metadados');
        bancoDados.clear();
        resultadoContainer.classList.add('hidden');
        alert('Dados limpos com sucesso!');
    }
}

// Função para exportar dados (otimizada)
function exportarDados() {
    if (bancoDados.size === 0) {
        alert('Nenhum dado para exportar.');
        return;
    }
    
    const dadosExportacao = {
        versao: '2.0',
        dataExportacao: new Date().toISOString(),
        totalObjetos: bancoDados.size,
        dados: Object.fromEntries(bancoDados)
    };
    
    const blob = new Blob([JSON.stringify(dadosExportacao, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `avaliador-prazos-backup-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// Função para obter estatísticas de performance
function obterEstatisticas() {
    const stats = {
        totalObjetos: bancoDados.size,
        memoriaUsada: JSON.stringify(Object.fromEntries(bancoDados)).length,
        compressaoAtiva: CONFIG.COMPRESSION_ENABLED,
        ultimaAtualizacao: localStorage.getItem('avaliadorPrazos_ultimaAtualizacao')
    };
    
    console.table(stats);
    return stats;
}

// Expor funções úteis no console para debug
window.avaliadorPrazos = {
    limparDados,
    exportarDados,
    bancoDados: () => bancoDados,
    totalObjetos: () => bancoDados.size,
    estatisticas: obterEstatisticas,
    config: CONFIG
};

