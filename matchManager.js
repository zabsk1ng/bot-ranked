// ============================================================
// matchManager.js — Sistema de Partidas
// Cria canais, divide times, gerencia resultado e MVP
// ============================================================

const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder,
    StringSelectMenuOptionBuilder,
    ChannelType,
    PermissionFlagsBits
} = require('discord.js');

const config  = require('./config');
const db      = require('./database');
const utils   = require('./utils');

// ============================================================
// PARTIDAS ATIVAS (em memória)
// Map: matchId -> dados completos da partida
// ============================================================
const activeMatches = new Map();

// Cooldowns de resultado
const resultCooldowns = new Map();

// ============================================================
// CONSTRUÇÃO DE EMBEDS
// ============================================================

/**
 * Constrói o embed principal da partida.
 */
function buildMatchEmbed(matchData) {
    const { matchId, queueId, team1, team2, team1Captain, team2Captain,
            roomCreator, roomId, roomPass, status, winner, mvp } = matchData;

    const qCfg = config.queues.find(q => q.id === queueId) || { name: queueId };

    // Formata lista de jogadores
    const formatTeam = (players, captainId) =>
        players.map((p, i) => {
            const dbp  = db.getOrCreatePlayer(p.id, p.username);
            const rank = utils.getRank(dbp.points);
            const cap  = p.id === captainId ? ' 👑 **CAP**' : '';
            return `\`${i + 1}.\` ${rank.emoji} **${p.username}**${cap}`;
        }).join('\n') || '*Sem jogadores*';

    let color      = config.colors.match;
    let statusText = '🟡 **EM ANDAMENTO**';

    if (status === 'finished') {
        color      = config.colors.result;
        statusText = `🏆 **TIME ${winner} VENCEU!**`;
    } else if (status === 'cancelled') {
        color      = 0x888888;
        statusText = '⛔ **CANCELADA**';
    }

    const embed = new EmbedBuilder()
        .setTitle(`⚔️ PARTIDA #${matchId} — ${qCfg.name}`)
        .setDescription(`${statusText}\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━`)
        .addFields(
            { name: '🔴 TIME 1', value: formatTeam(team1, team1Captain), inline: true },
            { name: '🔵 TIME 2', value: formatTeam(team2, team2Captain), inline: true },
            { name: '\u200B', value: '━━━━━━━━━━━━━━━━━━━━━━━━━━━━', inline: false },
            {
                name: '👑 Capitães',
                value: `🔴 <@${team1Captain}> vs 🔵 <@${team2Captain}>`,
                inline: false
            },
            {
                name: '🏠 Criador da Sala',
                value: roomCreator ? `<@${roomCreator}>` : '*Não definido*',
                inline: true
            },
            {
                name: '🔑 ID da Sala',
                value: roomId ? `\`${roomId}\`` : '*Aguardando...*',
                inline: true
            },
            {
                name: '🔒 Senha',
                value: roomPass ? `\`${roomPass}\`` : '*Aguardando...*',
                inline: true
            }
        )
        .setColor(color)
        .setFooter({ text: `🔥 Noctus Ranked • Free Fire • ID: ${matchId}` })
        .setTimestamp();

    // Se finalizada, mostra MVP e pontos
    if (status === 'finished' && mvp) {
        const pts = config.points;
        embed.addFields(
            { name: '⭐ MVP', value: `<@${mvp}>`, inline: true },
            {
                name: '💰 Pontos Distribuídos',
                value: `✅ WIN: **+${pts.win}** | ⭐ MVP: **+${pts.mvp}** | 🏠 Sala: **+${pts.roomCreator}**`,
                inline: false
            }
        );
    }

    return embed;
}

/**
 * Constrói os botões de ação da partida.
 */
function buildMatchButtons(matchData, disabled = false) {
    const { matchId } = matchData;

    const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`match_win1_${matchId}`)
            .setLabel('🏆 WIN — TIME 1')
            .setStyle(ButtonStyle.Primary)
            .setDisabled(disabled),
        new ButtonBuilder()
            .setCustomId(`match_win2_${matchId}`)
            .setLabel('🏆 WIN — TIME 2')
            .setStyle(ButtonStyle.Success)
            .setDisabled(disabled)
    );

    const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`match_setroomid_${matchId}`)
            .setLabel('🔑 Definir ID/Senha')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(disabled),
        new ButtonBuilder()
            .setCustomId(`match_cancel_${matchId}`)
            .setLabel('❌ Cancelar Partida')
            .setStyle(ButtonStyle.Danger)
            .setDisabled(disabled)
    );

    return [row1, row2];
}

