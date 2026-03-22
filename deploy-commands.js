// ============================================================
// deploy-commands.js — Registra todos os slash commands
// Execute: node deploy-commands.js
// ============================================================

require('dotenv').config();

const { REST, Routes, SlashCommandBuilder } = require('discord.js');
const config = require('./config');

const commands = [

    // /fila — mostra as filas disponíveis
    new SlashCommandBuilder()
        .setName('fila')
        .setDescription('📋 Exibe as filas disponíveis para entrar')
        .toJSON(),

    // /criar-fila — cria o embed de uma fila num canal
    new SlashCommandBuilder()
        .setName('criar-fila')
        .setDescription('🛠️ [STAFF] Cria o embed de uma fila no canal atual')
        .addStringOption(o =>
            o.setName('tipo')
             .setDescription('Tipo de fila')
             .setRequired(true)
             .addChoices(...config.queues.map(q => ({ name: q.name, value: q.id })))
        )
        .toJSON(),

    // /perfil — ver perfil de um jogador
    new SlashCommandBuilder()
        .setName('perfil')
        .setDescription('👤 Exibe o perfil ranked de um jogador')
        .addUserOption(o =>
            o.setName('jogador')
             .setDescription('Ver perfil de outro jogador')
             .setRequired(false)
        )
        .toJSON(),

    // /top — leaderboard
    new SlashCommandBuilder()
        .setName('top')
        .setDescription('🏆 Exibe o TOP 10 do ranking')
        .toJSON(),

    // /resetar-ranking — apenas admins
    new SlashCommandBuilder()
        .setName('resetar-ranking')
        .setDescription('⚠️ [ADMIN] Reseta o ranking de todos os jogadores')
        .addStringOption(o =>
            o.setName('confirmacao')
             .setDescription('Digite CONFIRMAR para prosseguir')
             .setRequired(true)
        )
        .toJSON(),

    // /setar-sala — staff define ID e senha da sala
    new SlashCommandBuilder()
        .setName('setar-sala')
        .setDescription('🔑 [STAFF] Define o ID e senha de uma partida')
        .addStringOption(o => o.setName('match_id').setDescription('ID da partida').setRequired(true))
        .addStringOption(o => o.setName('room_id')  .setDescription('ID da sala').setRequired(true))
        .addStringOption(o => o.setName('senha')    .setDescription('Senha da sala').setRequired(true))
        .toJSON(),

    // /cancelar-partida — staff cancela partida
    new SlashCommandBuilder()
        .setName('cancelar-partida')
        .setDescription('❌ [STAFF] Cancela uma partida em andamento')
        .addStringOption(o => o.setName('match_id').setDescription('ID da partida').setRequired(true))
        .toJSON(),

    // /partida — ver info de uma partida
    new SlashCommandBuilder()
        .setName('partida')
        .setDescription('🎮 Ver informações de uma partida')
        .addStringOption(o => o.setName('match_id').setDescription('ID da partida').setRequired(true))
        .toJSON(),

    // /painel-filas — visão geral de todas as filas
    new SlashCommandBuilder()
        .setName('painel-filas')
        .setDescription('📊 [STAFF] Exibe o painel com status de todas as filas')
        .toJSON(),
];

async function deploy() {
    const token    = process.env.DISCORD_TOKEN;
    const clientId = process.env.CLIENT_ID;
    const guildId  = process.env.GUILD_ID;

    if (!token || !clientId || !guildId) {
        console.error('❌ Configure DISCORD_TOKEN, CLIENT_ID e GUILD_ID no .env!');
        process.exit(1);
    }

    const rest = new REST({ version: '10' }).setToken(token);

    try {
        console.log(`🔄 Registrando ${commands.length} comandos...`);
        const data = await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body: commands });
        console.log(`✅ ${data.length} comandos registrados com sucesso!\n`);
        data.forEach(c => console.log(`   /${c.name}`));
        console.log('\n🚀 Rode: node index.js');
    } catch (err) {
        console.error('❌ Erro ao registrar:', err.message);
    }
}

deploy();
