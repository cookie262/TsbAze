import fs from 'fs';
import path from 'path';
import logger from '../utils/logger.js';

class TournamentManager {
  constructor() {
    this.tournaments = new Map();
    this.dataFile = path.join(process.cwd(), 'tournaments.json');
    this.loadTournaments();
  }

  loadTournaments() {
    try {
      if (fs.existsSync(this.dataFile)) {
        const data = fs.readFileSync(this.dataFile, 'utf8');
        const tournaments = JSON.parse(data);
        this.tournaments = new Map(Object.entries(tournaments));
        logger.info(`Loaded ${this.tournaments.size} tournaments`);
      }
    } catch (error) {
      logger.error('Error loading tournaments:', error);
    }
  }

  saveTournaments() {
    try {
      const data = Object.fromEntries(this.tournaments);
      fs.writeFileSync(this.dataFile, JSON.stringify(data, null, 2));
    } catch (error) {
      logger.error('Error saving tournaments:', error);
    }
  }

  createTournament(guildId, name, game, maxPlayers, prizePool = 0) {
    const tournament = {
      id: Date.now().toString(),
      guildId,
      name,
      game,
      maxPlayers,
      prizePool,
      status: 'open', // open, in_progress, completed
      players: [],
      brackets: [],
      createdAt: new Date().toISOString(),
      startTime: null,
      endTime: null
    };

    if (!this.tournaments.has(guildId)) {
      this.tournaments.set(guildId, []);
    }

    this.tournaments.get(guildId).push(tournament);
    this.saveTournaments();
    return tournament;
  }

  registerPlayer(tournamentId, guildId, playerId, playerName) {
    const guildTournaments = this.tournaments.get(guildId) || [];
    const tournament = guildTournaments.find(t => t.id === tournamentId);

    if (!tournament) {
      throw new Error('Tournament not found');
    }

    if (tournament.status !== 'open') {
      throw new Error('Tournament is not open for registration');
    }

    if (tournament.players.length >= tournament.maxPlayers) {
      throw new Error('Tournament is full');
    }

    if (tournament.players.some(p => p.id === playerId)) {
      throw new Error('Player already registered');
    }

    tournament.players.push({
      id: playerId,
      name: playerName,
      registeredAt: new Date().toISOString(),
      status: 'registered'
    });

    this.saveTournaments();
    return tournament;
  }

  startTournament(tournamentId, guildId) {
    const guildTournaments = this.tournaments.get(guildId) || [];
    const tournament = guildTournaments.find(t => t.id === tournamentId);

    if (!tournament) {
      throw new Error('Tournament not found');
    }

    if (tournament.players.length < 2) {
      throw new Error('Need at least 2 players to start tournament');
    }

    tournament.status = 'in_progress';
    tournament.startTime = new Date().toISOString();
    tournament.brackets = this.generateBrackets(tournament.players);

    this.saveTournaments();
    return tournament;
  }

  generateBrackets(players) {
    // Simple single-elimination bracket generation
    const shuffled = [...players].sort(() => Math.random() - 0.5);
    const brackets = [];

    // Round 1
    for (let i = 0; i < shuffled.length; i += 2) {
      if (i + 1 < shuffled.length) {
        brackets.push({
          round: 1,
          match: Math.floor(i / 2) + 1,
          player1: shuffled[i],
          player2: shuffled[i + 1],
          winner: null,
          status: 'pending'
        });
      } else {
        // Bye for odd number of players
        brackets.push({
          round: 1,
          match: Math.floor(i / 2) + 1,
          player1: shuffled[i],
          player2: null,
          winner: shuffled[i],
          status: 'completed'
        });
      }
    }

    return brackets;
  }

  getTournament(tournamentId, guildId) {
    const guildTournaments = this.tournaments.get(guildId) || [];
    return guildTournaments.find(t => t.id === tournamentId);
  }

  getGuildTournaments(guildId) {
    return this.tournaments.get(guildId) || [];
  }

  updateMatchResult(tournamentId, guildId, round, match, winnerId) {
    const tournament = this.getTournament(tournamentId, guildId);
    if (!tournament) return null;

    const matchData = tournament.brackets.find(m => m.round === round && m.match === match);
    if (!matchData) return null;

    matchData.winner = winnerId;
    matchData.status = 'completed';

    this.saveTournaments();
    return tournament;
  }
}

export default new TournamentManager();
