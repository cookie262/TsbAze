import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import ScrimManager from '../managers/scrimManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('scrim')
    .setDescription('Manage scrims and matchmaking')
    .addSubcommand(subcommand =>
      subcommand
        .setName('schedule')
        .setDescription('Schedule a new scrim')
        .addStringOption(option =>
          option.setName('game')
            .setDescription('Game (e.g., CS:GO, Valorant, League)')
            .setRequired(true))
        .addStringOption(option =>
          option.setName('team1')
            .setDescription('Team 1 name')
            .setRequired(true))
        .addStringOption(option =>
          option.setName('team2')
            .setDescription('Team 2 name')
            .setRequired(true))
        .addStringOption(option =>
          option.setName('scheduled_time')
            .setDescription('Scheduled time (e.g., "2024-01-15 18:00")')
            .setRequired(true))
        .addStringOption(option =>
          option.setName('description')
            .setDescription('Additional details')
            .setRequired(false)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('list')
        .setDescription('List upcoming scrims'))
    .addSubcommand(subcommand =>
      subcommand
        .setName('join')
        .setDescription('Join an open scrim slot')
        .addStringOption(option =>
          option.setName('scrim_id')
            .setDescription('Scrim ID')
            .setRequired(true))
        .addStringOption(option =>
          option.setName('team')
            .setDescription('Team to join (team1 or team2)')
            .setRequired(true)
            .addChoices(
              { name: 'Team 1', value: 'team1' },
              { name: 'Team 2', value: 'team2' }
            )))
    .addSubcommand(subcommand =>
      subcommand
        .setName('cancel')
        .setDescription('Cancel a scrim')
        .addStringOption(option =>
          option.setName('scrim_id')
            .setDescription('Scrim ID')
            .setRequired(true)))
    .addSubcommand(subcommand =>
      subcommand
        .setName('result')
        .setDescription('Report scrim result')
        .addStringOption(option =>
          option.setName('scrim_id')
            .setDescription('Scrim ID')
            .setRequired(true))
        .addStringOption(option =>
          option.setName('winner')
            .setDescription('Winning team (team1 or team2)')
            .setRequired(true)
            .addChoices(
              { name: 'Team 1', value: 'team1' },
              { name: 'Team 2', value: 'team2' }
            ))
        .addIntegerOption(option =>
          option.setName('score_team1')
            .setDescription('Team 1 score')
            .setRequired(false))
        .addIntegerOption(option =>
          option.setName('score_team2')
            .setDescription('Team 2 score')
            .setRequired(false))),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'scrim';
    const cooldownSeconds = 15; // 15 second cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using scrim commands again.`,
        ephemeral: true,
      });
    }

    const subcommand = interaction.options.getSubcommand();
    const guild = interaction.guild;

    try {
      await interaction.deferReply();

      switch (subcommand) {
        case 'schedule': {
          const game = interaction.options.getString('game');
          const team1 = interaction.options.getString('team1');
          const team2 = interaction.options.getString('team2');
          const scheduledTime = interaction.options.getString('scheduled_time');
          const description = interaction.options.getString('description') || '';

          const scrim = ScrimManager.scheduleScrim(
            guild.id,
            game,
            team1,
            team2,
            scheduledTime,
            description,
            interaction.user.id
          );

          const embed = new EmbedBuilder()
            .setTitle('⚔️ Scrim Scheduled')
            .setDescription(`Successfully scheduled **${game}** scrim`)
            .addFields(
              { name: '👥 Teams', value: `${team1} vs ${team2}`, inline: true },
              { name: '⏰ Scheduled', value: scheduledTime, inline: true },
              { name: '🆔 Scrim ID', value: scrim.id, inline: true }
            )
            .setColor(0x3498db)
            .setFooter({ text: 'Server Schematic • Scrim Scheduling' });

          if (description) {
            embed.addFields({ name: '📝 Details', value: description, inline: false });
          }

          await interaction.editReply({ embeds: [embed] });
          logger.info(`Scrim scheduled: ${team1} vs ${team2} (${scrim.id}) in guild ${guild.id}`);
          break;
        }

        case 'list': {
          const scrims = ScrimManager.getUpcomingScrims(guild.id);

          if (scrims.length === 0) {
            return await interaction.editReply({
              content: '📭 No upcoming scrims found. Schedule one with `/scrim schedule`!',
            });
          }

          const embed = new EmbedBuilder()
            .setTitle('⚔️ Upcoming Scrims')
            .setColor(0x3498db)
            .setFooter({ text: 'Server Schematic • Scrim Schedule' });

          scrims.slice(0, 10).forEach(scrim => {
            const statusEmoji = {
              'scheduled': '🟢',
              'in_progress': '🟡',
              'completed': '🔴',
              'cancelled': '⚪'
            }[scrim.status] || '⚪';

            embed.addFields({
              name: `${statusEmoji} ${scrim.team1} vs ${scrim.team2}`,
              value: `**Game:** ${scrim.game}\n**Time:** ${scrim.scheduledTime}\n**ID:** ${scrim.id}`,
              inline: true
            });
          });

          await interaction.editReply({ embeds: [embed] });
          break;
        }

        case 'join': {
          const scrimId = interaction.options.getString('scrim_id');
          const teamChoice = interaction.options.getString('team');

          try {
            const scrim = ScrimManager.joinScrim(scrimId, guild.id, interaction.user.id, teamChoice);

            const embed = new EmbedBuilder()
              .setTitle('✅ Joined Scrim')
              .setDescription(`Successfully joined **${scrim[teamChoice]}**`)
              .addFields(
                { name: '⚔️ Matchup', value: `${scrim.team1} vs ${scrim.team2}`, inline: true },
                { name: '🎮 Game', value: scrim.game, inline: true },
                { name: '⏰ Time', value: scrim.scheduledTime, inline: true }
              )
              .setColor(0x27ae60)
              .setFooter({ text: 'Server Schematic • Scrim Participation' });

            await interaction.editReply({ embeds: [embed] });
            logger.info(`Player ${interaction.user.tag} joined scrim ${scrimId} on ${teamChoice} in guild ${guild.id}`);
          } catch (error) {
            return await interaction.editReply({
              content: `❌ ${error.message}`,
            });
          }
          break;
        }

        case 'cancel': {
          const scrimId = interaction.options.getString('scrim_id');

          try {
            const scrim = ScrimManager.cancelScrim(scrimId, guild.id, interaction.user.id);

            const embed = new EmbedBuilder()
              .setTitle('❌ Scrim Cancelled')
              .setDescription(`Successfully cancelled scrim **${scrim.team1} vs ${scrim.team2}**`)
              .addFields(
                { name: '🎮 Game', value: scrim.game, inline: true },
                { name: '🆔 Scrim ID', value: scrim.id, inline: true }
              )
              .setColor(0xe74c3c)
              .setFooter({ text: 'Server Schematic • Scrim Management' });

            await interaction.editReply({ embeds: [embed] });
            logger.info(`Scrim cancelled: ${scrimId} in guild ${guild.id} by ${interaction.user.tag}`);
          } catch (error) {
            return await interaction.editReply({
              content: `❌ ${error.message}`,
            });
          }
          break;
        }

        case 'result': {
          const scrimId = interaction.options.getString('scrim_id');
          const winner = interaction.options.getString('winner');
          const scoreTeam1 = interaction.options.getInteger('score_team1');
          const scoreTeam2 = interaction.options.getInteger('score_team2');

          try {
            const result = {
              winner,
              scoreTeam1: scoreTeam1 || 0,
              scoreTeam2: scoreTeam2 || 0
            };

            const scrim = ScrimManager.reportResult(scrimId, guild.id, result, interaction.user.id);

            const embed = new EmbedBuilder()
              .setTitle('🏆 Scrim Result Reported')
              .setDescription(`**${scrim[winner]}** won the scrim!`)
              .addFields(
                { name: '⚔️ Final Score', value: `${scrim.team1} ${result.scoreTeam1} - ${result.scoreTeam2} ${scrim.team2}`, inline: true },
                { name: '🏅 Winner', value: scrim[winner], inline: true },
                { name: '🎮 Game', value: scrim.game, inline: true }
              )
              .setColor(0xf1c40f)
              .setFooter({ text: 'Server Schematic • Scrim Results' });

            await interaction.editReply({ embeds: [embed] });
            logger.info(`Scrim result reported: ${scrimId} - ${scrim[winner]} won in guild ${guild.id}`);
          } catch (error) {
            return await interaction.editReply({
              content: `❌ ${error.message}`,
            });
          }
          break;
        }
      }

    } catch (error) {
      logger.error('Scrim command error:', error);
      await interaction.editReply({
        content: '❌ Failed to execute scrim command.',
        ephemeral: true,
      });
    }
  },
};
