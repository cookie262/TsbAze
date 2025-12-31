import fs from 'fs';
import path from 'path';
import logger from '../utils/logger.js';

class SoundboardManager {
  constructor() {
    this.soundboards = new Map();
    this.activeEffects = new Map(); // guildId -> active effects
    this.dataFile = path.join(process.cwd(), 'soundboards.json');
    this.loadSoundboards();
  }

  loadSoundboards() {
    try {
      if (fs.existsSync(this.dataFile)) {
        const data = fs.readFileSync(this.dataFile, 'utf8');
        const soundboards = JSON.parse(data);
        this.soundboards = new Map(Object.entries(soundboards));
        logger.info(`Loaded ${this.soundboards.size} soundboards`);
      }
    } catch (error) {
      logger.error('Error loading soundboards:', error);
    }
  }

  saveSoundboards() {
    try {
      const data = Object.fromEntries(this.soundboards);
      fs.writeFileSync(this.dataFile, JSON.stringify(data, null, 2));
    } catch (error) {
      logger.error('Error saving soundboards:', error);
    }
  }

  createSoundboard(guildId, name, description = '', creatorId, isPublic = true) {
    const soundboard = {
      id: Date.now().toString(),
      guildId,
      name,
      description,
      creatorId,
      isPublic,
      sounds: [],
      createdAt: new Date().toISOString(),
      totalPlays: 0
    };

    if (!this.soundboards.has(guildId)) {
      this.soundboards.set(guildId, []);
    }

    this.soundboards.get(guildId).push(soundboard);
    this.saveSoundboards();
    return soundboard;
  }

  addSound(soundboardId, guildId, name, url, duration, category = 'general', addedBy) {
    const soundboards = this.soundboards.get(guildId) || [];
    const soundboard = soundboards.find(sb => sb.id === soundboardId);

    if (!soundboard) {
      throw new Error('Soundboard not found');
    }

    const sound = {
      id: Date.now().toString(),
      name,
      url,
      duration,
      category,
      addedBy,
      addedAt: new Date().toISOString(),
      playCount: 0,
      lastPlayed: null
    };

    soundboard.sounds.push(sound);
    this.saveSoundboards();
    return sound;
  }

  getSoundboard(soundboardId, guildId) {
    const soundboards = this.soundboards.get(guildId) || [];
    return soundboards.find(sb => sb.id === soundboardId);
  }

  getGuildSoundboards(guildId, includePrivate = false, userId = null) {
    const soundboards = this.soundboards.get(guildId) || [];
    return soundboards.filter(sb => sb.isPublic || includePrivate || sb.creatorId === userId);
  }

  playSound(soundId, soundboardId, guildId, playedBy) {
    const soundboard = this.getSoundboard(soundboardId, guildId);
    if (!soundboard) {
      throw new Error('Soundboard not found');
    }

    const sound = soundboard.sounds.find(s => s.id === soundId);
    if (!sound) {
      throw new Error('Sound not found');
    }

    // Update play statistics
    sound.playCount += 1;
    sound.lastPlayed = new Date().toISOString();
    soundboard.totalPlays += 1;

    // Add to active effects
    if (!this.activeEffects.has(guildId)) {
      this.activeEffects.set(guildId, []);
    }

    const activeEffect = {
      id: Date.now().toString(),
      soundId,
      soundboardId,
      playedBy,
      startedAt: new Date().toISOString(),
      duration: sound.duration
    };

    this.activeEffects.get(guildId).push(activeEffect);
    this.saveSoundboards();

    // Auto-remove after duration
    setTimeout(() => {
      this.removeActiveEffect(guildId, activeEffect.id);
    }, sound.duration * 1000);

    return { sound, activeEffect };
  }

  removeActiveEffect(guildId, effectId) {
    const effects = this.activeEffects.get(guildId) || [];
    const index = effects.findIndex(e => e.id === effectId);
    if (index !== -1) {
      effects.splice(index, 1);
      if (effects.length === 0) {
        this.activeEffects.delete(guildId);
      }
    }
  }

  getActiveEffects(guildId) {
    return this.activeEffects.get(guildId) || [];
  }

  stopAllEffects(guildId) {
    const effects = this.activeEffects.get(guildId) || [];
    effects.forEach(effect => {
      // In a real implementation, this would stop the audio playback
      logger.info(`Stopping effect ${effect.id} in guild ${guildId}`);
    });
    this.activeEffects.delete(guildId);
  }

