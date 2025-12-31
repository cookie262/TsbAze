import fs from 'fs';
import path from 'path';
import logger from '../utils/logger.js';

class InviteManager {
  constructor() {
    this.inviteCache = new Map(); // guildId -> Map(code -> inviteData)
    this.inviteCounts = new Map(); // userId -> count
    this.dataFile = path.join(process.cwd(), 'invite-data.json');
    this.loadInviteData();
  }

  loadInviteData() {
    try {
      if (fs.existsSync(this.dataFile)) {
        const data = fs.readFileSync(this.dataFile, 'utf8');
        const parsed = JSON.parse(data);
        this.inviteCounts = new Map(Object.entries(parsed.inviteCounts || {}));
        logger.info(`Loaded invite data for ${this.inviteCounts.size} users`);
      }
    } catch (error) {
      logger.error('Error loading invite data:', error);
    }
  }

  saveInviteData() {
    try {
      const data = {
        inviteCounts: Object.fromEntries(this.inviteCounts),
        lastUpdated: new Date().toISOString()
      };
      fs.writeFileSync(this.dataFile, JSON.stringify(data, null, 2));
    } catch (error) {
      logger.error('Error saving invite data:', error);
    }
  }

  async cacheGuildInvites(guild) {
    try {
      const invites = await guild.invites.fetch();
      const inviteMap = new Map();

      invites.forEach(invite => {
        inviteMap.set(invite.code, {
          code: invite.code,
          creator: invite.inviter?.id || null,
          uses: invite.uses || 0,
          maxUses: invite.maxUses || null,
          expiresAt: invite.expiresAt?.toISOString() || null,
          createdAt: invite.createdAt?.toISOString() || null,
          channelId: invite.channel?.id || null,
          temporary: invite.temporary || false
        });
      });

      this.inviteCache.set(guild.id, inviteMap);
      logger.info(`Cached ${inviteMap.size} invites for guild ${guild.id}`);
    } catch (error) {
      logger.error(`Error caching invites for guild ${guild.id}:`, error);
    }
  }

  updateInviteCache(guildId, invite) {
    if (!this.inviteCache.has(guildId)) {
      this.inviteCache.set(guildId, new Map());
    }

    const guildCache = this.inviteCache.get(guildId);
    guildCache.set(invite.code, {
      code: invite.code,
      creator: invite.inviter?.id || null,
      uses: invite.uses || 0,
      maxUses: invite.maxUses || null,
      expiresAt: invite.expiresAt?.toISOString() || null,
      createdAt: invite.createdAt?.toISOString() || null,
      channelId: invite.channel?.id || null,
      temporary: invite.temporary || false
    });
  }

  removeInviteFromCache(guildId, inviteCode) {
    const guildCache = this.inviteCache.get(guildId);
    if (guildCache) {
      guildCache.delete(inviteCode);
    }
  }

  async resolveInviteUsage(guild, member) {
    try {
      // Get current invites after join
      const currentInvites = await guild.invites.fetch();
      const cachedInvites = this.inviteCache.get(guild.id) || new Map();

      // Find which invite was used
      let usedInvite = null;
      let usedCode = null;

      for (const [code, currentInvite] of currentInvites) {
        const cachedInvite = cachedInvites.get(code);

        if (cachedInvite) {
          // Check if uses increased
          if (currentInvite.uses > cachedInvite.uses) {
            usedInvite = {
              code: currentInvite.code,
              creator: currentInvite.inviter?.id || null,
              usesBefore: cachedInvite.uses,
              usesAfter: currentInvite.uses,
              maxUses: currentInvite.maxUses,
              expiresAt: currentInvite.expiresAt,
              channelId: currentInvite.channel?.id,
              temporary: currentInvite.temporary
            };
            usedCode = code;
            break;
          }
        } else {
          // New invite that wasn't cached - could be the one used
          if (currentInvite.uses > 0) {
            usedInvite = {
              code: currentInvite.code,
              creator: currentInvite.inviter?.id || null,
              usesBefore: 0,
              usesAfter: currentInvite.uses,
              maxUses: currentInvite.maxUses,
              expiresAt: currentInvite.expiresAt,
              channelId: currentInvite.channel?.id,
              temporary: currentInvite.temporary
            };
            usedCode = code;
            break;
          }
        }
      }

      // Update cache with current state
      this.cacheGuildInvites(guild);

      // If we found a used invite, increment the creator's count
      if (usedInvite && usedInvite.creator) {
        this.incrementInviteCount(usedInvite.creator);
      }

      return {
        usedInvite,
        fallbackReason: usedInvite ? null : 'Could not determine which invite was used'
      };

    } catch (error) {
      logger.error('Error resolving invite usage:', error);
      return {
        usedInvite: null,
        fallbackReason: 'Error occurred while checking invites'
      };
    }
  }

  incrementInviteCount(userId) {
    const current = this.inviteCounts.get(userId) || 0;
    this.inviteCounts.set(userId, current + 1);
    this.saveInviteData();
  }

  getInviteCount(userId) {
    return this.inviteCounts.get(userId) || 0;
  }

  getInviteLeaderboard(guild, limit = 10) {
    const leaderboard = [];

    for (const [userId, count] of this.inviteCounts) {
      // Only include users who are still in the guild
      const member = guild.members.cache.get(userId);
      if (member) {
        leaderboard.push({
          userId,
          username: member.user.username,
          count
        });
      }
    }

    return leaderboard
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  }

  resetInvites(userId = null) {
    if (userId) {
      this.inviteCounts.delete(userId);
    } else {
      this.inviteCounts.clear();
    }
    this.saveInviteData();
  }

  getTotalInvites() {
    let total = 0;
    for (const count of this.inviteCounts.values()) {
      total += count;
    }
    return total;
  }
}

export default new InviteManager();
