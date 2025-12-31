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
    .setName('removeowner')
    .setDescription('Remove a bot owner (owners only)')
    .addUserOption(option =>
      option.setName('user')
        .setDescription('The user to remove as an owner')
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
    const botOwnerId = interaction.client.application.owner?.id;
    const isBotOwner = interaction.user.id === botOwnerId;

    if (!isBotOwner) {
      return await interaction.reply({
        content: '❌ You do not have permission to use this command.',
        ephemeral: true,
      });
    }

    const userToRemove = interaction.options.getUser('user');

    if (!ownersData.owners.includes(userToRemove.id)) {
      return await interaction.reply({
        content: '❌ This user is not an owner.',
        ephemeral: true,
      });
    }

    if (ownersData.owners.length <= 1) {
      return await interaction.reply({
        content: '❌ Cannot remove the last owner. Add another owner first.',
        ephemeral: true,
      });
    }

    // Remove the owner
    ownersData.owners = ownersData.owners.filter(id => id !== userToRemove.id);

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
      .setTitle('✅ Owner Removed')
      .setDescription(`Successfully removed ${userToRemove.tag} as a bot owner.`)
      .setColor(0xff0000)
      .setTimestamp();

    await interaction.reply({
      embeds: [embed],
      ephemeral: true,
    });

    logger.info(`Owner removed: ${userToRemove.tag} (${userToRemove.id}) by ${interaction.user.tag} (${interaction.user.id})`);
  },
};
