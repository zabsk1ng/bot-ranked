// ============================================================
// queueManager.js — Sistema de Filas
// Gerencia múltiplas filas, embeds, botões e início de partida
// ============================================================

const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

const config  = require('./config');
const { getOrCreatePlayer, getRankFromUtils } = require('./database');
const utils   = require('./utils');

// ============================================================
// ESTADO DAS FILAS (em memória)
// Map: queueId -> { players, messageId, channelId }
// ============================================================
const queueStates = new Map();

// Inicializa o estado para cada fila configurada
for (const q of config.queues) {
    queueStates.set(q.id, {
        queueId:   q.id,
        players:   [],
        messageId: null,
        channelId: null
    });
}

// ============================================================
// EMBED DA FILA
// ============================================================

/**
 * Constrói o embed visual de uma fila.
 */
function buildQueueEmbed(queueId) {
    const qCfg  = config.queues.find(q => q.id === queueId);
    if (!qCfg) return null;

    const state = queueStates.get(queueId);
    const cur   = state.players.length;
    const max   = qCfg.size;
    const full  = cur >= max;

    // Barra de progresso
    const filled = Math.round((cur / max) * 10);
    const bar    = '█'.repeat(filled) + '░'.repeat(10 - filled);

    // Lista de jogadores
    let playerList = '*Nenhum jogador ainda...*';
    if (cur > 0) {
        playerList = state.players.map((p, i) => {
            const dbPlayer = getOrCreatePlayer(p.id, p.username);
            const rank     = utils.getRank(dbPlayer.points);
            return `\`${String(i + 1).padStart(2, '0')}\` ${rank.emoji} **${p.username}** — ${rank.name} (${dbPlayer.points} pts)`;
        }).join('\n');
    }

    const embed = new EmbedBuilder()
        .setTitle(`${qCfg.name}`)
        .setDescription(
            `> Clique em **Entrar na Fila** para participar!\n\n` +
            `**Progresso:** \`[${bar}]\` ${cur}/${max}\n\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
            `**👥 Jogadores na fila:**\n${playerList}\n` +
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━`
        )
        .setColor(full ? 0x00FF7F : config.colors.queue)
        .setFooter({ text: '🔥 Noctus Ranked • Free Fire • A partida inicia automaticamente' })
        .setTimestamp();

    if (full) {
        embed.addFields({ name: '⚡ FILA COMPLETA!', value: 'Iniciando partida em instantes...', inline: false });
    }

    return embed;
}

/**
 * Constrói os botões da fila.
 */
function buildQueueButtons(queueId) {
    const qCfg = config.queues.find(q => q.id === queueId);
    const state = queueStates.get(queueId);
    const full  = state.players.length >= qCfg.size;

    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`queue_join_${queueId}`)
            .setLabel('⚔️ Entrar na Fila')
            .setStyle(ButtonStyle.Success)
            .setDisabled(full),
        new ButtonBuilder()
            .setCustomId(`queue_leave_${queueId}`)
            .setLabel('🚪 Sair da Fila')
            .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
            .setCustomId(`queue_info_${queueId}`)
            .setLabel(`👥 ${state.players.length}/${qCfg.size}`)
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(true)
    );
}

// ============================================================
// CRIAR / ATUALIZAR EMBED DA FILA
// ============================================================

/**
 * Cria ou atualiza o embed da fila em um canal específico.
 * @param {import('discord.js').Client} client
 * @param {string} queueId
 * @param {string} channelId - canal onde postar
 */
async function createOrUpdateQueue(client, queueId, channelId) {
    const state = queueStates.get(queueId);
    if (!state) return;

    const targetChannelId = channelId || state.channelId;
    if (!targetChannelId) return;

    const channel = await client.channels.fetch(targetChannelId).catch(() => null);
    if (!channel) return;

    const embed = buildQueueEmbed(queueId);
    const row   = buildQueueButtons(queueId);

    if (state.messageId) {
        try {
            const msg = await channel.messages.fetch(state.messageId);
            await msg.edit({ embeds: [embed], components: [row] });
            return;
        } catch {
            state.messageId = null;
        }
    }

    const msg = await channel.send({ embeds: [embed], components: [row] });
    state.messageId  = msg.id;
    state.channelId  = targetChannelId;
}

