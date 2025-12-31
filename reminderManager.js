import fs from 'fs';
import path from 'path';
import logger from '../utils/logger.js';

class ReminderManager {
  constructor() {
    this.reminders = new Map();
    this.dataFile = path.join(process.cwd(), 'reminders.json');
    this.loadReminders();
  }

  loadReminders() {
    try {
      if (fs.existsSync(this.dataFile)) {
        const data = fs.readFileSync(this.dataFile, 'utf8');
        const reminders = JSON.parse(data);
        this.reminders = new Map(Object.entries(reminders));
        logger.info(`Loaded ${this.reminders.size} reminder collections`);
      }
    } catch (error) {
      logger.error('Error loading reminders:', error);
    }
  }

  saveReminders() {
    try {
      const data = Object.fromEntries(this.reminders);
      fs.writeFileSync(this.dataFile, JSON.stringify(data, null, 2));
    } catch (error) {
      logger.error('Error saving reminders:', error);
    }
  }

  createReminder(guildId, title, description = '', remindAt, userId, recurring = false, interval = null) {
    if (!this.reminders.has(guildId)) {
      this.reminders.set(guildId, []);
    }

    const reminder = {
      id: Date.now().toString(),
      title,
      description,
      remindAt: new Date(remindAt).toISOString(),
      userId,
      recurring,
      interval, // in minutes
      createdAt: new Date().toISOString(),
      lastReminded: null,
      active: true
    };

    this.reminders.get(guildId).push(reminder);
    this.saveReminders();
    return reminder;
  }

  getReminder(reminderId, guildId) {
    const reminders = this.reminders.get(guildId) || [];
    return reminders.find(r => r.id === reminderId);
  }

  getUserReminders(userId, guildId) {
    const reminders = this.reminders.get(guildId) || [];
    return reminders.filter(r => r.userId === userId && r.active);
  }

  getDueReminders() {
    const now = new Date();
    const dueReminders = [];

    for (const [guildId, guildReminders] of this.reminders) {
      const due = guildReminders.filter(reminder => {
        if (!reminder.active) return false;

        const remindTime = new Date(reminder.remindAt);
        return remindTime <= now;
      });

      dueReminders.push(...due.map(r => ({ ...r, guildId })));
    }

    return dueReminders;
  }

  markReminded(reminderId, guildId) {
    const reminders = this.reminders.get(guildId) || [];
    const reminderIndex = reminders.findIndex(r => r.id === reminderId);

    if (reminderIndex === -1) return null;

    const reminder = reminders[reminderIndex];
    const updatedReminder = {
      ...reminder,
      lastReminded: new Date().toISOString()
    };

    // Handle recurring reminders
    if (reminder.recurring && reminder.interval) {
      const nextRemindAt = new Date(reminder.remindAt);
      nextRemindAt.setMinutes(nextRemindAt.getMinutes() + reminder.interval);
      updatedReminder.remindAt = nextRemindAt.toISOString();
    } else {
      updatedReminder.active = false;
    }

    reminders[reminderIndex] = updatedReminder;
    this.saveReminders();
    return updatedReminder;
  }

  deleteReminder(reminderId, guildId) {
    const reminders = this.reminders.get(guildId) || [];
    const filteredReminders = reminders.filter(r => r.id !== reminderId);

    if (filteredReminders.length !== reminders.length) {
      this.tasks.set(guildId, filteredReminders);
      this.saveReminders();
      return true;
    }
    return false;
  }
}

export default new ReminderManager();
