import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import InviteManager from '../managers/inviteManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('invites')
    .setDescription('Check invite count for a user')
    .addUserOption(option =>
      option.setName('user')
        .setDescription('User to check invites for (defaults to yourself)')
        .setRequired(false)),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'invites';
    const cooldownSeconds = 10; // 10 seconds cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using this command again.`,
        ephemeral: true,
      });
    }

    const targetUser = interaction.options.getUser('user') || interaction.user;

    try {
      await interaction.deferReply();

      const inviteCount = InviteManager.getInviteCount(targetUser.id);
      const totalInvites = InviteManager.getTotalInvites();

      const embed = new EmbedBuilder()
        .setTitle('📊 Invite Statistics')
        .setDescription(`${targetUser.username}#${targetUser.discriminator}'s invite count`)
        .addFields(
          { name: '👤 User', value: `<@${targetUser.id}>`, inline: true },
          { name: '🔗 Successful Invites', value: inviteCount.toString(), inline: true },
          { name: '📈 Server Total', value: totalInvites.toString(), inline: true }
        )
        .setColor(0x3498db)
        .setThumbnail(targetUser.displayAvatarURL({ dynamic: true }))
        .setFooter({ text: 'Server Schematic Bot • Invite Tracking' });

      await interaction.editReply({ embeds: [embed] });

      logger.info(`Invites checked for ${targetUser.tag} by ${interaction.user.tag}`);

    } catch (error) {
      logger.error('Invites command error:', error);
      await interaction.editReply({
        content: '❌ Failed to retrieve invite information.',
        ephemeral: true,
      });
    }
  },
};
