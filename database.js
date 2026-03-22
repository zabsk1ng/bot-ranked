// ============================================================
// database.js — Banco de dados com lowdb (JSON puro, sem Python)
// Salva tudo em db.json na pasta do projeto
// ============================================================

const low    = require('lowdb');
const FileSync = require('lowdb/adapters/FileSync');
const path   = require('path');
const config = require('./config');

const adapter = new FileSync(path.join(__dirname, 'db.json'));
const db      = low(adapter);

// ============================================================
// ESTRUTURA INICIAL DO BANCO
// ============================================================
db.defaults({
    players:  [],   // perfis dos jogadores
    matches:  [],   // histórico de partidas
    queues:   [],   // estado das filas ativas
    settings: {}    // configurações dinâmicas
}).write();

// ============================================================
// HELPERS INTERNOS
// ============================================================

/** Gera um ID único baseado em timestamp + random */
function generateId() {
    return Date.now().toString(36).toUpperCase() + Math.random().toString(36).substr(2, 4).toUpperCase();
}

// ============================================================
// FUNÇÕES DE JOGADOR
// ============================================================

/**
 * Retorna o jogador ou cria um novo registro zerado.
 * @param {string} userId
 * @param {string} username
 */
function getOrCreatePlayer(userId, username) {
    let player = db.get('players').find({ id: userId }).value();

    if (!player) {
        player = {
            id:          userId,
            username:    username,
            points:      0,
            wins:        0,
            losses:      0,
            mvps:        0,
            matches:     0,
            roomCreator: 0,
            createdAt:   new Date().toISOString()
        };
        db.get('players').push(player).write();
    } else if (player.username !== username) {
        db.get('players').find({ id: userId }).assign({ username }).write();
        player.username = username;
    }

    return player;
}

/**
 * Retorna um jogador pelo ID (ou null).
 */
function getPlayer(userId) {
    return db.get('players').find({ id: userId }).value() || null;
}

/**
 * Atualiza campos de um jogador.
 */
function updatePlayer(userId, data) {
    db.get('players').find({ id: userId }).assign(data).write();
}

/**
 * Retorna o TOP N jogadores por pontos.
 */
function getLeaderboard(limit = 10) {
    return db.get('players')
        .orderBy(['points'], ['desc'])
        .take(limit)
        .value();
}

/**
 * Retorna a posição do jogador no ranking global.
 */
function getPlayerRank(userId) {
    const all = db.get('players').orderBy(['points'], ['desc']).value();
    const idx = all.findIndex(p => p.id === userId);
    return idx === -1 ? 0 : idx + 1;
}

/**
 * Reseta todos os jogadores (apenas admin).
 */
function resetRanking() {
    db.get('players').each(p => {
        p.points      = 0;
        p.wins        = 0;
        p.losses      = 0;
        p.mvps        = 0;
        p.matches     = 0;
        p.roomCreator = 0;
    }).write();
}

// ============================================================
// FUNÇÕES DE PARTIDA
// ============================================================

/**
 * Cria uma nova partida no banco e retorna o objeto criado.
 */
function createMatch({ matchId, queueId, team1, team2, team1Captain, team2Captain, roomCreator, guildId, channelId }) {
    const match = {
        matchId,
        queueId,
        team1,
        team2,
        team1Captain,
        team2Captain,
        roomCreator,
        guildId,
        channelId,
        roomId:     null,
        roomPass:   null,
        winner:     null,
        mvp:        null,
        status:     'ongoing',   // ongoing | finished | cancelled
        createdAt:  new Date().toISOString(),
        finishedAt: null
    };
    db.get('matches').push(match).write();
    return match;
}

/**
 * Retorna uma partida pelo matchId.
 */
function getMatch(matchId) {
    return db.get('matches').find({ matchId }).value() || null;
}

/**
 * Atualiza campos de uma partida.
 */
function updateMatch(matchId, data) {
    db.get('matches').find({ matchId }).assign(data).write();
}

/**
 * Retorna todas as partidas de um canal específico.
 */
function getMatchByChannel(channelId) {
    return db.get('matches').find({ channelId, status: 'ongoing' }).value() || null;
}

/**
 * Registra o resultado final da partida e atualiza os jogadores.
 */
function recordResult({ matchId, winner, mvpId, roomCreatorId }) {
    const cfg    = config.points;
    const match  = getMatch(matchId);
    if (!match) return;

    const winTeam  = winner === 1 ? match.team1 : match.team2;
    const loseTeam = winner === 1 ? match.team2 : match.team1;

    // Vencedores
    for (const pid of winTeam) {
        const p = getPlayer(pid);
        if (!p) continue;
        let pts = cfg.win;
        if (pid === mvpId)        pts += cfg.mvp;
        if (pid === roomCreatorId) pts += cfg.roomCreator;
        updatePlayer(pid, {
            points:      (p.points      || 0) + pts,
            wins:        (p.wins        || 0) + 1,
            matches:     (p.matches     || 0) + 1,
            mvps:        (p.mvps        || 0) + (pid === mvpId ? 1 : 0),
            roomCreator: (p.roomCreator || 0) + (pid === roomCreatorId ? 1 : 0)
        });
    }

    // Perdedores
    for (const pid of loseTeam) {
        const p = getPlayer(pid);
        if (!p) continue;
        const pts = typeof cfg.loss === 'number' ? cfg.loss : 0;
        updatePlayer(pid, {
            points:  Math.max(0, (p.points  || 0) + pts),
            losses:  (p.losses  || 0) + 1,
            matches: (p.matches || 0) + 1
        });
    }

    // Atualiza a partida
    updateMatch(matchId, {
        winner,
        mvp:        mvpId,
        roomCreator: roomCreatorId,
        status:     'finished',
        finishedAt: new Date().toISOString()
    });
}

/**
 * Retorna o histórico de partidas (últimas N).
 */
function getMatchHistory(limit = 20) {
    return db.get('matches')
        .orderBy(['createdAt'], ['desc'])
        .take(limit)
        .value();
}

// ============================================================
// EXPORTAÇÕES
// ============================================================

module.exports = {
    db,
    generateId,
    getOrCreatePlayer,
    getPlayer,
    updatePlayer,
    getLeaderboard,
    getPlayerRank,
    resetRanking,
    createMatch,
    getMatch,
    updateMatch,
    getMatchByChannel,
    recordResult,
    getMatchHistory
};