// ============================================================
// CRIAR CANAIS DA PARTIDA
// ============================================================

/**
 * Cria o canal de texto (e opcionalmente voz) para a partida.
 * Retorna o canal de texto criado.
 */
async function createMatchChannel(guild, matchData) {
    const { matchId, team1, team2 } = matchData;
    const categoryId = process.env.MATCH_CATEGORY_ID;

    // Coleta IDs dos jogadores para permissão
    const allPlayerIds = [...team1, ...team2].map(p => p.id);

    // Permissões base: bloqueia para @everyone
    const permissionOverwrites = [
        {
            id:   guild.roles.everyone.id,
            deny: [PermissionFlagsBits.ViewChannel]
        }
    ];

    // Dá acesso aos jogadores
    for (const pid of allPlayerIds) {
        permissionOverwrites.push({
            id:    pid,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory]
        });
    }

    // Dá acesso ao staff
    const staffIds = (process.env.STAFF_ROLE_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
    for (const roleId of staffIds) {
        permissionOverwrites.push({
            id:    roleId,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels]
        });
    }

    const options = {
        name:                `partida-${matchId.toLowerCase()}`,
        type:                ChannelType.GuildText,
        topic:               `Partida #${matchId} | Use os botões para registrar o resultado`,
        permissionOverwrites
    };

    if (categoryId) options.parent = categoryId;

    const textChannel = await guild.channels.create(options);

    // Canais de voz opcionais
    if (config.createVoiceChannels) {
        const voiceOpts = {
            type: ChannelType.GuildVoice,
            permissionOverwrites
        };
        if (categoryId) voiceOpts.parent = categoryId;

        await guild.channels.create({ ...voiceOpts, name: `🔴 Time 1 — ${matchId}` });
        await guild.channels.create({ ...voiceOpts, name: `🔵 Time 2 — ${matchId}` });
    }

    return textChannel;
}

// ============================================================
// INICIAR PARTIDA
// ============================================================

/**
 * Inicia uma partida com os jogadores da fila.
 * @param {import('discord.js').Client} client
 * @param {Object[]} players
 * @param {string} queueId
 */
async function startMatch(client, players, queueId) {
    try {
        const guildId = process.env.GUILD_ID;
        const guild   = await client.guilds.fetch(guildId).catch(() => null);
        if (!guild) {
            console.error('❌ Guild não encontrada!');
            return;
        }

        const matchId = db.generateId();
        const { team1, team2 } = utils.divideTeams(players);

        const team1Captain = team1[0].id;
        const team2Captain = team2[0].id;
        const roomCreator  = team1[0].id; // padrão: primeiro do time 1

        // Garante jogadores no banco
        [...team1, ...team2].forEach(p => db.getOrCreatePlayer(p.id, p.username));

        const matchData = {
            matchId,
            queueId,
            team1,
            team2,
            team1Captain,
            team2Captain,
            roomCreator,
            roomId:             null,
            roomPass:           null,
            status:             'ongoing',
            winner:             null,
            mvp:                null,
            guildId,
            channelId:          null,
            messageId:          null,
            pendingWinner:      null,
            pendingBy:          null,
            pendingMvp:         null,
            pendingRoomCreator: null
        };

        // Cria canal da partida
        const textChannel = await createMatchChannel(guild, matchData);
        matchData.channelId = textChannel.id;

        // Salva no banco
        db.createMatch({
            matchId,
            queueId,
            team1:        team1.map(p => p.id),
            team2:        team2.map(p => p.id),
            team1Captain,
            team2Captain,
            roomCreator,
            guildId,
            channelId: textChannel.id
        });

        // Monta embed e botões
        const embed    = buildMatchEmbed(matchData);
        const buttons  = buildMatchButtons(matchData);
        const mentions = `<@${team1Captain}> <@${team2Captain}>`;

        const msg = await textChannel.send({
            content: `🎮 **PARTIDA INICIADA!** ${mentions}\n> Os capitães devem registrar o resultado ao final.\n> **ID/Senha da sala:** use o botão 🔑 abaixo para definir.`,
            embeds:  [embed],
            components: buttons
        });

        matchData.messageId = msg.id;
        activeMatches.set(matchId, matchData);

        // Log
        await utils.sendLog(client, `⚔️ Partida **#${matchId}** iniciada | Fila: ${queueId} | Canal: <#${textChannel.id}>`);
        console.log(`✅ Partida #${matchId} iniciada no canal ${textChannel.name}`);

    } catch (err) {
        console.error('❌ Erro ao iniciar partida:', err);
    }
}

