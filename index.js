// ============================================================
// index.js — Arquivo principal do Bot
// Inicializa o client, registra eventos e roteia interações
// ============================================================

require('dotenv').config();

const {
    Client,
    GatewayIntentBits,
    Partials,
    EmbedBuilder
} = require('discord.js');

const config         = require('./config');
const db             = require('./database');
const utils          = require('./utils');
const queueMgr       = require('./queueManager');
const matchMgr       = require('./matchManager');
const rankingMgr     = require('./rankingManager');

// ============================================================
// CLIENT
// ============================================================
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ],
    partials: [Partials.Message, Partials.Channel, Partials.GuildMember]
});

// ============================================================
// READY
// ============================================================
client.once('ready', async () => {
    console.log('\n╔══════════════════════════════════════╗');
    console.log(`║  🔥 NOCTUS RANKED — FREE FIRE v2.0    ║`);
    console.log(`║  Bot: ${client.user.tag.padEnd(30)}║`);
    console.log('╚══════════════════════════════════════╝\n');

    client.user.setPresence({
        activities: [{ name: '🎮 Ranked Free Fire | /fila', type: 0 }],
        status: 'online'
    });

    console.log(`✅ ${config.queues.length} filas configuradas`);
    console.log(`✅ Pontuação — WIN:${config.points.win} MVP:${config.points.mvp} SALA:${config.points.roomCreator}`);
    console.log('✅ Bot pronto!\n');
});

