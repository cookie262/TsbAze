import { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import UIHandler from '../handlers/uiHandler.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import logger from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default {
  data: new SlashCommandBuilder()
    .setName('preview')
    .setDescription('Preview how a template would look when applied (without making changes)')
    .setDefaultMemberPermissions(0x8), // Administrator

  async execute(interaction) {
    try {
      const templates = UIHandler.getAvailableTemplates();

      if (templates.length === 0) {
        return await interaction.reply({
          content: '❌ No templates found. Export a server first using `/template`.',
          ephemeral: true,
        });
      }

      const embed = new EmbedBuilder()
        .setTitle('👀 Template Preview')
        .setDescription('Select a template to preview how it would affect your server.')
        .setColor(0x9b59b6)
        .setFooter({ text: 'This is a preview - no changes will be made' });

      const selectMenu = UIHandler.createTemplateSelectMenu(templates, 'select_preview_template');

      await interaction.reply({
        embeds: [embed],
        components: [selectMenu],
        ephemeral: true,
      });

    } catch (error) {
      logger.error('Preview command error:', error);
      await interaction.reply({
        content: '❌ Failed to load templates.',
        ephemeral: true,
      });
    }
  },
};