// ============================================================
// ATUALIZAR EMBED DA PARTIDA
// ============================================================

async function refreshMatchEmbed(client, matchData) {
    try {
        const channel = await client.channels.fetch(matchData.channelId).catch(() => null);
        if (!channel) return;
        const msg = await channel.messages.fetch(matchData.messageId).catch(() => null);
        if (!msg) return;

        const embed   = buildMatchEmbed(matchData);
        const buttons = matchData.status === 'ongoing'
            ? buildMatchButtons(matchData)
            : buildMatchButtons(matchData, true);

        await msg.edit({ embeds: [embed], components: buttons });
    } catch (err) {
        console.error('❌ Erro ao atualizar embed:', err.message);
    }
}

// ============================================================
// HANDLERS DE BOTÕES
// ============================================================

/**
 * WIN TIME 1 ou WIN TIME 2 clicado
 */
async function handleWin(interaction, matchId, winTeam) {
    const userId = interaction.user.id;
    const matchData = activeMatches.get(matchId);

    if (!matchData) return interaction.reply({ content: '❌ Partida não encontrada!', ephemeral: true });
    if (matchData.status !== 'ongoing') return interaction.reply({ content: '❌ Partida já finalizada!', ephemeral: true });

    // Anti-spam
    if (utils.isOnCooldown(userId, 3000)) return interaction.reply({ content: '⏳ Aguarde!', ephemeral: true });
    utils.setCooldown(userId);

    // Verifica permissão: capitão ou staff
    const isCapt  = userId === matchData.team1Captain || userId === matchData.team2Captain;
    const isStaff = utils.isStaff(interaction.member);
    if (!isCapt && !isStaff) {
        return interaction.reply({ content: '❌ Apenas **capitães** ou **staff** podem registrar o resultado!', ephemeral: true });
    }

    matchData.pendingWinner = winTeam;
    matchData.pendingBy     = userId;
    matchData.pendingMvp    = null;
    matchData.pendingRoomCreator = matchData.roomCreator;

    // Menu de seleção de MVP (jogadores do time vencedor)
    const winPlayers = winTeam === 1 ? matchData.team1 : matchData.team2;
    const mvpSelect  = new StringSelectMenuBuilder()
        .setCustomId(`match_mvp_${matchId}`)
        .setPlaceholder('⭐ Selecione o MVP...')
        .addOptions(winPlayers.map(p =>
            new StringSelectMenuOptionBuilder()
                .setLabel(p.username)
                .setValue(p.id)
                .setEmoji('⭐')
        ));

    // Menu de criador da sala (todos os jogadores)
    const allPlayers = [...matchData.team1, ...matchData.team2];
    const creatorSelect = new StringSelectMenuBuilder()
        .setCustomId(`match_creator_${matchId}`)
        .setPlaceholder('🏠 Selecione o criador da sala...')
        .addOptions(allPlayers.map(p =>
            new StringSelectMenuOptionBuilder()
                .setLabel(p.username)
                .setValue(p.id)
                .setEmoji('🏠')
        ));

    const confirmRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`match_confirm_${matchId}`)
            .setLabel('✅ Confirmar e Finalizar')
            .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
            .setCustomId(`match_cancelpending_${matchId}`)
            .setLabel('↩️ Voltar')
            .setStyle(ButtonStyle.Secondary)
    );

    const label = winTeam === 1 ? '🔴 TIME 1' : '🔵 TIME 2';

    await interaction.reply({
        content: `**📋 REGISTRAR RESULTADO — Partida #${matchId}**\n\n🏆 Time vencedor selecionado: **${label}**\n\n**1. Selecione o MVP do time vencedor:**`,
        components: [
            new ActionRowBuilder().addComponents(mvpSelect),
            new ActionRowBuilder().addComponents(creatorSelect),
            confirmRow
        ],
        ephemeral: true
    });
}

/**
 * MVP selecionado
 */
async function handleMvpSelect(interaction, matchId) {
    const matchData = activeMatches.get(matchId);
    if (!matchData || matchData.pendingBy !== interaction.user.id) {
        return interaction.reply({ content: '❌ Sessão expirada. Use os botões da partida novamente.', ephemeral: true });
    }
    matchData.pendingMvp = interaction.values[0];
    await interaction.reply({ content: `⭐ MVP selecionado: **<@${matchData.pendingMvp}>**\nSelecione o criador da sala abaixo e depois confirme.`, ephemeral: true });
}

