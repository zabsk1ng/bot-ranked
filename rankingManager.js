// ============================================================
// rankingManager.js — Sistema de Ranking, Perfil e Leaderboard
// ============================================================

const { EmbedBuilder } = require('discord.js');
const config = require('./config');
const db     = require('./database');
const utils  = require('./utils');

// ============================================================
// EMBED DE PERFIL
// ============================================================

/**
 * Constrói e envia o embed de perfil de um jogador.
 */
async function sendProfile(interaction, targetUser) {
    await interaction.deferReply();

    const player = db.getOrCreatePlayer(targetUser.id, targetUser.username);
    const rank   = utils.getRank(player.points);
    const pos    = db.getPlayerRank(targetUser.id);
    const wr     = player.matches > 0 ? Math.round((player.wins / player.matches) * 100) : 0;

    // Progresso para próxima patente
    let progressText = '🌟 **Patente máxima atingida!**';
    if (rank.next) {
        const needed    = rank.next.min - player.points;
        const range     = rank.next.min - rank.min;
        const progress  = player.points - rank.min;
        const pct       = Math.min(Math.round((progress / range) * 10), 10);
        const bar       = '█'.repeat(pct) + '░'.repeat(10 - pct);
        progressText    = `**→ ${rank.next.name}:** \`[${bar}]\` faltam **${needed}** pts`;
    }

    const embed = new EmbedBuilder()
        .setTitle(`${rank.emoji} PERFIL — ${targetUser.username.toUpperCase()}`)
        .setThumbnail(targetUser.displayAvatarURL({ dynamic: true, size: 256 }))
        .setDescription(
            `**Patente:** ${rank.emoji} ${rank.name}\n` +
            `**Ranking Global:** #${pos}\n\n` +
            progressText
        )
        .addFields(
            {
                name: '📊 Estatísticas',
                value:
                    `🎮 Partidas: **${player.matches}**\n` +
                    `✅ Vitórias: **${player.wins}**\n` +
                    `❌ Derrotas: **${player.losses}**\n` +
                    `📈 Win Rate: **${wr}%**`,
                inline: true
            },
            {
                name: '💰 Conquistas',
                value:
                    `⚡ Pontos: **${player.points}**\n` +
                    `⭐ MVPs: **${player.mvps}**\n` +
                    `🏠 Salas Criadas: **${player.roomCreator || 0}**`,
                inline: true
            }
        )
        .setColor(rank.color)
        .setFooter({ text: '🔥 Noctus Ranked • Free Fire' })
        .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
}

// ============================================================
// EMBED DE LEADERBOARD
// ============================================================

/**
 * Constrói e envia o embed do TOP 10.
 */
async function sendLeaderboard(interaction) {
    await interaction.deferReply();

    const top = db.getLeaderboard(10);

    if (top.length === 0) {
        return interaction.editReply({ content: '📊 Ainda não há jogadores no ranking!' });
    }

    const medals = ['🥇', '🥈', '🥉'];
    const lines  = top.map((p, i) => {
        const rank = utils.getRank(p.points);
        const med  = medals[i] || `\`${String(i + 1).padStart(2, '0')}.\``;
        const wr   = p.matches > 0 ? Math.round((p.wins / p.matches) * 100) : 0;
        return `${med} ${rank.emoji} **${p.username}** — **${p.points}** pts | ${rank.name} | ${wr}% WR | ${p.wins}V/${p.losses}D`;
    });

    const embed = new EmbedBuilder()
        .setTitle('🏆 LEADERBOARD — NOCTUS RANKED FREE FIRE')
        .setDescription(
            `━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
            lines.join('\n') +
            `\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━`
        )
        .addFields({
            name: '💰 Tabela de Pontos',
            value: `✅ Vitória: **+${config.points.win}** | ⭐ MVP: **+${config.points.mvp}** | 🏠 Criador: **+${config.points.roomCreator}**`,
            inline: false
        })
        .setColor(config.colors.result)
        .setFooter({ text: `🔥 Noctus Ranked • ${top.length} jogadores ranqueados` })
        .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
}

module.exports = { sendProfile, sendLeaderboard };
