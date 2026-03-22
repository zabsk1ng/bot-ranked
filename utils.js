// ============================================================
// utils.js — Funções utilitárias compartilhadas
// ============================================================

const { EmbedBuilder } = require('discord.js');
const config = require('./config');

// ============================================================
// PATENTES
// ============================================================

/**
 * Retorna o objeto de patente baseado nos pontos.
 * @param {number} points
 * @returns {{ name, emoji, min, color, next }}
 */
function getRank(points) {
    const tiers = [...config.ranks].reverse(); // do maior pro menor
    const tier  = tiers.find(t => points >= t.min) || config.ranks[0];

    // Calcula a próxima patente
    const idx  = config.ranks.findIndex(r => r.name === tier.name);
    const next = config.ranks[idx + 1] || null;

    return { ...tier, next };
}

// ============================================================
// PERMISSÕES DE STAFF
// ============================================================

/**
 * Verifica se o membro é staff (tem cargo de staff ou é admin do servidor).
 * @param {import('discord.js').GuildMember} member
 * @returns {boolean}
 */
function isStaff(member) {
    if (!member) return false;
    if (member.permissions.has('Administrator')) return true;

    const staffIds = (process.env.STAFF_ROLE_IDS || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);

    return staffIds.some(roleId => member.roles.cache.has(roleId));
}

// ============================================================
// COOLDOWNS DE BOTÃO (anti-spam)
// ============================================================

const cooldowns = new Map();

/**
 * Retorna true se o usuário está em cooldown.
 * @param {string} userId
 * @param {number} [ms] - tempo de cooldown em ms (padrão: config)
 */
function isOnCooldown(userId, ms) {
    const limit = ms || config.buttonCooldown;
    if (!cooldowns.has(userId)) return false;
    return (Date.now() - cooldowns.get(userId)) < limit;
}

/**
 * Registra o cooldown do usuário.
 * @param {string} userId
 */
function setCooldown(userId) {
    cooldowns.set(userId, Date.now());
}

// ============================================================
// LOG DE STAFF
// ============================================================

/**
 * Envia uma mensagem de log no canal de staff configurado.
 * @param {import('discord.js').Client} client
 * @param {string} message
 * @param {string} [type] - 'info' | 'warn' | 'error'
 */
async function sendLog(client, message, type = 'info') {
    const channelId = process.env.LOG_CHANNEL_ID;
    if (!channelId) return;

    try {
        const channel = await client.channels.fetch(channelId).catch(() => null);
        if (!channel) return;

        const colors = { info: config.colors.staff, warn: 0xFFA500, error: 0xFF0000 };
        const icons  = { info: 'ℹ️', warn: '⚠️', error: '❌' };

        const embed = new EmbedBuilder()
            .setDescription(`${icons[type]} ${message}`)
            .setColor(colors[type] || config.colors.staff)
            .setTimestamp();

        await channel.send({ embeds: [embed] });
    } catch (err) {
        console.error('❌ Erro ao enviar log:', err.message);
    }
}

// ============================================================
// EMBARALHAR ARRAY
// ============================================================

/**
 * Embaralha um array (Fisher-Yates).
 */
function shuffle(array) {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

// ============================================================
// DIVIDIR TIMES
// ============================================================

/**
 * Divide um array de jogadores em dois times balanceados.
 */
function divideTeams(players) {
    const shuffled = shuffle(players);
    const half     = Math.floor(shuffled.length / 2);
    return {
        team1: shuffled.slice(0, half),
        team2: shuffled.slice(half)
    };
}

// ============================================================
// FORMATAR DATA
// ============================================================

/**
 * Formata uma data ISO para exibição amigável.
 */
function formatDate(isoString) {
    if (!isoString) return 'N/A';
    const d = new Date(isoString);
    return d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

module.exports = {
    getRank,
    isStaff,
    isOnCooldown,
    setCooldown,
    sendLog,
    shuffle,
    divideTeams,
    formatDate
};
