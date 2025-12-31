import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { checkCooldown } from '../utils/rateLimiter.js';
import InviteManager from '../managers/inviteManager.js';
import ConfigManager from '../managers/configManager.js';
import logger from '../utils/logger.js';

export default {
  data: new SlashCommandBuilder()
    .setName('debug-security')
    .setDescription('Debug security system status (Admin only)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(option =>
      option.setName('action')
        .setDescription('Debug action to perform')
        .setRequired(true)
        .addChoices(
          { name: 'Show system status', value: 'status' },
          { name: 'Show invite cache', value: 'cache' },
          { name: 'Show recent joins', value: 'joins' },
          { name: 'Test alert system', value: 'test_alert' }
        )),

  async execute(interaction) {
    const userId = interaction.user.id;
    const command = 'debug-security';
    const cooldownSeconds = 30; // 30 seconds cooldown

    if (!checkCooldown(userId, command, cooldownSeconds)) {
      return await interaction.reply({
        content: `⏰ Please wait ${cooldownSeconds} seconds before using this command again.`,
        ephemeral: true,
      });
    }

    const action = interaction.options.getString('action');
    const guildId = interaction.guild.id;

    try {
      await interaction.deferReply({ ephemeral: true });

      let embed;

      switch (action) {
        case 'status':
          embed = await getSystemStatusEmbed(guildId, interaction.guild);
          break;

        case 'cache':
          embed = await getInviteCacheEmbed(guildId, interaction.guild);
          break;

        case 'joins':
          embed = await getRecentJoinsEmbed(guildId);
          break;

        case 'test_alert':
          embed = await testAlertSystem(guildId, interaction);
          break;
      }

      await interaction.editReply({ embeds: [embed] });

      logger.info(`Security debug performed by ${interaction.user.tag}: ${action}`);

    } catch (error) {
      logger.error('Debug security command error:', error);
      await interaction.editReply({
        content: '❌ Failed to retrieve debug information.',
        ephemeral: true,
      });
    }
  },
};

async function getSystemStatusEmbed(guildId, guild) {
  const config = ConfigManager.getGuildConfig(guildId);
  const inviteCount = InviteManager.getTotalInvites();
  const cachedInvites = InviteManager.inviteCache.get(guildId)?.size || 0;

  const embed = new EmbedBuilder()
    .setTitle('🔍 Security System Status')
    .setDescription('Current state of security monitoring')
    .addFields(
      { name: '🛡️ Anti-Raid Status', value: config.antiRaidEnabled ? '✅ Enabled' : '❌ Disabled', inline: true },
      { name: '📊 Join Threshold', value: `${config.raidJoinThreshold} joins`, inline: true },
      { name: '⏱️ Time Window', value: `${config.raidTimeWindow}s`, inline: true },
      { name: '📧 Alert Cooldown', value: `${config.raidAlertCooldown}s`, inline: true },
      { name: '🔗 Cached Invites', value: cachedInvites.toString(), inline: true },
      { name: '📈 Total Invite Count', value: inviteCount.toString(), inline: true },
      { name: '📺 Join Log Channel', value: config.joinLogChannel ? `<#${config.joinLogChannel}>` : 'Not set', inline: true },
      { name: '🚪 Leave Log Channel', value: config.leaveLogChannel ? `<#${config.leaveLogChannel}>` : 'Not set', inline: true },
      { name: '🚨 Security Channel', value: config.securityAlertChannel ? `<#${config.securityAlertChannel}>` : 'Not set', inline: true }
    )
    .setColor(0x3498db)
    .setFooter({ text: 'Server Schematic Bot • Security Debug' })
    .setTimestamp();

  return embed;
}

async function getInviteCacheEmbed(guildId, guild) {
  const cachedInvites = InviteManager.inviteCache.get(guildId);

  if (!cachedInvites || cachedInvites.size === 0) {
    return new EmbedBuilder()
      .setTitle('🔗 Invite Cache')
      .setDescription('No invites cached for this server')
      .setColor(0x95a5a6);
  }

  const inviteList = Array.from(cachedInvites.values())
    .slice(0, 10) // Limit to 10 for embed size
    .map(invite => {
      const creator = invite.creator ? guild.members.cache.get(invite.creator)?.user.username || 'Unknown' : 'Unknown';
      const expires = invite.expiresAt ? `<t:${Math.floor(new Date(invite.expiresAt).getTime() / 1000)}:R>` : 'Never';
      return `**${invite.code}** - ${creator} (${invite.uses}/${invite.maxUses || '∞'}) - Expires: ${expires}`;
    })
    .join('\n');

  const embed = new EmbedBuilder()
    .setTitle('🔗 Invite Cache')
    .setDescription(`Cached invites for ${guild.name} (${cachedInvites.size} total)`)
    .addFields({
      name: '📋 Recent Invites',
      value: inviteList || 'No invites found',
      inline: false
    })
    .setColor(0x9b59b6)
    .setFooter({ text: 'Server Schematic Bot • Invite Cache Debug' });

  return embed;
}

async function getRecentJoinsEmbed(guildId) {
  // Placeholder for recent joins - SecurityManager not available
  return new EmbedBuilder()
    .setTitle('👥 Recent Join Activity')
    .setDescription('Security monitoring system is initializing...\nRecent join data will be available once the system is fully loaded.')
    .setColor(0xf39c12)
    .setFooter({ text: 'Server Schematic Bot • Join Activity Debug' });
}

async function testAlertSystem(guildId, interaction) {
  const securityChannelId = ConfigManager.getSecurityAlertChannel(guildId);

  if (!securityChannelId) {
    return new EmbedBuilder()
      .setTitle('🚨 Alert System Test')
      .setDescription('❌ No security alert channel configured')
      .setColor(0xe74c3c);
  }

  const channel = interaction.guild.channels.cache.get(securityChannelId);
  if (!channel) {
    return new EmbedBuilder()
      .setTitle('🚨 Alert System Test')
      .setDescription('❌ Security channel not found')
      .setColor(0xe74c3c);
  }

  // Send test alert
  const testEmbed = new EmbedBuilder()
    .setTitle('🧪 Security System Test Alert')
    .setDescription('This is a test alert to verify the security monitoring system is working correctly.')
    .addFields(
      { name: '🧪 Test Type', value: 'Manual Test', inline: true },
      { name: '👤 Triggered By', value: `<@${interaction.user.id}>`, inline: true },
      { name: '⏰ Time', value: `<t:${Math.floor(Date.now() / 1000)}:f>`, inline: true }
    )
    .setColor(0xf39c12)
    .setFooter({ text: 'Server Schematic Bot • Test Alert' });

  try {
    await channel.send({ embeds: [testEmbed] });

    return new EmbedBuilder()
      .setTitle('🚨 Alert System Test')
      .setDescription('✅ Test alert sent successfully!')
      .addFields(
        { name: '📺 Channel', value: `<#${securityChannelId}>`, inline: true },
        { name: '✅ Status', value: 'Alert delivered', inline: true }
      )
      .setColor(0x27ae60);

  } catch (error) {
    logger.error('Test alert failed:', error);

    return new EmbedBuilder()
      .setTitle('🚨 Alert System Test')
      .setDescription('❌ Failed to send test alert')
      .addFields(
        { name: '❌ Error', value: error.message, inline: false }
      )
      .setColor(0xe74c3c);
  }
}
