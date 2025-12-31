import fs from 'fs';
import path from 'path';
import logger from '../utils/logger.js';

class ScrimManager {
  constructor() {
    this.scrims = new Map();
    this.dataFile = path.join(process.cwd(), 'scrims.json');
    this.loadScrims();
  }

  loadScrims() {
    try {
      if (fs.existsSync(this.dataFile)) {
        const data = fs.readFileSync(this.dataFile, 'utf8');
        const scrims = JSON.parse(data);
        this.scrims = new Map(Object.entries(scrims));
        logger.info(`Loaded ${this.scrims.size} scrims`);
      }
    } catch (error) {
      logger.error('Error loading scrims:', error);
    }
  }

  saveScrims() {
    try {
      const data = Object.fromEntries(this.scrims);
      fs.writeFileSync(this.dataFile, JSON.stringify(data, null, 2));
    } catch (error) {
      logger.error('Error saving scrims:', error);
    }
  }

  scheduleScrim(guildId, game, team1, team2, scheduledTime, description = '', organizerId) {
    const scrim = {
      id: Date.now().toString(),
      guildId,
      game,
      team1,
      team2,
      scheduledTime,
      description,
      organizerId,
      status: 'scheduled', // scheduled, in_progress, completed, cancelled
      players: {
        team1: [],
        team2: []
      },
      result: null,
      createdAt: new Date().toISOString()
    };

    if (!this.scrims.has(guildId)) {
      this.scrims.set(guildId, []);
    }

    this.scrims.get(guildId).push(scrim);
    this.saveScrims();
    return scrim;
  }

  joinScrim(scrimId, guildId, playerId, teamChoice) {
    const guildScrims = this.scrims.get(guildId) || [];
    const scrim = guildScrims.find(s => s.id === scrimId);

    if (!scrim) {
      throw new Error('Scrim not found');
    }

    if (scrim.status !== 'scheduled') {
      throw new Error('Scrim is not open for joining');
    }

    // Check if player is already in a team
    if (scrim.players.team1.some(p => p.id === playerId) ||
        scrim.players.team2.some(p => p.id === playerId)) {
      throw new Error('You are already registered for this scrim');
    }

    // Add player to chosen team
    scrim.players[teamChoice].push({
      id: playerId,
      joinedAt: new Date().toISOString()
    });

    this.saveScrims();
    return scrim;
  }

  cancelScrim(scrimId, guildId, requesterId) {
    const guildScrims = this.scrims.get(guildId) || [];
    const scrim = guildScrims.find(s => s.id === scrimId);

    if (!scrim) {
      throw new Error('Scrim not found');
    }

    if (scrim.organizerId !== requesterId) {
      throw new Error('Only the scrim organizer can cancel it');
    }

    if (scrim.status === 'completed' || scrim.status === 'cancelled') {
      throw new Error('Scrim is already completed or cancelled');
    }

    scrim.status = 'cancelled';
    this.saveScrims();
    return scrim;
  }

  reportResult(scrimId, guildId, result, reporterId) {
    const guildScrims = this.scrims.get(guildId) || [];
    const scrim = guildScrims.find(s => s.id === scrimId);

    if (!scrim) {
      throw new Error('Scrim not found');
    }

    if (scrim.organizerId !== reporterId) {
      throw new Error('Only the scrim organizer can report results');
    }

    if (scrim.status !== 'in_progress' && scrim.status !== 'scheduled') {
      throw new Error('Scrim must be in progress or scheduled to report results');
    }

    scrim.status = 'completed';
    scrim.result = {
      winner: result.winner,
      scoreTeam1: result.scoreTeam1,
      scoreTeam2: result.scoreTeam2,
      reportedAt: new Date().toISOString(),
      reportedBy: reporterId
    };

    this.saveScrims();
    return scrim;
  }

  getScrim(scrimId, guildId) {
    const guildScrims = this.scrims.get(guildId) || [];
    return guildScrims.find(s => s.id === scrimId);
  }

  getUpcomingScrims(guildId) {
    const guildScrims = this.scrims.get(guildId) || [];
    const now = new Date();

    return guildScrims
      .filter(scrim => {
        const scrimTime = new Date(scrim.scheduledTime);
        return scrimTime > now && scrim.status === 'scheduled';
      })
      .sort((a, b) => new Date(a.scheduledTime) - new Date(b.scheduledTime));
  }

  getGuildScrims(guildId) {
    return this.scrims.get(guildId) || [];
  }

  startScrim(scrimId, guildId) {
    const scrim = this.getScrim(scrimId, guildId);
    if (!scrim) return null;

    if (scrim.status !== 'scheduled') return null;

    scrim.status = 'in_progress';
    scrim.startedAt = new Date().toISOString();
    this.saveScrims();
    return scrim;
  }
}

export default new ScrimManager();