  // Voice effects
  applyVoiceEffect(userId, guildId, effectType, appliedBy, duration = 30) {
    const effect = {
      id: Date.now().toString(),
      userId,
      effectType,
      appliedBy,
      appliedAt: new Date().toISOString(),
      duration,
      expiresAt: new Date(Date.now() + duration * 1000).toISOString()
    };

    if (!this.activeEffects.has(guildId)) {
      this.activeEffects.set(guildId, []);
    }

    this.activeEffects.get(guildId).push(effect);

    // Auto-remove after duration
    setTimeout(() => {
      this.removeVoiceEffect(guildId, effect.id);
    }, duration * 1000);

    return effect;
  }

  removeVoiceEffect(guildId, effectId) {
    const effects = this.activeEffects.get(guildId) || [];
    const index = effects.findIndex(e => e.id === effectId);
    if (index !== -1) {
      effects.splice(index, 1);
    }
  }

  getUserVoiceEffects(userId, guildId) {
    const effects = this.activeEffects.get(guildId) || [];
    return effects.filter(e => e.userId === userId && e.effectType);
  }

  // Karaoke features
  startKaraokeSession(guildId, channelId, hostId) {
    const session = {
      id: Date.now().toString(),
      guildId,
      channelId,
      hostId,
      startedAt: new Date().toISOString(),
      participants: [],
      currentSong: null,
      queue: [],
      isActive: true
    };

    if (!this.activeEffects.has(guildId)) {
      this.activeEffects.set(guildId, []);
    }

    this.activeEffects.get(guildId).push(session);
    return session;
  }

  joinKaraoke(sessionId, guildId, userId, username) {
    const effects = this.activeEffects.get(guildId) || [];
    const session = effects.find(e => e.id === sessionId && e.isActive);

    if (!session) {
      throw new Error('Karaoke session not found');
    }

    if (!session.participants.some(p => p.id === userId)) {
      session.participants.push({
        id: userId,
        username,
        joinedAt: new Date().toISOString(),
        songsSung: 0
      });
    }

    return session;
  }

  addToKaraokeQueue(sessionId, guildId, songTitle, singerId, singerName) {
    const effects = this.activeEffects.get(guildId) || [];
    const session = effects.find(e => e.id === sessionId && e.isActive);

    if (!session) {
      throw new Error('Karaoke session not found');
    }

    const queueItem = {
      id: Date.now().toString(),
      songTitle,
      singerId,
      singerName,
      addedAt: new Date().toISOString(),
      position: session.queue.length + 1
    };

    session.queue.push(queueItem);
    return queueItem;
  }

  getKaraokeQueue(sessionId, guildId) {
    const effects = this.activeEffects.get(guildId) || [];
    const session = effects.find(e => e.id === sessionId && e.isActive);
    return session ? session.queue : [];
  }

  endKaraokeSession(sessionId, guildId) {
    const effects = this.activeEffects.get(guildId) || [];
    const sessionIndex = effects.findIndex(e => e.id === sessionId);

    if (sessionIndex !== -1) {
      const session = effects[sessionIndex];
      session.isActive = false;
      session.endedAt = new Date().toISOString();
      return session;
    }

    return null;
  }

  // Built-in sound effects
  getBuiltInSounds() {
    return {
      applause: { name: 'Applause', duration: 3, category: 'reaction' },
      boo: { name: 'Boo', duration: 2, category: 'reaction' },
      laugh: { name: 'Laugh', duration: 4, category: 'reaction' },
      cheer: { name: 'Cheer', duration: 3, category: 'reaction' },
      drumroll: { name: 'Drum Roll', duration: 5, category: 'fun' },
      airhorn: { name: 'Air Horn', duration: 2, category: 'fun' },
      sadtrombone: { name: 'Sad Trombone', duration: 4, category: 'fun' },
      crickets: { name: 'Crickets', duration: 3, category: 'fun' },
      wow: { name: 'Wow', duration: 1, category: 'reaction' },
      ohno: { name: 'Oh No', duration: 2, category: 'reaction' }
    };
  }

  // Voice effects
  getVoiceEffects() {
    return {
      chipmunk: { name: 'Chipmunk', description: 'High-pitched voice' },
      robot: { name: 'Robot', description: 'Robotic voice effect' },
      echo: { name: 'Echo', description: 'Echo effect' },
      reverb: { name: 'Reverb', description: 'Reverb effect' },
      pitchup: { name: 'Pitch Up', description: 'Higher pitch' },
      pitchdown: { name: 'Pitch Down', description: 'Lower pitch' },
      slow: { name: 'Slow Motion', description: 'Slower speech' },
      fast: { name: 'Fast Forward', description: 'Faster speech' },
      underwater: { name: 'Underwater', description: 'Bubbly effect' },
      telephone: { name: 'Telephone', description: 'Old phone effect' }
    };
  }
}

export default new SoundboardManager();
