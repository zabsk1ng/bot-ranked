# 🔥 NOCTUS RANKED — Bot Free Fire v2.0

## ✅ Instalação

```bash
npm install
cp .env.example .env
# Edite o .env com seus dados
node deploy-commands.js
node index.js
```

## ⚙️ .env

| Variável | Descrição |
|---|---|
| DISCORD_TOKEN | Token do bot |
| CLIENT_ID | Application ID |
| GUILD_ID | ID do servidor |
| LOG_CHANNEL_ID | Canal de log do staff |
| MATCH_CATEGORY_ID | Categoria para canais de partida |
| STAFF_ROLE_IDS | IDs dos cargos staff (vírgula) |

## 📋 Comandos

| Comando | Quem pode | Descrição |
|---|---|---|
| /fila | Todos | Ver filas disponíveis |
| /criar-fila | Staff | Criar embed de fila no canal |
| /perfil | Todos | Ver perfil/patente |
| /top | Todos | TOP 10 ranking |
| /resetar-ranking | Admin | Zerar ranking |
| /setar-sala | Staff | Definir ID/Senha da sala |
| /cancelar-partida | Staff | Cancelar partida |
| /partida | Todos | Ver info de uma partida |
| /painel-filas | Staff | Status de todas as filas |

## 🎮 Fluxo

1. Staff usa `/criar-fila` no canal da fila
2. Jogadores clicam **Entrar na Fila**
3. Fila completa → bot cria canal da partida automaticamente
4. Capitão ou staff clica **🔑 Definir ID/Senha**
5. Ao terminar: capitão clica **WIN TIME 1** ou **WIN TIME 2**
6. Seleciona MVP → Criador da Sala → Confirma
7. Bot atualiza ranking e arquiva o canal
