const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { ApiError } = require('./error.middleware');

const PRESCRIPTION_DIR = path.resolve(__dirname, '../../private_uploads/prescriptions');
fs.mkdirSync(PRESCRIPTION_DIR, { recursive: true });

const ALLOWED_MIME_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'application/pdf': '.pdf',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, PRESCRIPTION_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME_EXT[file.mimetype] || '';
    const randomName = `${crypto.randomBytes(16).toString('hex')}${ext}`;
    cb(null, randomName);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_EXT[file.mimetype]) {
      return cb(new ApiError(400, 'Only JPEG, PNG, and PDF prescriptions are allowed'));
    }
    return cb(null, true);
  },
});

const hasValidMagicBytes = (filePath, mimeType) => {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(4);
    fs.readSync(fd, buf, 0, 4, 0);
    if (mimeType === 'image/jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (mimeType === 'image/png') {
      return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    }
    if (mimeType === 'application/pdf') {
      return buf.toString('ascii', 0, 4) === '%PDF';
    }
    return false;
  } finally {
    fs.closeSync(fd);
  }
};

const uploadPrescriptionFile = (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new ApiError(400, 'Prescription file must be 5 MB or smaller'));
      }
      return next(err);
    }
    if (!req.file) {
      return next(new ApiError(400, 'Prescription file is required'));
    }
    if (!hasValidMagicBytes(req.file.path, req.file.mimetype)) {
      fs.unlink(req.file.path, () => {});
      return next(new ApiError(400, 'File content does not match declared file type'));
    }
    return next();
  });
};

module.exports = {
  PRESCRIPTION_DIR,
  uploadPrescriptionFile,
};
