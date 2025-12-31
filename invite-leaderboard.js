import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import InviteManager from '../managers/inviteManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('invite-leaderboard')
    .setDescription('Display the top invite leaders')
    .addIntegerOption(option =>
      option.setName('limit')
        .setDescription('Number of users to show (default: 10, max: 25)')
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(25)),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'invite-leaderboard';
    const cooldownSeconds = 30; // 30 seconds cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using this command again.`,
        ephemeral: true,
      });
    }

    const limit = interaction.options.getInteger('limit') || 10;

    try {
      await interaction.deferReply();

      const leaderboard = InviteManager.getInviteLeaderboard(interaction.guild, limit);

      if (leaderboard.length === 0) {
        const noDataEmbed = new EmbedBuilder()
          .setTitle('🏆 Invite Leaderboard')
          .setDescription('No invite data available yet.')
          .setColor(0x95a5a6)
          .setFooter({ text: 'Server Schematic Bot • Invite Tracking' });

        return await interaction.editReply({ embeds: [noDataEmbed] });
      }

      const embed = new EmbedBuilder()
        .setTitle('🏆 Invite Leaderboard')
        .setDescription(`Top ${leaderboard.length} invite leaders in ${interaction.guild.name}`)
        .setColor(0xf1c40f)
        .setFooter({ text: 'Server Schematic Bot • Invite Tracking' })
        .setTimestamp();

      // Add leaderboard entries
      const leaderboardText = leaderboard
        .map((entry, index) => {
          const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `**${index + 1}.**`;
          return `${medal} <@${entry.userId}> - **${entry.count}** invites`;
        })
        .join('\n');

      embed.addFields({
        name: '📊 Rankings',
        value: leaderboardText,
        inline: false
      });

      // Add summary stats
      const totalInvites = InviteManager.getTotalInvites();
      embed.addFields(
        { name: '📈 Total Server Invites', value: totalInvites.toString(), inline: true },
        { name: '👥 Active Inviters', value: leaderboard.length.toString(), inline: true }
      );

      await interaction.editReply({ embeds: [embed] });

      logger.info(`Invite leaderboard displayed by ${interaction.user.tag} in ${interaction.guild.name}`);

    } catch (error) {
      logger.error('Invite leaderboard command error:', error);
      await interaction.editReply({
        content: '❌ Failed to retrieve invite leaderboard.',
        ephemeral: true,
      });
    }
  },
};
