import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import InviteManager from '../managers/inviteManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('reset-invites')
    .setDescription('Reset invite counts (Admin only)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(option =>
      option.setName('scope')
        .setDescription('What to reset')
        .setRequired(true)
        .addChoices(
          { name: 'All invites', value: 'all' },
          { name: 'Specific user', value: 'user' }
        ))
    .addUserOption(option =>
      option.setName('user')
        .setDescription('User to reset invites for (required if scope is user)')
        .setRequired(false)),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'reset-invites';
    const cooldownSeconds = 300; // 5 minutes cooldown for destructive operations

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds / 60} minutes before using this command again.`,
        ephemeral: true,
      });
    }

    const scope = interaction.options.getString('scope');
    const targetUser = interaction.options.getUser('user');

    // Validate options
    if (scope === 'user' && !targetUser) {
      return await interaction.reply({
        content: '❌ You must specify a user when resetting invites for a specific user.',
        ephemeral: true,
      });
    }

    try {
      await interaction.deferReply();

      let resetMessage = '';
      let affectedUsers = 0;

      if (scope === 'all') {
        InviteManager.resetInvites();
        resetMessage = 'All invite counts have been reset to zero.';
        affectedUsers = 'all users';
      } else if (scope === 'user') {
        const oldCount = InviteManager.getInviteCount(targetUser.id);
        InviteManager.resetInvites(targetUser.id);
        resetMessage = `<@${targetUser.id}>'s invite count has been reset from ${oldCount} to 0.`;
        affectedUsers = targetUser.username;
      }

      const embed = new EmbedBuilder()
        .setTitle('🔄 Invite Reset Complete')
        .setDescription(resetMessage)
        .addFields(
          { name: '👤 Affected User(s)', value: affectedUsers, inline: true },
          { name: '⚠️ Action', value: 'Invite counts reset', inline: true },
          { name: '👮‍♂️ Admin', value: `<@${interaction.user.id}>`, inline: true }
        )
        .setColor(0xe74c3c)
        .setFooter({ text: 'Server Schematic Bot • Invite Management' })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

      logger.info(`Invite reset performed by ${interaction.user.tag}: ${scope} - ${affectedUsers}`);

    } catch (error) {
      logger.error('Reset invites command error:', error);
      await interaction.editReply({
        content: '❌ Failed to reset invite counts.',
        ephemeral: true,
      });
    }
  },
};
