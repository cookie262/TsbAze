import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import TournamentManager from '../managers/tournamentManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('tournament')
    .setDescription('Manage esports tournaments')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(subcommand =>
      subcommand
        .setName('create')
        .setDescription('Create a new tournament')
        .addStringOption(option =>
          option.setName('name')
            .setDescription('Tournament name')
            .setRequired(true))
        .addStringOption(option =>
          option.setName('game')
            .setDescription('Game (e.g., TSB, Rivals, Tower of Hell)')
            .setRequired(true))
        .addIntegerOption(option =>
          option.setName('max_players')
            .setDescription('Maximum number of players')
            .setRequired(true)
            .setMinValue(2)
            .setMaxValue(128))
        .addIntegerOption(option =>
          option.setName('prize_pool')
            .setDescription('Prize pool amount (optional)')
            .setRequired(false)
            .setMinValue(0)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('list')
        .setDescription('List all tournaments'))
    .addSubcommand(subcommand =>
      subcommand
        .setName('join')
        .setDescription('Join a tournament')
        .addStringOption(option =>
          option.setName('tournament_id')
            .setDescription('Tournament ID')
            .setRequired(true)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('start')
        .setDescription('Start a tournament')
        .addStringOption(option =>
          option.setName('tournament_id')
            .setDescription('Tournament ID')
            .setRequired(true)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('bracket')
        .setDescription('View tournament bracket')
        .addStringOption(option =>
          option.setName('tournament_id')
            .setDescription('Tournament ID')
            .setRequired(true))),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'tournament';
    const cooldownSeconds = 30; // 30 second cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using tournament commands again.`,
        ephemeral: true,
      });
    }

    const subcommand = interaction.options.getSubcommand();
    const guild = interaction.guild;

    try {
      await interaction.deferReply();

      switch (subcommand) {
        case 'create': {
          const name = interaction.options.getString('name');
          const game = interaction.options.getString('game');
          const maxPlayers = interaction.options.getInteger('max_players');
          const prizePool = interaction.options.getInteger('prize_pool') || 0;

          const tournament = TournamentManager.createTournament(
            guild.id,
            name,
            game,
            maxPlayers,
            prizePool
          );

          const embed = new EmbedBuilder()
            .setTitle('🏆 Tournament Created')
            .setDescription(`Successfully created **${tournament.name}**`)
            .addFields(
              { name: '🎮 Game', value: tournament.game, inline: true },
              { name: '👥 Max Players', value: tournament.maxPlayers.toString(), inline: true },
              { name: '💰 Prize Pool', value: prizePool > 0 ? `$${prizePool}` : 'None', inline: true },
              { name: '🆔 Tournament ID', value: tournament.id, inline: false }
            )
            .setColor(0x3498db)
            .setFooter({ text: 'Server Schematic • Esports Tournament' });

          await interaction.editReply({ embeds: [embed] });
          logger.info(`Tournament created: ${tournament.name} (${tournament.id}) in guild ${guild.id}`);
          break;
        }

        case 'list': {
          const tournaments = TournamentManager.getGuildTournaments(guild.id);

          if (tournaments.length === 0) {
            return await interaction.editReply({
              content: '📭 No tournaments found. Create one with `/tournament create`!',
            });
          }

          const embed = new EmbedBuilder()
            .setTitle('🏆 Active Tournaments')
            .setColor(0x3498db)
            .setFooter({ text: 'Server Schematic • Esports Tournaments' });

          tournaments.slice(0, 10).forEach(tournament => {
            const statusEmoji = {
              'open': '🟢',
              'in_progress': '🟡',
              'completed': '🔴'
            }[tournament.status] || '⚪';

            embed.addFields({
              name: `${statusEmoji} ${tournament.name}`,
              value: `**Game:** ${tournament.game}\n**Players:** ${tournament.players.length}/${tournament.maxPlayers}\n**ID:** ${tournament.id}`,
              inline: true
            });
          });

          await interaction.editReply({ embeds: [embed] });
          break;
        }

        case 'join': {
          const tournamentId = interaction.options.getString('tournament_id');

          try {
            const tournament = TournamentManager.registerPlayer(
              tournamentId,
              guild.id,
              interaction.user.id,
              interaction.user.username
            );

            const embed = new EmbedBuilder()
              .setTitle('✅ Joined Tournament')
              .setDescription(`Successfully joined **${tournament.name}**`)
              .addFields(
                { name: '🎮 Game', value: tournament.game, inline: true },
                { name: '👥 Current Players', value: `${tournament.players.length}/${tournament.maxPlayers}`, inline: true },
                { name: '🆔 Tournament ID', value: tournament.id, inline: true }
              )
              .setColor(0x27ae60)
              .setFooter({ text: 'Server Schematic • Esports Tournament' });

            await interaction.editReply({ embeds: [embed] });
            logger.info(`Player ${interaction.user.tag} joined tournament ${tournament.name} in guild ${guild.id}`);
          } catch (error) {
            return await interaction.editReply({
              content: `❌ ${error.message}`,
            });
          }
          break;
        }

        case 'start': {
          const tournamentId = interaction.options.getString('tournament_id');

          try {
            const tournament = TournamentManager.startTournament(tournamentId, guild.id);

            const embed = new EmbedBuilder()
              .setTitle('🚀 Tournament Started')
              .setDescription(`**${tournament.name}** is now in progress!`)
              .addFields(
                { name: '🎮 Game', value: tournament.game, inline: true },
                { name: '👥 Players', value: tournament.players.length.toString(), inline: true },
                { name: '🏆 Prize Pool', value: tournament.prizePool > 0 ? `$${tournament.prizePool}` : 'None', inline: true }
              )
              .setColor(0xe74c3c)
              .setFooter({ text: 'Server Schematic • Esports Tournament' });

            await interaction.editReply({ embeds: [embed] });
            logger.info(`Tournament started: ${tournament.name} (${tournament.id}) in guild ${guild.id}`);
          } catch (error) {
            return await interaction.editReply({
              content: `❌ ${error.message}`,
            });
          }
          break;
        }

        case 'bracket': {
          const tournamentId = interaction.options.getString('tournament_id');
          const tournament = TournamentManager.getTournament(tournamentId, guild.id);

          if (!tournament) {
            return await interaction.editReply({
              content: '❌ Tournament not found.',
            });
          }

          if (tournament.status !== 'in_progress') {
            return await interaction.editReply({
              content: '❌ Tournament bracket is only available for tournaments in progress.',
            });
          }

          const embed = new EmbedBuilder()
            .setTitle(`🏆 ${tournament.name} - Bracket`)
            .setDescription(`**Game:** ${tournament.game}\n**Status:** ${tournament.status}`)
            .setColor(0x3498db)
            .setFooter({ text: 'Server Schematic • Tournament Bracket' });

          // Show current round matches
          const currentRound = Math.max(...tournament.brackets.map(m => m.round));
          const currentMatches = tournament.brackets.filter(m => m.round === currentRound);

          currentMatches.forEach(match => {
            const player1 = match.player1?.name || 'TBD';
            const player2 = match.player2?.name || 'TBD';
            const status = match.status === 'completed' ? `✅ ${match.winner}` : '⏳ Pending';

            embed.addFields({
              name: `Match ${match.match} (Round ${match.round})`,
              value: `${player1} vs ${player2}\n${status}`,
              inline: true
            });
          });

          await interaction.editReply({ embeds: [embed] });
          break;
        }
      }

    } catch (error) {
      logger.error('Tournament command error:', error);
      await interaction.editReply({
        content: '❌ Failed to execute tournament command.',
        ephemeral: true,
      });
    }
  },
};
