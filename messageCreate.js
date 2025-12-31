import { Events, EmbedBuilder } from 'discord.js';
import AIService from '../utils/aiService.js';
import BlacklistManager from '../managers/blacklistManager.js';
import ConfigManager from '../managers/configManager.js';
import HistoryManager from '../managers/historyManager.js';
import WarningManager from '../managers/warningManager.js';
import BlacklistRoleManager from '../managers/blacklistRoleManager.js';
import logger from '../utils/logger.js';

export default {
  name: Events.MessageCreate,
  async execute(message) {
    // Ignore messages from bots
    if (message.author.bot) return;

    // Check for blacklisted words first (auto-moderation)
    if (message.guild) {
      const violation = BlacklistManager.checkMessage(message);
      if (violation) {
        try {
          // Issue auto-warn using WarningManager
          const warnResult = WarningManager.addWarning(
            message.guild.id,
            message.author.id,
            'blacklist',
            `Auto-moderation: Blacklisted word(s) detected - ${violation.matchedWords.join(', ')}`,
            null, // Auto-moderation
            violation.severity
          );

          logger.info(`Auto-warn issued: ${message.author.username} (${message.author.id}) in guild ${message.guild.id} for blacklisted words: ${violation.matchedWords.join(', ')}. Count: ${warnResult.count}`);

          // Check if user should be auto-blacklisted
          if (WarningManager.shouldAutoBlacklist(message.guild.id, message.author.id)) {
            await WarningManager.enforceAutoBlacklist(message.guild.id, message.author.id, message.client);
          }

          // Optionally delete the message
          if (violation.shouldDelete) {
            try {
              await message.delete();
              logger.info(`Deleted message containing blacklisted words from ${message.author.username} in ${message.guild.name}`);
            } catch (deleteError) {
              logger.warn(`Could not delete message: ${deleteError.message}`);
            }
          }

          // Send DM to user about the warning
          try {
            const dmEmbed = new EmbedBuilder()
              .setTitle('⚠️ Auto-Moderation Warning')
              .setDescription(`Your message in **${message.guild.name}** contained blacklisted content and has been flagged.`)
              .addFields(
                { name: 'Detected Words', value: violation.matchedWords.map(word => `\`${word}\``).join(', '), inline: false },
                { name: 'Reason', value: 'Violation of server blacklist rules', inline: false },
                { name: 'Severity', value: violation.severity.charAt(0).toUpperCase() + violation.severity.slice(1), inline: true },
                { name: 'Warning Count', value: `${warnResult.count}/5`, inline: true }
              )
              .setColor(violation.severity === 'high' ? 0xe74c3c : violation.severity === 'medium' ? 0xf39c12 : 0xe67e22)
              .setTimestamp();

            await message.author.send({ embeds: [dmEmbed] });
          } catch (dmError) {
            logger.warn(`Could not send auto-warn DM to ${message.author.username}: ${dmError.message}`);
          }

          // Log to security channel if configured
          const securityChannelId = ConfigManager.getSecurityAlertChannel(message.guild.id);
          if (securityChannelId) {
            const securityChannel = message.guild.channels.cache.get(securityChannelId);
            if (securityChannel) {
              const logEmbed = new EmbedBuilder()
                .setTitle('🚨 Auto-Moderation Alert')
                .addFields(
                  { name: 'User', value: `${message.author.username} (${message.author.id})`, inline: true },
                  { name: 'Channel', value: `<#${message.channel.id}>`, inline: true },
                  { name: 'Detected Words', value: violation.matchedWords.map(word => `\`${word}\``).join(', '), inline: false },
                  { name: 'Action', value: violation.shouldDelete ? 'Message deleted + Warning issued' : 'Warning issued', inline: true },
                  { name: 'Warning Count', value: `${warnResult.count}/5`, inline: true },
                  { name: 'Severity', value: violation.severity.charAt(0).toUpperCase() + violation.severity.slice(1), inline: true }
                )
                .setColor(violation.severity === 'high' ? 0xe74c3c : violation.severity === 'medium' ? 0xf39c12 : 0xe67e22)
                .setTimestamp();

              await securityChannel.send({ embeds: [logEmbed] }).catch(() => {});
            }
          }

          // Don't process further for this message
          return;
        } catch (error) {
          logger.error('Auto-moderation error:', error);
        }
      }
    }

    // Check if this is a task for the AI service
    if (AIService.shouldHandleMessage(message)) {
      try {
        const task = AIService.extractTask(message);
        const response = await AIService.processTask(message, task);

        // Send the AI response
        await message.reply(response);
        logger.info(`AI responded to ${message.author.tag}: ${response.substring(0, 100)}...`);
      } catch (error) {
        logger.error('AI Service error in message handler:', error);
        await message.reply('❌ Sorry, I encountered an error while processing your request.');
      }
      return;
    }

    // Add any other message handling logic here
    // For now, just log the message
    logger.info(`Message from ${message.author.tag} in ${message.guild?.name || 'DM'}: ${message.content}`);
  },
};
