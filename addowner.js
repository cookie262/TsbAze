import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getOwners, isOwner } from '../utils/ownerManager.js';
import logger from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ownersFilePath = path.join(__dirname, '../../owners.json');

export default {
  data: new SlashCommandBuilder()
    .setName('addowner')
    .setDescription('Add a bot owner (owners only)')
    .addUserOption(option =>
      option.setName('user')
        .setDescription('The user to add as an owner')
        .setRequired(true)),

  async execute(interaction) {
    // Check if the user is an existing owner
    let ownersData;
    try {
      ownersData = JSON.parse(fs.readFileSync(ownersFilePath, 'utf8'));
    } catch (error) {
      logger.error('Error reading owners.json:', error);
      return await interaction.reply({
        content: '❌ Error reading owners file.',
        ephemeral: true,
      });
    }

    // Allow only if user is the bot owner
    let botOwnerId;
    try {
      const application = await interaction.client.application.fetch();
      botOwnerId = application.owner?.id;
    } catch (error) {
      logger.error('Error fetching application owner:', error);
      return await interaction.reply({
        content: '❌ Error checking permissions.',
        ephemeral: true,
      });
    }
    const isBotOwner = interaction.user.id === botOwnerId;

    if (!isBotOwner) {
      return await interaction.reply({
        content: '❌ You do not have permission to use this command.',
        ephemeral: true,
      });
    }

    const userToAdd = interaction.options.getUser('user');

    if (ownersData.owners.includes(userToAdd.id)) {
      return await interaction.reply({
        content: '❌ This user is already an owner.',
        ephemeral: true,
      });
    }

    // Add the owner
    ownersData.owners.push(userToAdd.id);

    try {
      fs.writeFileSync(ownersFilePath, JSON.stringify(ownersData, null, 2));
    } catch (error) {
      logger.error('Error writing to owners.json:', error);
      return await interaction.reply({
        content: '❌ Error saving owners file.',
        ephemeral: true,
      });
    }

    const embed = new EmbedBuilder()
      .setTitle('✅ Owner Added')
      .setDescription(`Successfully added ${userToAdd.tag} as a bot owner.`)
      .setColor(0x00ff00)
      .setTimestamp();

    await interaction.reply({
      embeds: [embed],
      ephemeral: true,
    });

    logger.info(`Owner added: ${userToAdd.tag} (${userToAdd.id}) by ${interaction.user.tag} (${interaction.user.id})`);
  },
};