/**
 * Criador da sala selecionado
 */
async function handleCreatorSelect(interaction, matchId) {
    const matchData = activeMatches.get(matchId);
    if (!matchData || matchData.pendingBy !== interaction.user.id) {
        return interaction.reply({ content: '❌ Sessão expirada.', ephemeral: true });
    }
    matchData.pendingRoomCreator = interaction.values[0];
    await interaction.reply({ content: `🏠 Criador da sala: **<@${matchData.pendingRoomCreator}>**\nAgora clique em **Confirmar e Finalizar**.`, ephemeral: true });
}

/**
 * Confirmação final da partida
 */
async function handleConfirm(interaction, matchId, client) {
    const userId    = interaction.user.id;
    const matchData = activeMatches.get(matchId);

    if (!matchData)                       return interaction.reply({ content: '❌ Partida não encontrada!', ephemeral: true });
    if (matchData.pendingBy !== userId)   return interaction.reply({ content: '❌ Apenas quem iniciou pode confirmar!', ephemeral: true });
    if (!matchData.pendingWinner)         return interaction.reply({ content: '❌ Selecione o time vencedor!', ephemeral: true });
    if (!matchData.pendingMvp)            return interaction.reply({ content: '❌ Selecione o MVP!', ephemeral: true });
    if (!matchData.pendingRoomCreator)    return interaction.reply({ content: '❌ Selecione o criador da sala!', ephemeral: true });

    // Finaliza
    matchData.winner      = matchData.pendingWinner;
    matchData.mvp         = matchData.pendingMvp;
    matchData.roomCreator = matchData.pendingRoomCreator;
    matchData.status      = 'finished';

    // Registra no banco e atualiza pontos
    db.recordResult({
        matchId,
        winner:        matchData.winner,
        mvpId:         matchData.mvp,
        roomCreatorId: matchData.roomCreator
    });

    // Atualiza embed
    await refreshMatchEmbed(client, matchData);

    // Envia painel de resultado no canal da partida
    await sendResultPanel(client, matchData);

    activeMatches.delete(matchId);

    await utils.sendLog(client,
        `🏆 Partida **#${matchId}** finalizada | Time ${matchData.winner} venceu | MVP: <@${matchData.mvp}>`,
        'info'
    );

    await interaction.reply({
        content: `✅ **Resultado registrado!**\n🏆 Time ${matchData.winner} venceu!\n⭐ MVP: <@${matchData.mvp}>\n🏠 Criador: <@${matchData.roomCreator}>`,
        ephemeral: true
    });

    // Agenda arquivamento do canal
    setTimeout(async () => {
        try {
            const ch = await client.channels.fetch(matchData.channelId).catch(() => null);
            if (ch) {
                await ch.send('📦 **Canal arquivado automaticamente em 10 segundos...**');
                setTimeout(() => ch.delete().catch(() => {}), 10000);
            }
        } catch {}
    }, config.channelDeleteDelay);
}

/**
 * Cancelar pendência de resultado
 */
async function handleCancelPending(interaction, matchId) {
    const matchData = activeMatches.get(matchId);
    if (matchData && matchData.pendingBy === interaction.user.id) {
        matchData.pendingWinner      = null;
        matchData.pendingBy          = null;
        matchData.pendingMvp         = null;
        matchData.pendingRoomCreator = null;
    }
    await interaction.reply({ content: '↩️ Cancelado. Use os botões da partida para tentar novamente.', ephemeral: true });
}

/**
 * Definir ID e senha da sala (modal ou botão)
 */
