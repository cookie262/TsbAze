import fs from 'fs';
import path from 'path';
import logger from '../utils/logger.js';

class HabitManager {
  constructor() {
    this.habits = new Map();
    this.dataFile = path.join(process.cwd(), 'habits.json');
    this.loadHabits();
  }

  loadHabits() {
    try {
      if (fs.existsSync(this.dataFile)) {
        const data = fs.readFileSync(this.dataFile, 'utf8');
        const habits = JSON.parse(data);
        this.habits = new Map(Object.entries(habits));
        logger.info(`Loaded ${this.habits.size} users' habits`);
      }
    } catch (error) {
      logger.error('Error loading habits:', error);
    }
  }

  saveHabits() {
    try {
      const data = Object.fromEntries(this.habits);
      fs.writeFileSync(this.dataFile, JSON.stringify(data, null, 2));
    } catch (error) {
      logger.error('Error saving habits:', error);
    }
  }

  getUserHabits(userId, guildId) {
    const key = `${guildId}-${userId}`;
    return this.habits.get(key) || [];
  }

  addHabit(userId, guildId, name, description = '', frequency = 'daily', category = 'other') {
    const key = `${guildId}-${userId}`;
    const habits = this.getUserHabits(userId, guildId);

    const habit = {
      id: Date.now().toString(),
      name,
      description,
      frequency,
      category,
      active: true,
      createdAt: new Date().toISOString(),
      currentStreak: 0,
      bestStreak: 0,
      totalCompletions: 0,
      completedDates: [],
      lastCompleted: null
    };

    habits.push(habit);
    this.habits.set(key, habits);
    this.saveHabits();
    return habit;
  }

  completeHabit(userId, guildId, habitId) {
    const habits = this.getUserHabits(userId, guildId);
    const habit = habits.find(h => h.id === habitId);

    if (!habit) {
      throw new Error('Habit not found');
    }

    if (!habit.active) {
      throw new Error('This habit is not active');
    }

    const today = new Date().toDateString();
    const alreadyCompleted = habit.completedDates.some(date => new Date(date).toDateString() === today);

    if (alreadyCompleted) {
      throw new Error('You have already completed this habit today');
    }

    // Add today's completion
    habit.completedDates.push(new Date().toISOString());
    habit.totalCompletions += 1;
    habit.lastCompleted = new Date().toISOString();

    // Calculate streak
    this.updateStreak(habit);

    // Calculate completion rate
    habit.completionRate = this.calculateCompletionRate(habit);

    this.saveHabits();
    return habit;
  }

  updateStreak(habit) {
    const completedDates = habit.completedDates.map(date => new Date(date).toDateString());
    const sortedDates = completedDates.sort((a, b) => new Date(b) - new Date(a));

    let streak = 0;
    let currentDate = new Date();

    // Check if completed today or yesterday to continue streak
    const today = currentDate.toDateString();
    const yesterday = new Date(currentDate.getTime() - 24 * 60 * 60 * 1000).toDateString();

    if (!sortedDates.includes(today) && !sortedDates.includes(yesterday)) {
      // Streak broken
      habit.currentStreak = 0;
      return;
    }

    // Count consecutive days
    for (let i = 0; i < sortedDates.length; i++) {
      const checkDate = new Date(currentDate.getTime() - i * 24 * 60 * 60 * 1000).toDateString();
      if (sortedDates.includes(checkDate)) {
        streak++;
      } else {
        break;
      }
    }

    habit.currentStreak = streak;
    if (streak > habit.bestStreak) {
      habit.bestStreak = streak;
    }
  }

  calculateCompletionRate(habit) {
    const createdDate = new Date(habit.createdAt);
    const now = new Date();
    const daysSinceCreation = Math.floor((now - createdDate) / (24 * 60 * 60 * 1000)) + 1;

    if (daysSinceCreation <= 0) return 100;

    return (habit.totalCompletions / daysSinceCreation) * 100;
  }

  deleteHabit(userId, guildId, habitId) {
    const habits = this.getUserHabits(userId, guildId);
    const habitIndex = habits.findIndex(h => h.id === habitId);

    if (habitIndex === -1) {
      throw new Error('Habit not found');
    }

    const deletedHabit = habits.splice(habitIndex, 1)[0];
    this.habits.set(`${guildId}-${userId}`, habits);
    this.saveHabits();
    return deletedHabit;
  }

  getHabitStats(userId, guildId) {
    const habits = this.getUserHabits(userId, guildId);
    const totalHabits = habits.length;
    const activeHabits = habits.filter(h => h.active).length;

    const today = new Date().toDateString();
    const completedToday = habits.filter(h =>
      h.completedDates.some(date => new Date(date).toDateString() === today)
    ).length;

    const longestStreak = Math.max(...habits.map(h => h.bestStreak), 0);
    const masteredHabits = habits.filter(h => h.completionRate >= 80).length;

    const totalCompletionRate = habits.length > 0
      ? habits.reduce((sum, h) => sum + h.completionRate, 0) / habits.length
      : 0;

    const categoryStats = {};
    habits.forEach(habit => {
      categoryStats[habit.category] = (categoryStats[habit.category] || 0) + 1;
    });

    return {
      totalHabits,
      activeHabits,
      completedToday,
      longestStreak,
      averageCompletionRate: totalCompletionRate,
      masteredHabits,
      categoryStats
    };
  }

  getHabitsByCategory(userId, guildId, category) {
    const habits = this.getUserHabits(userId, guildId);
    return habits.filter(h => h.category === category);
  }

  getHabitsByFrequency(userId, guildId, frequency) {
    const habits = this.getUserHabits(userId, guildId);
    return habits.filter(h => h.frequency === frequency);
  }
}

export default new HabitManager();