// ============================================================
// HANDLERS DE BOTÃO
// ============================================================

/**
 * Jogador entra na fila.
 */
async function handleJoin(interaction, client, queueId) {
    const userId   = interaction.user.id;
    const username = interaction.user.username;

    if (utils.isOnCooldown(userId)) {
        return interaction.reply({ content: '⏳ Aguarde um momento antes de clicar novamente!', ephemeral: true });
    }
    utils.setCooldown(userId);

    const qCfg = config.queues.find(q => q.id === queueId);
    if (!qCfg) return interaction.reply({ content: '❌ Fila não encontrada!', ephemeral: true });

    const state = queueStates.get(queueId);

    if (state.players.length >= qCfg.size) {
        return interaction.reply({ content: '❌ A fila está cheia! Aguarde a próxima partida.', ephemeral: true });
    }

    if (state.players.find(p => p.id === userId)) {
        return interaction.reply({ content: '⚠️ Você já está nesta fila!', ephemeral: true });
    }

    // Verifica se o jogador está em outra fila
    for (const [otherId, otherState] of queueStates) {
        if (otherId !== queueId && otherState.players.find(p => p.id === userId)) {
            return interaction.reply({ content: `⚠️ Você já está em outra fila! Saia dela primeiro.`, ephemeral: true });
        }
    }

    getOrCreatePlayer(userId, username);
    state.players.push({ id: userId, username });

    await interaction.reply({ content: `✅ Você entrou na **${qCfg.name}**! (${state.players.length}/${qCfg.size})`, ephemeral: true });
    await createOrUpdateQueue(client, queueId);

    // Verifica se a fila lotou
    if (state.players.length >= qCfg.size) {
        setTimeout(async () => {
            await launchMatch(client, queueId);
        }, 1500);
    }
}

/**
 * Jogador sai da fila.
 */
async function handleLeave(interaction, client, queueId) {
    const userId = interaction.user.id;

    if (utils.isOnCooldown(userId)) {
        return interaction.reply({ content: '⏳ Aguarde um momento!', ephemeral: true });
    }
    utils.setCooldown(userId);

    const state = queueStates.get(queueId);
    const idx   = state ? state.players.findIndex(p => p.id === userId) : -1;

    if (idx === -1) {
        return interaction.reply({ content: '❌ Você não está nesta fila!', ephemeral: true });
    }

    const qCfg = config.queues.find(q => q.id === queueId);
    state.players.splice(idx, 1);

    await interaction.reply({ content: `👋 Você saiu da **${qCfg.name}**. (${state.players.length}/${qCfg.size})`, ephemeral: true });
    await createOrUpdateQueue(client, queueId);
}

// ============================================================
// LANÇAR PARTIDA
// ============================================================

/**
 * Captura os jogadores da fila e inicia a partida.
 */
async function launchMatch(client, queueId) {
    const state = queueStates.get(queueId);
    if (!state) return;

    const players = [...state.players];

    // Esvazia a fila
    state.players = [];
    await createOrUpdateQueue(client, queueId);

    // Importa aqui para evitar dependência circular
    const { startMatch } = require('./matchManager');
    await startMatch(client, players, queueId);
}

/**
 * Remove um jogador de todas as filas (usado quando a partida inicia).
 */
function removeFromAllQueues(userId) {
    for (const state of queueStates.values()) {
        const idx = state.players.findIndex(p => p.id === userId);
        if (idx !== -1) state.players.splice(idx, 1);
    }
}

/**
 * Retorna o estado de todas as filas.
 */
function getAllQueueStates() {
    return queueStates;
}

module.exports = {
    createOrUpdateQueue,
    handleJoin,
    handleLeave,
    removeFromAllQueues,
    getAllQueueStates,
    buildQueueEmbed,
    queueStates
};
