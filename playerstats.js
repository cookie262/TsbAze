import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import PlayerStatsManager from '../managers/playerStatsManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('playerstats')
    .setDescription('View and manage player gaming statistics')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(subcommand =>
      subcommand
        .setName('view')
        .setDescription('View player statistics')
        .addUserOption(option =>
          option.setName('player')
            .setDescription('Player to view stats for (defaults to yourself)')
            .setRequired(false)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('leaderboard')
        .setDescription('View server leaderboard')
        .addStringOption(option =>
          option.setName('sort_by')
            .setDescription('Sort criteria')
            .setRequired(false)
            .addChoices(
              { name: 'Wins', value: 'wins' },
              { name: 'Win Rate', value: 'winRate' },
              { name: 'Games Played', value: 'gamesPlayed' },
              { name: 'K/D Ratio', value: 'kdRatio' },
              { name: 'Best Streak', value: 'bestStreak' }
            ))
        .addIntegerOption(option =>
          option.setName('limit')
            .setDescription('Number of players to show (max 20)')
            .setRequired(false)
            .setMinValue(1)
            .setMaxValue(20)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('game')
        .setDescription('View game-specific statistics')
        .addStringOption(option =>
          option.setName('game')
            .setDescription('Game to view stats for')
            .setRequired(true)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('update')
        .setDescription('Update player statistics (Admin only)')
        .addUserOption(option =>
          option.setName('player')
            .setDescription('Player to update')
            .setRequired(true))
        .addBooleanOption(option =>
          option.setName('won')
            .setDescription('Whether the player won the game')
            .setRequired(true))
        .addStringOption(option =>
          option.setName('game')
            .setDescription('Game played')
            .setRequired(true))
        .addIntegerOption(option =>
          option.setName('kills')
            .setDescription('Number of kills')
            .setRequired(false))
        .addIntegerOption(option =>
          option.setName('deaths')
            .setDescription('Number of deaths')
            .setRequired(false))),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'playerstats';
    const cooldownSeconds = 10; // 10 second cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using playerstats commands again.`,
        ephemeral: true,
      });
    }

    const subcommand = interaction.options.getSubcommand();
    const guild = interaction.guild;

    try {
      await interaction.deferReply();

      switch (subcommand) {
        case 'view': {
          const targetUser = interaction.options.getUser('player') || interaction.user;
          const stats = PlayerStatsManager.getPlayerStats(targetUser.id, guild.id);

          const embed = new EmbedBuilder()
            .setTitle(`🎮 ${targetUser.username}'s Statistics`)
            .setThumbnail(targetUser.displayAvatarURL())
            .addFields(
              { name: '🏆 Rank', value: stats.rank, inline: true },
              { name: '🎯 Win Rate', value: `${stats.winRate.toFixed(1)}%`, inline: true },
              { name: '🎲 Games Played', value: stats.gamesPlayed.toString(), inline: true },
              { name: '✅ Wins', value: stats.wins.toString(), inline: true },
              { name: '❌ Losses', value: stats.losses.toString(), inline: true },
              { name: '🔥 Current Streak', value: stats.currentStreak.toString(), inline: true },
              { name: '🏅 Best Streak', value: stats.bestStreak.toString(), inline: true },
              { name: '💀 K/D Ratio', value: stats.kdRatio.toFixed(2), inline: true }
            )
            .setColor(0x3498db)
            .setFooter({ text: 'Server Schematic • Player Statistics' });

          if (stats.favoriteGame) {
            embed.addFields({ name: '🎮 Favorite Game', value: stats.favoriteGame, inline: true });
          }

          if (stats.achievements && stats.achievements.length > 0) {
            const achievementEmojis = {
              'Century Club': '💯',
              'Streak Master': '🔥',
              'Clutch Master': '🎯',
              'Veteran': '🎖️'
            };

            const achievementList = stats.achievements
              .map(achievement => `${achievementEmojis[achievement] || '🏆'} ${achievement}`)
              .join('\n');

            embed.addFields({
              name: '🏅 Achievements',
              value: achievementList,
              inline: false
            });
          }

          await interaction.editReply({ embeds: [embed] });
          break;
        }

        case 'leaderboard': {
          const sortBy = interaction.options.getString('sort_by') || 'wins';
          const limit = interaction.options.getInteger('limit') || 10;

          const leaderboard = PlayerStatsManager.getLeaderboard(guild.id, sortBy, limit);

          if (leaderboard.length === 0) {
            return await interaction.editReply({
              content: '📭 No player statistics found. Start playing games to build your stats!',
            });
          }

          const embed = new EmbedBuilder()
            .setTitle(`🏆 Server Leaderboard - ${sortBy.replace(/([A-Z])/g, ' $1').toUpperCase()}`)
            .setColor(0xf1c40f)
            .setFooter({ text: 'Server Schematic • Leaderboard' });

          const medalEmojis = ['🥇', '🥈', '🥉'];

          leaderboard.forEach((stats, index) => {
            const medal = medalEmojis[index] || '🏅';
            const displayName = guild.members.cache.get(stats.playerId)?.displayName || 'Unknown Player';

            let value;
            switch (sortBy) {
              case 'winRate':
                value = `${stats.winRate.toFixed(1)}%`;
                break;
              case 'kdRatio':
                value = stats.kdRatio.toFixed(2);
                break;
              default:
                value = stats[sortBy].toString();
            }

            embed.addFields({
              name: `${medal} ${displayName}`,
              value: `${sortBy.replace(/([A-Z])/g, ' $1').toUpperCase()}: ${value}`,
              inline: true
            });
          });

          await interaction.editReply({ embeds: [embed] });
          break;
        }

        case 'game': {
          const game = interaction.options.getString('game');
          const gameStats = PlayerStatsManager.getGameStats(guild.id, game);

          if (gameStats.totalPlayers === 0) {
            return await interaction.editReply({
              content: `📭 No statistics found for **${game}**. Start playing to build stats!`,
            });
          }

          const embed = new EmbedBuilder()
            .setTitle(`🎮 ${game} Statistics`)
            .addFields(
              { name: '👥 Total Players', value: gameStats.totalPlayers.toString(), inline: true },
              { name: '🎲 Total Games', value: gameStats.totalGames.toString(), inline: true },
              { name: '🏆 Total Wins', value: gameStats.totalWins.toString(), inline: true },
              { name: '🎯 Average Win Rate', value: `${gameStats.averageWinRate.toFixed(1)}%`, inline: true }
            )
            .setColor(0x9b59b6)
            .setFooter({ text: 'Server Schematic • Game Statistics' });

          await interaction.editReply({ embeds: [embed] });
          break;
        }

        case 'update': {
          const targetUser = interaction.options.getUser('player');
          const won = interaction.options.getBoolean('won');
          const kills = interaction.options.getInteger('kills') || 0;
          const deaths = interaction.options.getInteger('deaths') || 0;
          const game = interaction.options.getString('game');

          const gameResult = {
            won,
            kills,
            deaths,
            game
          };

          const updatedStats = PlayerStatsManager.updateStats(targetUser.id, guild.id, gameResult);

          const embed = new EmbedBuilder()
            .setTitle('📊 Player Statistics Updated')
            .setDescription(`Updated stats for **${targetUser.username}**`)
            .addFields(
              { name: '🎮 Game', value: game, inline: true },
              { name: '🏆 Result', value: won ? 'Win' : 'Loss', inline: true },
              { name: '💀 K/D', value: `${kills}/${deaths}`, inline: true },
              { name: '🏅 New Rank', value: updatedStats.rank, inline: true },
              { name: '🎯 New Win Rate', value: `${updatedStats.winRate.toFixed(1)}%`, inline: true }
            )
            .setColor(won ? 0x27ae60 : 0xe74c3c)
            .setFooter({ text: 'Server Schematic • Stats Update' });

          if (updatedStats.achievements && updatedStats.achievements.length > 0) {
            embed.addFields({
              name: '🏅 New Achievements',
              value: updatedStats.achievements.slice(-3).join(', '), // Show last 3 achievements
              inline: false
            });
          }

          await interaction.editReply({ embeds: [embed] });
          logger.info(`Player stats updated for ${targetUser.tag} in guild ${guild.id}`);
          break;
        }
      }

    } catch (error) {
      logger.error('Playerstats command error:', error);
      await interaction.editReply({
        content: '❌ Failed to execute playerstats command.',
        ephemeral: true,
      });
    }
  },
};
