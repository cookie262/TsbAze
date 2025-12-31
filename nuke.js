import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('nuke')
    .setDescription('Nuke the server (delete all channels and roles) - OWNER ONLY')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction) {
    // Check if user is bot owner
    const ownerId = process.env.BOT_OWNER_ID;
    if (!ownerId || interaction.user.id !== ownerId) {
      return await interaction.reply({
        content: '❌ This command is restricted to the bot owner only.',
        ephemeral: true,
      });
    }

    const userId = interaction.user.id;
    const command = 'nuke';
    const cooldownSeconds = 3600; // 1 hour cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ This command has a 1-hour cooldown. Please wait before using it again.`,
        ephemeral: true,
      });
    }

    // Check if command is used in a guild
    if (!interaction.guild) {
      return await interaction.reply({
        content: '❌ This command can only be used in a server.',
        ephemeral: true,
      });
    }

    // Confirm the action
    const confirmEmbed = new EmbedBuilder()
      .setTitle('⚠️ DANGER: Server Nuke Confirmation')
      .setDescription('**WARNING:** This action will permanently delete ALL channels and roles in this server (except @everyone). This cannot be undone!\n\nType `CONFIRM NUKE` in the next message to proceed.')
      .setColor(0xff0000)
      .setFooter({ text: 'Server Schematic Bot • This action is irreversible' });

    await interaction.reply({
      embeds: [confirmEmbed],
      ephemeral: true,
    });

    try {
      // Wait for confirmation
      const filter = (m) => m.author.id === interaction.user.id && m.content.toUpperCase() === 'CONFIRM NUKE';

      const collected = await interaction.channel.awaitMessages({
        filter,
        max: 1,
        time: 30000, // 30 seconds
        errors: ['time']
      });

      const confirmationMessage = collected.first();

      // Delete the confirmation message
      await confirmationMessage.delete().catch(() => {});

      // Proceed with nuke
      await interaction.editReply({
        content: '🔥 Starting server nuke... This may take a while.',
        embeds: [],
      });

      const guild = interaction.guild;

      // Delete all channels except system channel
      const channels = guild.channels.cache.filter(channel => channel.id !== guild.systemChannel?.id);
      let deletedChannels = 0;

      for (const channel of channels.values()) {
        try {
          await channel.delete();
          deletedChannels++;
          await new Promise(resolve => setTimeout(resolve, 1000)); // Rate limit protection
        } catch (error) {
          logger.error(`Failed to delete channel ${channel.name}:`, error);
        }
      }

      // Delete all roles except @everyone and managed roles
      const roles = guild.roles.cache.filter(role => !role.managed && role.id !== guild.id);
      let deletedRoles = 0;

      for (const role of roles.values()) {
        try {
          await role.delete();
          deletedRoles++;
          await new Promise(resolve => setTimeout(resolve, 1000)); // Rate limit protection
        } catch (error) {
          logger.error(`Failed to delete role ${role.name}:`, error);
        }
      }

      const resultEmbed = new EmbedBuilder()
        .setTitle('💥 Server Nuke Complete')
        .setDescription('The server has been successfully nuked.')
        .addFields(
          { name: 'Channels Deleted', value: deletedChannels.toString(), inline: true },
          { name: 'Roles Deleted', value: deletedRoles.toString(), inline: true }
        )
        .setColor(0x00ff00)
        .setTimestamp()
        .setFooter({ text: 'Server Schematic Bot • Nuke operation completed' });

      await interaction.editReply({ embeds: [resultEmbed] });

      logger.info(`Server nuke completed by ${interaction.user.tag} (${interaction.user.id}) in ${guild.name} (${guild.id}): ${deletedChannels} channels, ${deletedRoles} roles deleted`);

    } catch (error) {
      logger.error('Nuke command error:', error);
      await interaction.editReply({
        content: '❌ Nuke operation timed out or failed. The server was not modified.',
        embeds: [],
      });
    }
  },
};