// ============================================================
// SLASH COMMANDS
// ============================================================
client.on('interactionCreate', async (interaction) => {
    if (!interaction.isChatInputCommand()) return;

    const { commandName } = interaction;

    try {
        // ── /fila ──────────────────────────────────────────
        if (commandName === 'fila') {
            const lines = config.queues.map(q => {
                const state = queueMgr.queueStates.get(q.id);
                const cur   = state ? state.players.length : 0;
                return `• **${q.name}** — ${cur}/${q.size} jogadores`;
            }).join('\n');

            const embed = new EmbedBuilder()
                .setTitle('📋 FILAS DISPONÍVEIS')
                .setDescription(lines)
                .setColor(config.colors.queue)
                .setFooter({ text: 'Use /criar-fila para ativar uma fila no canal' })
                .setTimestamp();

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        // ── /criar-fila ────────────────────────────────────
        if (commandName === 'criar-fila') {
            if (!utils.isStaff(interaction.member)) {
                return interaction.reply({ content: '❌ Apenas **staff** pode criar filas!', ephemeral: true });
            }

            const queueId = interaction.options.getString('tipo');
            await interaction.deferReply({ ephemeral: true });
            await queueMgr.createOrUpdateQueue(client, queueId, interaction.channelId);
            return interaction.editReply({ content: `✅ Fila **${queueId}** criada neste canal!` });
        }

        // ── /perfil ────────────────────────────────────────
        if (commandName === 'perfil') {
            const target = interaction.options.getUser('jogador') || interaction.user;
            return rankingMgr.sendProfile(interaction, target);
        }

        // ── /top ───────────────────────────────────────────
        if (commandName === 'top') {
            return rankingMgr.sendLeaderboard(interaction);
        }

        // ── /resetar-ranking ───────────────────────────────
        if (commandName === 'resetar-ranking') {
            if (!utils.isStaff(interaction.member)) {
                return interaction.reply({ content: '❌ Apenas **admins** podem resetar!', ephemeral: true });
            }
            if (interaction.options.getString('confirmacao') !== 'CONFIRMAR') {
                return interaction.reply({ content: '❌ Digite exatamente **CONFIRMAR** para prosseguir.', ephemeral: true });
            }

            db.resetRanking();
            const embed = new EmbedBuilder()
                .setTitle('⚠️ RANKING RESETADO')
                .setDescription(`Todos os dados foram zerados por <@${interaction.user.id}>.`)
                .setColor(0xFF0000)
                .setTimestamp();
            await utils.sendLog(client, `⚠️ Ranking resetado por <@${interaction.user.id}>`, 'warn');
            return interaction.reply({ embeds: [embed] });
        }

        // ── /setar-sala ────────────────────────────────────
        if (commandName === 'setar-sala') {
            if (!utils.isStaff(interaction.member)) {
                return interaction.reply({ content: '❌ Apenas **staff** pode usar este comando!', ephemeral: true });
            }

            const matchId  = interaction.options.getString('match_id').toUpperCase();
            const roomId   = interaction.options.getString('room_id');
            const roomPass = interaction.options.getString('senha');

            const matchData = matchMgr.activeMatches.get(matchId);
            if (!matchData) {
                return interaction.reply({ content: `❌ Partida **#${matchId}** não encontrada ou já finalizada!`, ephemeral: true });
            }

            matchData.roomId   = roomId;
            matchData.roomPass = roomPass;
            db.updateMatch(matchId, { roomId, roomPass });
            await matchMgr.refreshMatchEmbed(client, matchData);

            return interaction.reply({
                content: `✅ Sala da partida **#${matchId}** atualizada!\n🔑 ID: \`${roomId}\`\n🔒 Senha: \`${roomPass}\``,
                ephemeral: true
            });
        }

        // ── /cancelar-partida ──────────────────────────────
        if (commandName === 'cancelar-partida') {
            if (!utils.isStaff(interaction.member)) {
                return interaction.reply({ content: '❌ Apenas **staff** pode cancelar!', ephemeral: true });
            }

            const matchId   = interaction.options.getString('match_id').toUpperCase();
            const matchData = matchMgr.activeMatches.get(matchId);
            if (!matchData) {
                return interaction.reply({ content: `❌ Partida **#${matchId}** não encontrada!`, ephemeral: true });
            }

            matchData.status = 'cancelled';
            db.updateMatch(matchId, { status: 'cancelled' });
            await matchMgr.refreshMatchEmbed(client, matchData);
            matchMgr.activeMatches.delete(matchId);

            await utils.sendLog(client, `⛔ Partida **#${matchId}** cancelada por <@${interaction.user.id}>`, 'warn');
            return interaction.reply({ content: `✅ Partida #${matchId} cancelada.`, ephemeral: true });
        }

        // ── /partida ───────────────────────────────────────
        if (commandName === 'partida') {
            const matchId   = interaction.options.getString('match_id').toUpperCase();
            const matchData = matchMgr.activeMatches.get(matchId) || db.getMatch(matchId);

            if (!matchData) {
                return interaction.reply({ content: `❌ Partida **#${matchId}** não encontrada!`, ephemeral: true });
            }

            const team1 = Array.isArray(matchData.team1)
                ? matchData.team1
                : JSON.parse(matchData.team1 || '[]').map(id => ({ id, username: id }));
            const team2 = Array.isArray(matchData.team2)
                ? matchData.team2
                : JSON.parse(matchData.team2 || '[]').map(id => ({ id, username: id }));

            const embed = new EmbedBuilder()
                .setTitle(`🎮 Partida #${matchId}`)
                .addFields(
                    { name: '🔴 Time 1', value: team1.map(p => `<@${typeof p === 'string' ? p : p.id}>`).join('\n') || 'N/A', inline: true },
                    { name: '🔵 Time 2', value: team2.map(p => `<@${typeof p === 'string' ? p : p.id}>`).join('\n') || 'N/A', inline: true },
                    { name: 'Status',    value: matchData.status,    inline: true },
                    { name: 'ID Sala',   value: matchData.roomId   || 'N/A', inline: true },
                    { name: 'Senha',     value: matchData.roomPass || 'N/A', inline: true }
                )
                .setColor(config.colors.match)
                .setTimestamp();

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        // ── /painel-filas ──────────────────────────────────
        if (commandName === 'painel-filas') {
            if (!utils.isStaff(interaction.member)) {
                return interaction.reply({ content: '❌ Apenas **staff**!', ephemeral: true });
            }

            const fields = config.queues.map(q => {
                const state   = queueMgr.queueStates.get(q.id);
                const players = state ? state.players : [];
                const list    = players.length > 0
                    ? players.map(p => `• ${p.username}`).join('\n')
                    : '*Vazia*';
                return { name: `${q.name} (${players.length}/${q.size})`, value: list, inline: true };
            });

            const embed = new EmbedBuilder()
                .setTitle('📊 PAINEL DE FILAS')
                .addFields(fields)
                .setColor(config.colors.queue)
                .setTimestamp();

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

    } catch (err) {
        console.error(`❌ Erro no comando /${commandName}:`, err);
        const msg = '❌ Ocorreu um erro. Tente novamente.';
        if (interaction.deferred || interaction.replied) {
            await interaction.editReply({ content: msg }).catch(() => {});
        } else {
            await interaction.reply({ content: msg, ephemeral: true }).catch(() => {});
        }
    }
});

// ============================================================
// BOTÕES E SELECT MENUS
// ============================================================
client.on('interactionCreate', async (interaction) => {
    if (!interaction.isButton() && !interaction.isStringSelectMenu() && !interaction.isModalSubmit()) return;

    const id = interaction.customId;

    try {

        // ── FILA: entrar ─────────────────────────────────
        if (id.startsWith('queue_join_')) {
            const queueId = id.replace('queue_join_', '');
            return queueMgr.handleJoin(interaction, client, queueId);
        }

        // ── FILA: sair ───────────────────────────────────
        if (id.startsWith('queue_leave_')) {
            const queueId = id.replace('queue_leave_', '');
            return queueMgr.handleLeave(interaction, client, queueId);
        }

        // ── PARTIDA: WIN TIME 1 ──────────────────────────
        if (id.startsWith('match_win1_')) {
            const matchId = id.replace('match_win1_', '');
            return matchMgr.handleWin(interaction, matchId, 1);
        }

        // ── PARTIDA: WIN TIME 2 ──────────────────────────
        if (id.startsWith('match_win2_')) {
            const matchId = id.replace('match_win2_', '');
            return matchMgr.handleWin(interaction, matchId, 2);
        }

        // ── PARTIDA: selecionar MVP ──────────────────────
        if (id.startsWith('match_mvp_')) {
            const matchId = id.replace('match_mvp_', '');
            return matchMgr.handleMvpSelect(interaction, matchId);
        }

        // ── PARTIDA: selecionar criador ──────────────────
        if (id.startsWith('match_creator_')) {
            const matchId = id.replace('match_creator_', '');
            return matchMgr.handleCreatorSelect(interaction, matchId);
        }

        // ── PARTIDA: confirmar resultado ─────────────────
        if (id.startsWith('match_confirm_')) {
            const matchId = id.replace('match_confirm_', '');
            return matchMgr.handleConfirm(interaction, matchId, client);
        }

        // ── PARTIDA: cancelar pendência ──────────────────
        if (id.startsWith('match_cancelpending_')) {
            const matchId = id.replace('match_cancelpending_', '');
            return matchMgr.handleCancelPending(interaction, matchId);
        }

        // ── PARTIDA: definir sala (botão) ────────────────
        if (id.startsWith('match_setroomid_')) {
            const matchId = id.replace('match_setroomid_', '');
            return matchMgr.handleSetRoom(interaction, matchId);
        }

        // ── PARTIDA: cancelar ────────────────────────────
        if (id.startsWith('match_cancel_')) {
            const matchId = id.replace('match_cancel_', '');
            return matchMgr.handleCancel(interaction, matchId, client);
        }

        // ── MODAL: sala ──────────────────────────────────
        if (id.startsWith('modal_room_')) {
            const matchId = id.replace('modal_room_', '');
            return matchMgr.handleRoomModal(interaction, matchId, client);
        }

    } catch (err) {
        console.error(`❌ Erro na interação [${id}]:`, err);
        const msg = '❌ Ocorreu um erro. Tente novamente.';
        if (!interaction.replied && !interaction.deferred) {
            await interaction.reply({ content: msg, ephemeral: true }).catch(() => {});
        }
    }
});

// ============================================================
// ERROS GLOBAIS
// ============================================================
process.on('unhandledRejection', err => console.error('❌ Promise não capturada:', err));
process.on('uncaughtException',  err => console.error('❌ Exceção não capturada:', err));
client.on('shardError',          err => console.error('❌ WebSocket error:', err));
client.on('warn',                msg => console.warn('⚠️', msg));

// ============================================================
// LOGIN
// ============================================================
const token = process.env.DISCORD_TOKEN;
if (!token) {
    console.error('❌ DISCORD_TOKEN não configurado no .env!');
    process.exit(1);
}

client.login(token).catch(err => {
    console.error('❌ Falha no login:', err.message);
    process.exit(1);
});
