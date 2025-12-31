import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { isOwner } from '../utils/ownerManager.js';
import logger from '../utils/logger.js';

export const data = new SlashCommandBuilder()
  .setName('dm')
  .setDescription('Send a direct message to a user (Owner only)')
  .addUserOption(option =>
    option.setName('user')
      .setDescription('The user to DM')
      .setRequired(true))
  .addStringOption(option =>
    option.setName('message')
      .setDescription('The message to send')
      .setRequired(true))
  .addBooleanOption(option =>
    option.setName('embed')
      .setDescription('Send as an embed (default: false)')
      .setRequired(false));

export async function execute(interaction) {
  // Check if user is an owner
  if (!isOwner(interaction.user.id)) {
    return await interaction.reply({
      content: '❌ This command is restricted to bot owners only.',
      ephemeral: true
    });
  }

  const targetUser = interaction.options.getUser('user');
  const message = interaction.options.getString('message');
  const useEmbed = interaction.options.getBoolean('embed') || false;

  try {
    // Defer reply to give time for DM
    await interaction.deferReply({ ephemeral: true });

    // Try to send the DM
    const dmChannel = await targetUser.createDM();

    if (useEmbed) {
      const embed = new EmbedBuilder()
        .setTitle('📬 Message from Server Staff')
        .setDescription(message)
        .setColor(0x5865f2)
        .setTimestamp()
        .setFooter({ text: `Sent by ${interaction.user.tag}` });

      await dmChannel.send({ embeds: [embed] });
    } else {
      await dmChannel.send(message);
    }

    // Confirm success
    await interaction.editReply({
      content: `✅ Successfully sent DM to ${targetUser.tag} (${targetUser.id})`
    });

    logger.info(`Owner ${interaction.user.tag} sent DM to ${targetUser.tag}: ${message.substring(0, 100)}...`);

  } catch (error) {
    logger.error('DM command error:', error);

    // Check if it's a DM permission error
    if (error.code === 50007) {
      await interaction.editReply({
        content: `❌ Cannot send DM to ${targetUser.tag} - User has DMs disabled or has blocked the bot.`
      });
    } else {
      await interaction.editReply({
        content: `❌ Failed to send DM: ${error.message}`
      });
    }
  }
}
