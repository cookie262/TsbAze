import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import logger from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class FavoritesManager {
  static getFavoritesFilePath() {
    return path.join(__dirname, '../../favorites.json');
  }

  static ensureFavoritesFile() {
    const filePath = this.getFavoritesFilePath();
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify({}, null, 2));
    }
  }

  static async getFavorites(userId) {
    try {
      this.ensureFavoritesFile();
      const filePath = this.getFavoritesFilePath();
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));

      return data[userId] || [];
    } catch (error) {
      logger.error('Error reading favorites:', error);
      return [];
    }
  }

  static async addFavorite(favoriteData) {
    try {
      this.ensureFavoritesFile();
      const filePath = this.getFavoritesFilePath();
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));

      if (!data[favoriteData.userId]) {
        data[favoriteData.userId] = [];
      }

      data[favoriteData.userId].push(favoriteData);

      fs.writeFileSync(filePath, JSON.stringify(data, null, 2));

      logger.info(`Added favorite for user ${favoriteData.userId}: ${favoriteData.name}`);
      return true;
    } catch (error) {
      logger.error('Error adding favorite:', error);
      return false;
    }
  }

  static async removeFavorite(userId, favoriteId) {
    try {
      this.ensureFavoritesFile();
      const filePath = this.getFavoritesFilePath();
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));

      if (!data[userId]) {
        return false;
      }

      const initialLength = data[userId].length;
      data[userId] = data[userId].filter(fav => fav.id !== favoriteId);

      if (data[userId].length < initialLength) {
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
        logger.info(`Removed favorite for user ${userId}: ${favoriteId}`);
        return true;
      }

      return false;
    } catch (error) {
      logger.error('Error removing favorite:', error);
      return false;
    }
  }

  static async updateFavorite(userId, favoriteId, updateData) {
    try {
      this.ensureFavoritesFile();
      const filePath = this.getFavoritesFilePath();
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));

      if (!data[userId]) {
        return false;
      }

      const favoriteIndex = data[userId].findIndex(fav => fav.id === favoriteId);
      if (favoriteIndex === -1) {
        return false;
      }

      data[userId][favoriteIndex] = { ...data[userId][favoriteIndex], ...updateData };
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2));

      logger.info(`Updated favorite for user ${userId}: ${favoriteId}`);
      return true;
    } catch (error) {
      logger.error('Error updating favorite:', error);
      return false;
    }
  }

  static async getAllFavorites() {
    try {
      this.ensureFavoritesFile();
      const filePath = this.getFavoritesFilePath();
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));

      return data;
    } catch (error) {
      logger.error('Error reading all favorites:', error);
      return {};
    }
  }
}

export default FavoritesManager;
