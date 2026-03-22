// ============================================================
// config.js — Configurações centrais do bot
// Edite aqui para personalizar pontuação, filas, cores, etc.
// ============================================================

module.exports = {

    // --------------------------------------------------------
    // PONTUAÇÃO
    // --------------------------------------------------------
    points: {
        win:         200,   // Pontos por vitória
        mvp:         80,    // Pontos bônus por ser MVP
        roomCreator: 50,    // Pontos bônus por criar a sala
        loss:        0,     // Pontos por derrota (pode ser negativo, ex: -20)
    },

    // --------------------------------------------------------
    // PATENTES — defina os limiares de pontos
    // --------------------------------------------------------
    ranks: [
        { name: 'Bronze',     emoji: '🥉', min: 0,    color: 0xCD7F32 },
        { name: 'Prata',      emoji: '🥈', min: 300,  color: 0xC0C0C0 },
        { name: 'Ouro',       emoji: '🥇', min: 800,  color: 0xFFD700 },
        { name: 'Platina',    emoji: '🔷', min: 1500, color: 0x00CED1 },
        { name: 'Diamante',   emoji: '💠', min: 2500, color: 0x00BFFF },
        { name: 'Mestre',     emoji: '💎', min: 3500, color: 0x9B59B6 },
        { name: 'Desafiante', emoji: '👑', min: 5000, color: 0xFF0000 },
    ],

    // --------------------------------------------------------
    // FILAS DISPONÍVEIS
    // Cada fila tem: id único, nome exibido, tamanho (total de jogadores)
    // --------------------------------------------------------
    queues: [
        { id: 'normal',       name: '⚔️  Fila Normal',        size: 4  },
        { id: 'desafio',      name: '🏆  Desafio',             size: 4  },
        { id: 'tatica',       name: '🧠  Fila Tática',         size: 4  },
        { id: 'mobile',       name: '📱  Fila Mobile',         size: 4  },
        { id: 'tela-parada',  name: '🖥️  Fila Tela Parada',   size: 4  },
    ],

    // --------------------------------------------------------
    // CANAIS DE VÔOS
    // --------------------------------------------------------
    createVoiceChannels: true,   // true = cria canal de voz para cada time

    // --------------------------------------------------------
    // CORES DOS EMBEDS
    // --------------------------------------------------------
    colors: {
        queue:   0xFF6B00,   // laranja — fila
        match:   0x5865F2,   // azul Discord — partida em andamento
        result:  0x00FF7F,   // verde — resultado
        profile: 0x2F3136,   // escuro — perfil
        error:   0xFF0000,   // vermelho — erro
        staff:   0xFFA500,   // laranja — log de staff
    },

    // --------------------------------------------------------
    // TEMPO (em ms)
    // --------------------------------------------------------
    buttonCooldown:      2000,   // cooldown entre cliques de botão
    channelDeleteDelay: 30000,   // tempo para deletar canal após partida (30s)

};
