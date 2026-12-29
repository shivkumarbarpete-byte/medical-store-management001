const mongoose = require('mongoose');
const env = require('./env');
const logger = require('./logger');

const connectDB = async (uri = env.MONGO_URI) => {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  logger.info({ host: mongoose.connection.host, db: mongoose.connection.name }, 'MongoDB connected');
};

const disconnectDB = async () => {
  await mongoose.connection.close();
  logger.info('MongoDB disconnected');
};

module.exports = { connectDB, disconnectDB };
