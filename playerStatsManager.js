import fs from 'fs';
import path from 'path';
import logger from '../utils/logger.js';

class PlayerStatsManager {
  constructor() {
    this.playerStats = new Map();
    this.dataFile = path.join(process.cwd(), 'playerStats.json');
    this.loadStats();
  }

  loadStats() {
    try {
      if (fs.existsSync(this.dataFile)) {
        const data = fs.readFileSync(this.dataFile, 'utf8');
        const stats = JSON.parse(data);
        this.playerStats = new Map(Object.entries(stats));
        logger.info(`Loaded stats for ${this.playerStats.size} players`);
      }
    } catch (error) {
      logger.error('Error loading player stats:', error);
    }
  }

  saveStats() {
    try {
      const data = Object.fromEntries(this.playerStats);
      fs.writeFileSync(this.dataFile, JSON.stringify(data, null, 2));
    } catch (error) {
      logger.error('Error saving player stats:', error);
    }
  }

  getPlayerStats(playerId, guildId) {
    const key = `${guildId}-${playerId}`;
    return this.playerStats.get(key) || this.createDefaultStats(playerId, guildId);
  }

  createDefaultStats(playerId, guildId) {
    const key = `${guildId}-${playerId}`;
    const defaultStats = {
      playerId,
      guildId,
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      winRate: 0,
      currentStreak: 0,
      bestStreak: 0,
      totalKills: 0,
      totalDeaths: 0,
      kdRatio: 0,
      favoriteGame: null,
      rank: 'Unranked',
      joinedAt: new Date().toISOString(),
      lastPlayed: null,
      achievements: []
    };

    this.playerStats.set(key, defaultStats);
    this.saveStats();
    return defaultStats;
  }

  updateStats(playerId, guildId, gameResult) {
    const key = `${guildId}-${playerId}`;
    let stats = this.playerStats.get(key);

    if (!stats) {
      stats = this.createDefaultStats(playerId, guildId);
    }

    // Update basic stats
    stats.gamesPlayed += 1;
    stats.lastPlayed = new Date().toISOString();

    if (gameResult.won) {
      stats.wins += 1;
      stats.currentStreak += 1;
      if (stats.currentStreak > stats.bestStreak) {
        stats.bestStreak = stats.currentStreak;
      }
    } else {
      stats.losses += 1;
      stats.currentStreak = 0;
    }

    // Update K/D if provided
    if (gameResult.kills !== undefined) {
      stats.totalKills += gameResult.kills;
    }
    if (gameResult.deaths !== undefined) {
      stats.totalDeaths += gameResult.deaths;
    }

    // Recalculate ratios
    stats.winRate = stats.gamesPlayed > 0 ? (stats.wins / stats.gamesPlayed) * 100 : 0;
    stats.kdRatio = stats.totalDeaths > 0 ? stats.totalKills / stats.totalDeaths : stats.totalKills;

    // Update favorite game
    if (gameResult.game) {
      stats.favoriteGame = gameResult.game;
    }

    // Update rank based on performance
    stats.rank = this.calculateRank(stats);

    // Check for achievements
    this.checkAchievements(stats);

    this.playerStats.set(key, stats);
    this.saveStats();
    return stats;
  }

  calculateRank(stats) {
    const winRate = stats.winRate;
    const gamesPlayed = stats.gamesPlayed;

    if (gamesPlayed < 10) return 'Unranked';
    if (winRate >= 80) return 'Master';
    if (winRate >= 70) return 'Diamond';
    if (winRate >= 60) return 'Platinum';
    if (winRate >= 50) return 'Gold';
    if (winRate >= 40) return 'Silver';
    return 'Bronze';
  }

  checkAchievements(stats) {
    const newAchievements = [];

    if (stats.wins >= 100 && !stats.achievements.includes('Century Club')) {
      newAchievements.push('Century Club');
    }

    if (stats.bestStreak >= 10 && !stats.achievements.includes('Streak Master')) {
      newAchievements.push('Streak Master');
    }

    if (stats.kdRatio >= 2.0 && !stats.achievements.includes('Clutch Master')) {
      newAchievements.push('Clutch Master');
    }

    if (stats.gamesPlayed >= 1000 && !stats.achievements.includes('Veteran')) {
      newAchievements.push('Veteran');
    }

    if (newAchievements.length > 0) {
      stats.achievements.push(...newAchievements);
    }

    return newAchievements;
  }

  getLeaderboard(guildId, sortBy = 'wins', limit = 10) {
    const guildStats = Array.from(this.playerStats.values())
      .filter(stats => stats.guildId === guildId);

    return guildStats
      .sort((a, b) => b[sortBy] - a[sortBy])
      .slice(0, limit);
  }

  getGameStats(guildId, game) {
    const guildStats = Array.from(this.playerStats.values())
      .filter(stats => stats.guildId === guildId && stats.favoriteGame === game);

    const totalGames = guildStats.reduce((sum, stats) => sum + stats.gamesPlayed, 0);
    const totalWins = guildStats.reduce((sum, stats) => sum + stats.wins, 0);

    return {
      game,
      totalPlayers: guildStats.length,
      totalGames,
      totalWins,
      averageWinRate: totalGames > 0 ? (totalWins / totalGames) * 100 : 0
    };
  }
}

export default new PlayerStatsManager();
