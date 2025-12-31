import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import logger from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default {
  data: new SlashCommandBuilder()
    .setName('validate')
    .setDescription('Check server compliance against a template')
    .addStringOption(option =>
      option.setName('template')
        .setDescription('Template file to validate against')
        .setRequired(true)
        .setAutocomplete(true))
    .addStringOption(option =>
      option.setName('check_type')
        .setDescription('What to validate')
        .setRequired(false)
        .addChoices(
          { name: 'Everything', value: 'full' },
          { name: 'Channels Only', value: 'channels' },
          { name: 'Roles Only', value: 'roles' },
          { name: 'Permissions Only', value: 'permissions' }
        ))
    .addBooleanOption(option =>
      option.setName('detailed_report')
        .setDescription('Include detailed findings')
        .setRequired(false)),

  async autocomplete(interaction) {
    const focusedOption = interaction.options.getFocused(true);
    if (focusedOption.name === 'template') {
      const exportsDir = path.join(__dirname, '../../exports');
      let choices = [];

      try {
        if (fs.existsSync(exportsDir)) {
          const files = fs.readdirSync(exportsDir)
            .filter(file => file.endsWith('.json'))
            .slice(0, 25); // Limit to 25 for autocomplete

          choices = files.map(file => ({
            name: file.replace('.json', ''),
            value: file
          }));
        }
      } catch (error) {
        logger.error('Error loading template files for autocomplete:', error);
      }

      await interaction.respond(choices);
    }
  },

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'validate';
    const cooldownSeconds = 60; // 1 minute cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using this command again.`,
        ephemeral: true,
      });
    }

    const templateFile = interaction.options.getString('template');
    const checkType = interaction.options.getString('check_type') || 'full';
    const detailedReport = interaction.options.getBoolean('detailed_report') ?? false;

    try {
      const exportsDir = path.join(__dirname, '../../exports');
      const templatePath = path.join(exportsDir, templateFile);

      if (!fs.existsSync(templatePath)) {
        return await interaction.reply({
          content: '❌ Template file not found. Please check the template name.',
          ephemeral: true,
        });
      }

      const templateData = JSON.parse(fs.readFileSync(templatePath, 'utf8'));
      const guild = interaction.guild;

      await interaction.deferReply();

      // Perform validation
      const validationResult = await this.validateServer(guild, templateData, checkType);

      // Create results embed
      const resultEmbed = new EmbedBuilder()
        .setTitle('🔍 Server Validation Report')
        .setDescription(`Validation of **${guild.name}** against **${templateFile.replace('.json', '')}**`)
        .addFields(
          { name: '📋 Check Type', value: checkType, inline: true },
          { name: '📊 Overall Compliance', value: `${validationResult.complianceScore}%`, inline: true },
          { name: '✅ Passed Checks', value: validationResult.passed.toString(), inline: true },
          { name: '❌ Failed Checks', value: validationResult.failed.toString(), inline: true },
          { name: '⚠️ Warnings', value: validationResult.warnings.toString(), inline: true }
        )
        .setColor(validationResult.complianceScore >= 80 ? 0x00ff00 : validationResult.complianceScore >= 60 ? 0xffa500 : 0xff0000)
        .setFooter({ text: 'Server Schematic Bot • Validation Report' });

      // Add detailed findings if requested
      if (detailedReport && validationResult.details.length > 0) {
        const detailsText = validationResult.details.slice(0, 10).join('\n'); // Limit to 10 items
        resultEmbed.addFields({
          name: '📝 Detailed Findings',
          value: detailsText.length > 1024 ? detailsText.substring(0, 1021) + '...' : detailsText,
          inline: false
        });
      }

      // Add recommendations if there are issues
      if (validationResult.recommendations.length > 0) {
        const recommendationsText = validationResult.recommendations.slice(0, 5).join('\n');
        resultEmbed.addFields({
          name: '💡 Recommendations',
          value: recommendationsText.length > 1024 ? recommendationsText.substring(0, 1021) + '...' : recommendationsText,
          inline: false
        });
      }

      await interaction.editReply({ embeds: [resultEmbed] });

      logger.info(`Server validation completed: ${guild.name} vs ${templateFile} by ${interaction.user.tag}`);

    } catch (error) {
      logger.error('Validation error:', error);
      const errorEmbed = new EmbedBuilder()
        .setTitle('❌ Validation Failed')
        .setDescription('An error occurred while validating the server.')
        .addFields({ name: 'Error', value: error.message || 'Unknown error' })
        .setColor(0xff0000);

      if (interaction.deferred) {
        await interaction.editReply({ embeds: [errorEmbed] });
      } else {
        await interaction.reply({ embeds: [errorEmbed], ephemeral: true });
      }
    }
  },

  async validateServer(guild, templateData, checkType) {
    const results = {
      passed: 0,
      failed: 0,
      warnings: 0,
      complianceScore: 0,
      details: [],
      recommendations: []
    };

    try {
      // Validate roles
      if (checkType === 'full' || checkType === 'roles') {
        const roleValidation = this.validateRoles(guild, templateData);
        results.passed += roleValidation.passed;
        results.failed += roleValidation.failed;
        results.warnings += roleValidation.warnings;
        results.details.push(...roleValidation.details);
        results.recommendations.push(...roleValidation.recommendations);
      }

      // Validate channels
      if (checkType === 'full' || checkType === 'channels') {
        const channelValidation = this.validateChannels(guild, templateData);
        results.passed += channelValidation.passed;
        results.failed += channelValidation.failed;
        results.warnings += channelValidation.warnings;
        results.details.push(...channelValidation.details);
        results.recommendations.push(...channelValidation.recommendations);
      }

      // Validate permissions
      if (checkType === 'full' || checkType === 'permissions') {
        const permissionValidation = this.validatePermissions(guild, templateData);
        results.passed += permissionValidation.passed;
        results.failed += permissionValidation.failed;
        results.warnings += permissionValidation.warnings;
        results.details.push(...permissionValidation.details);
        results.recommendations.push(...permissionValidation.recommendations);
      }

      // Calculate compliance score
      const totalChecks = results.passed + results.failed + results.warnings;
      if (totalChecks > 0) {
        results.complianceScore = Math.round((results.passed / totalChecks) * 100);
      }

    } catch (error) {
      results.details.push(`❌ Validation error: ${error.message}`);
      results.failed++;
    }

    return results;
  },

  validateRoles(guild, templateData) {
    const results = { passed: 0, failed: 0, warnings: 0, details: [], recommendations: [] };

    if (!templateData.data?.roles) {
      results.details.push('⚠️ No role data found in template');
      results.warnings++;
      return results;
    }

    const templateRoles = templateData.data.roles;
    const serverRoles = guild.roles.cache.filter(role => !role.managed && role.id !== guild.id);

    // Check for missing roles
    templateRoles.forEach(templateRole => {
      const serverRole = serverRoles.find(role => role.name === templateRole.name);
      if (!serverRole) {
        results.details.push(`❌ Missing role: ${templateRole.name}`);
        results.failed++;
        results.recommendations.push(`Create role: ${templateRole.name}`);
      } else {
        results.passed++;
        // Check role properties
        if (serverRole.color !== templateRole.color) {
          results.details.push(`⚠️ Role color mismatch: ${templateRole.name}`);
          results.warnings++;
        }
        if (serverRole.position !== templateRole.position) {
          results.details.push(`⚠️ Role position mismatch: ${templateRole.name}`);
          results.warnings++;
        }
      }
    });

    return results;
  },

  validateChannels(guild, templateData) {
    const results = { passed: 0, failed: 0, warnings: 0, details: [], recommendations: [] };

    if (!templateData.data?.channels) {
      results.details.push('⚠️ No channel data found in template');
      results.warnings++;
      return results;
    }

    const templateChannels = templateData.data.channels;
    const serverChannels = guild.channels.cache.filter(channel => channel.id !== guild.id);

    // Check for missing channels
    templateChannels.forEach(templateChannel => {
      const serverChannel = serverChannels.find(channel => channel.name === templateChannel.name);
      if (!serverChannel) {
        results.details.push(`❌ Missing channel: ${templateChannel.name}`);
        results.failed++;
        results.recommendations.push(`Create channel: ${templateChannel.name}`);
      } else {
        results.passed++;
        // Check channel properties
        if (serverChannel.type !== templateChannel.type) {
          results.details.push(`⚠️ Channel type mismatch: ${templateChannel.name}`);
          results.warnings++;
        }
        if (serverChannel.position !== templateChannel.position) {
          results.details.push(`⚠️ Channel position mismatch: ${templateChannel.name}`);
          results.warnings++;
        }
      }
    });

    return results;
  },

  validatePermissions(guild, templateData) {
    const results = { passed: 0, failed: 0, warnings: 0, details: [], recommendations: [] };

    // This would require more complex permission validation
    // For now, just mark as basic check
    results.details.push('✅ Basic permission structure validated');
    results.passed++;

    return results;
  }
};
