import fs from 'fs';
import path from 'path';
import logger from '../utils/logger.js';

class TaskManager {
  constructor() {
    this.tasks = new Map();
    this.dataFile = path.join(process.cwd(), 'tasks.json');
    this.loadTasks();
  }

  loadTasks() {
    try {
      if (fs.existsSync(this.dataFile)) {
        const data = fs.readFileSync(this.dataFile, 'utf8');
        const tasks = JSON.parse(data);
        this.tasks = new Map(Object.entries(tasks));
        logger.info(`Loaded ${this.tasks.size} users' tasks`);
      }
    } catch (error) {
      logger.error('Error loading tasks:', error);
    }
  }

  saveTasks() {
    try {
      const data = Object.fromEntries(this.tasks);
      fs.writeFileSync(this.dataFile, JSON.stringify(data, null, 2));
    } catch (error) {
      logger.error('Error saving tasks:', error);
    }
  }

  getUserTasks(userId, guildId) {
    const key = `${guildId}-${userId}`;
    return this.tasks.get(key) || [];
  }

  addTask(userId, guildId, taskText, priority = 'medium', dueDate = null, category = 'general') {
    const key = `${guildId}-${userId}`;
    const tasks = this.getUserTasks(userId, guildId);

    const task = {
      id: Date.now().toString(),
      text: taskText,
      priority,
      category,
      completed: false,
      createdAt: new Date().toISOString(),
      dueDate,
      completedAt: null
    };

    tasks.push(task);
    this.tasks.set(key, tasks);
    this.saveTasks();
    return task;
  }

  completeTask(userId, guildId, taskId) {
    const tasks = this.getUserTasks(userId, guildId);
    const task = tasks.find(t => t.id === taskId);

    if (!task) {
      throw new Error('Task not found');
    }

    if (task.completed) {
      throw new Error('Task is already completed');
    }

    task.completed = true;
    task.completedAt = new Date().toISOString();
    this.saveTasks();
    return task;
  }

  deleteTask(userId, guildId, taskId) {
    const tasks = this.getUserTasks(userId, guildId);
    const taskIndex = tasks.findIndex(t => t.id === taskId);

    if (taskIndex === -1) {
      throw new Error('Task not found');
    }

    const deletedTask = tasks.splice(taskIndex, 1)[0];
    this.tasks.set(`${guildId}-${userId}`, tasks);
    this.saveTasks();
    return deletedTask;
  }

  getTasksByCategory(userId, guildId, category) {
    const tasks = this.getUserTasks(userId, guildId);
    return tasks.filter(t => t.category === category);
  }

  getTasksByPriority(userId, guildId, priority) {
    const tasks = this.getUserTasks(userId, guildId);
    return tasks.filter(t => t.priority === priority);
  }

  getOverdueTasks(userId, guildId) {
    const tasks = this.getUserTasks(userId, guildId);
    const now = new Date();

    return tasks.filter(task => {
      if (!task.dueDate || task.completed) return false;
      return new Date(task.dueDate) < now;
    });
  }

  getUpcomingTasks(userId, guildId, days = 7) {
    const tasks = this.getUserTasks(userId, guildId);
    const now = new Date();
    const futureDate = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    return tasks.filter(task => {
      if (!task.dueDate || task.completed) return false;
      const dueDate = new Date(task.dueDate);
      return dueDate >= now && dueDate <= futureDate;
    });
  }

  getTaskStats(userId, guildId) {
    const tasks = this.getUserTasks(userId, guildId);
    const total = tasks.length;
    const completed = tasks.filter(t => t.completed).length;
    const pending = total - completed;
    const overdue = this.getOverdueTasks(userId, guildId).length;

    const priorityStats = {
      high: tasks.filter(t => t.priority === 'high').length,
      medium: tasks.filter(t => t.priority === 'medium').length,
      low: tasks.filter(t => t.priority === 'low').length
    };

    const categoryStats = {};
    tasks.forEach(task => {
      categoryStats[task.category] = (categoryStats[task.category] || 0) + 1;
    });

    return {
      total,
      completed,
      pending,
      overdue,
      completionRate: total > 0 ? (completed / total) * 100 : 0,
      priorityStats,
      categoryStats
    };
  }
}

export default new TaskManager();
