process.env.NODE_ENV = 'test';
process.env.PORT = process.env.PORT || '5001';
process.env.MONGO_URI =
  process.env.MONGO_URI ||
  'mongodb://127.0.0.1:27017/medical_store_test?replicaSet=rs0';
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET ||
  'test_jwt_secret_key_for_medical_store_at_least_32_chars';
process.env.JWT_ACCESS_EXPIRES_IN = '1d';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.COOKIE_SECURE = 'false';