async function handleSetRoom(interaction, matchId) {
    const userId    = interaction.user.id;
    const matchData = activeMatches.get(matchId);
    if (!matchData) return interaction.reply({ content: '❌ Partida não encontrada!', ephemeral: true });

    const isCapt  = userId === matchData.team1Captain || userId === matchData.team2Captain;
    const isStaff = utils.isStaff(interaction.member);
    if (!isCapt && !isStaff) {
        return interaction.reply({ content: '❌ Apenas capitães ou staff podem definir o ID/Senha!', ephemeral: true });
    }

    // Importa o Modal
    const { ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');

    const modal = new ModalBuilder()
        .setCustomId(`modal_room_${matchId}`)
        .setTitle(`🔑 Sala — Partida #${matchId}`);

    const idInput = new TextInputBuilder()
        .setCustomId('room_id')
        .setLabel('ID da Sala')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Ex: 123456')
        .setRequired(true);

    const passInput = new TextInputBuilder()
        .setCustomId('room_pass')
        .setLabel('Senha da Sala')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Ex: freefire123')
        .setRequired(true);

    modal.addComponents(
        new ActionRowBuilder().addComponents(idInput),
        new ActionRowBuilder().addComponents(passInput)
    );

    await interaction.showModal(modal);
}

/**
 * Recebe o resultado do modal de sala
 */
async function handleRoomModal(interaction, matchId, client) {
    const matchData = activeMatches.get(matchId);
    if (!matchData) return interaction.reply({ content: '❌ Partida não encontrada!', ephemeral: true });

    const roomId   = interaction.fields.getTextInputValue('room_id');
    const roomPass = interaction.fields.getTextInputValue('room_pass');

    matchData.roomId   = roomId;
    matchData.roomPass = roomPass;

    db.updateMatch(matchId, { roomId, roomPass });
    await refreshMatchEmbed(client, matchData);

    await interaction.reply({
        content: `✅ Sala atualizada!\n🔑 **ID:** \`${roomId}\`\n🔒 **Senha:** \`${roomPass}\``,
        ephemeral: true
    });
}

/**
 * Cancelar partida (apenas staff/admin)
 */
async function handleCancel(interaction, matchId, client) {
    if (!utils.isStaff(interaction.member)) {
        return interaction.reply({ content: '❌ Apenas **staff** pode cancelar partidas!', ephemeral: true });
    }

    const matchData = activeMatches.get(matchId);
    if (!matchData) return interaction.reply({ content: '❌ Partida não encontrada!', ephemeral: true });

    matchData.status = 'cancelled';
    db.updateMatch(matchId, { status: 'cancelled' });
    await refreshMatchEmbed(client, matchData);
    activeMatches.delete(matchId);

    await utils.sendLog(client, `⛔ Partida **#${matchId}** cancelada por <@${interaction.user.id}>`, 'warn');
    await interaction.reply({ content: `✅ Partida #${matchId} cancelada.`, ephemeral: true });
}

// ============================================================
// PAINEL DE RESULTADO
// ============================================================

async function sendResultPanel(client, matchData) {
    try {
        const channel = await client.channels.fetch(matchData.channelId).catch(() => null);
        if (!channel) return;

        const winTeam  = matchData.winner === 1 ? matchData.team1 : matchData.team2;
        const loseTeam = matchData.winner === 1 ? matchData.team2 : matchData.team1;
        const pts      = config.points;

        const embed = new EmbedBuilder()
            .setTitle(`🏆 RESULTADO FINAL — #${matchData.matchId}`)
            .setDescription(`**TIME ${matchData.winner} VENCEU!**\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━`)
            .addFields(
                {
                    name: '✅ Time Vencedor',
                    value: winTeam.map(p => `<@${p.id}> +${pts.win}pts${p.id === matchData.mvp ? ` +${pts.mvp}pts⭐` : ''}${p.id === matchData.roomCreator ? ` +${pts.roomCreator}pts🏠` : ''}`).join('\n'),
                    inline: false
                },
                {
                    name: '❌ Time Perdedor',
                    value: loseTeam.map(p => `<@${p.id}> +${pts.loss}pts`).join('\n'),
                    inline: false
                },
                { name: '⭐ MVP',            value: `<@${matchData.mvp}>`,         inline: true },
                { name: '🏠 Criador da Sala', value: `<@${matchData.roomCreator}>`, inline: true },
                { name: '🆔 ID da Partida',   value: `\`${matchData.matchId}\``,   inline: true }
            )
            .setColor(config.colors.result)
            .setTimestamp();

        await channel.send({ embeds: [embed] });
    } catch (err) {
        console.error('❌ Erro ao enviar resultado:', err.message);
    }
}

// ============================================================
// BUSCAR PARTIDA PELO ID DA MENSAGEM
// ============================================================
function findMatchByMessage(messageId) {
    for (const [, m] of activeMatches) {
        if (m.messageId === messageId) return m;
    }
    return null;
}

module.exports = {
    startMatch,
    handleWin,
    handleMvpSelect,
    handleCreatorSelect,
    handleConfirm,
    handleCancelPending,
    handleSetRoom,
    handleRoomModal,
    handleCancel,
    activeMatches,
    findMatchByMessage,
    refreshMatchEmbed
};
