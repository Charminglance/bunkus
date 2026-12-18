const multer = require('multer');
const path = require('path');
const fs = require('fs');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '..', 'uploads', String(req.user?.college_id || 'general'));
    fs.mkdir(dir, { recursive: true }, err => cb(err, dir));
  },
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, unique + path.extname(file.originalname));
  }
});

const fileFilter = (req, file, cb) => {
  const allowed = /^\.(jpeg|jpg|png|gif|pdf|doc|docx)$/;
  const ext = allowed.test(path.extname(file.originalname).toLowerCase());
  if (ext) cb(null, true);
  else cb(new Error('Only images and documents are allowed'));
};

const limits = { fileSize: parseInt(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024 };
const upload = multer({ storage, limits, fileFilter });

const complaintStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '..', 'uploads', 'complaints', String(req.user?.college_id || 'general'));
    fs.mkdir(dir, { recursive: true }, err => cb(err, dir));
  },
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, unique + path.extname(file.originalname).toLowerCase());
  }
});
const imageMimeTypes = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif' };
upload.complaint = multer({
  storage: complaintStorage,
  limits,
  fileFilter: (req, file, cb) => {
    if (imageMimeTypes[path.extname(file.originalname).toLowerCase()] === file.mimetype) return cb(null, true);
    cb(Object.assign(new Error('Complaint photos must be JPG, PNG or GIF'), { status: 400 }));
  },
});

upload.relativePath = file => path.relative(path.join(__dirname, '..'), file.path).split(path.sep).join('/');

upload.spreadsheet = multer({
  storage: multer.memoryStorage(),
  limits,
  fileFilter: (req, file, cb) => {
    if (['.xls', '.xlsx'].includes(path.extname(file.originalname).toLowerCase())) return cb(null, true);
    cb(Object.assign(new Error('Choose an XLS or XLSX workbook'), { status: 400 }));
  },
});

module.exports = upload;
