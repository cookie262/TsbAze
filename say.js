import { SlashCommandBuilder } from 'discord.js';
import { isOwner } from '../utils/ownerManager.js';
import logger from '../utils/logger.js';

export const data = new SlashCommandBuilder()
  .setName('say')
  .setDescription('Make the bot say something (Owner only)')
  .addStringOption(option =>
    option.setName('message')
      .setDescription('The message to send')
      .setRequired(true))
  .addChannelOption(option =>
    option.setName('channel')
      .setDescription('Channel to send the message in (default: current channel)')
      .setRequired(false))
  .addStringOption(option =>
    option.setName('reply_to')
      .setDescription('Message ID to reply to')
      .setRequired(false))
  .addUserOption(option =>
    option.setName('mention')
      .setDescription('User to mention at the beginning')
      .setRequired(false));

export async function execute(interaction) {
  // Check if user is an owner
  if (!isOwner(interaction.user.id)) {
    return await interaction.reply({
      content: '❌ This command is restricted to bot owners only.',
      ephemeral: true
    });
  }

  const message = interaction.options.getString('message');
  const targetChannel = interaction.options.getChannel('channel') || interaction.channel;
  const replyToId = interaction.options.getString('reply_to');
  const mentionUser = interaction.options.getUser('mention');

  try {
    // Defer reply to give time for message sending
    await interaction.deferReply({ ephemeral: true });

    // Check if bot can send messages in the target channel
    if (!targetChannel.permissionsFor(interaction.guild.members.me).has('SendMessages')) {
      return await interaction.editReply({
        content: `❌ I don't have permission to send messages in ${targetChannel}.`
      });
    }

    // Prepare the message content
    let content = message;
    if (mentionUser) {
      content = `${mentionUser} ${message}`;
    }

    // Find the message to reply to if specified
    let replyMessage = null;
    if (replyToId) {
      try {
        replyMessage = await targetChannel.messages.fetch(replyToId);
      } catch (error) {
        return await interaction.editReply({
          content: `❌ Could not find message with ID \`${replyToId}\` in ${targetChannel}.`
        });
      }
    }

    // Send the message
    const sentMessage = replyMessage
      ? await replyMessage.reply(content)
      : await targetChannel.send(content);

    // Confirm success
    let confirmation = `✅ Message sent successfully in ${targetChannel}`;
    if (replyMessage) {
      confirmation += ` (replying to message from ${replyMessage.author.tag})`;
    }
    if (mentionUser) {
      confirmation += ` (mentioning ${mentionUser.tag})`;
    }

    await interaction.editReply({ content: confirmation });

    logger.info(`Owner ${interaction.user.tag} made bot say: "${message}" in ${targetChannel.name} (${targetChannel.id})`);

  } catch (error) {
    logger.error('Say command error:', error);
    await interaction.editReply({
      content: `❌ Failed to send message: ${error.message}`
    });
  }
}
