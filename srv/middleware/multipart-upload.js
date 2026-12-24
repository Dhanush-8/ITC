const multer = require("multer");

const DEFAULT_MAX_FILE_SIZE = 10 * 1024 * 1024;

function multipartUpload({
  maxFileSize = DEFAULT_MAX_FILE_SIZE,
  maxFiles = 1,
} = {}) {
  const parseMultipart = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxFileSize,
      files: maxFiles,
    },
  }).any();

  return (req, res, next) => {
    if (!req.is("multipart/form-data")) {
      return res.status(415).json({ error: "Expected multipart/form-data" });
    }

    parseMultipart(req, res, (error) => {
      if (!error) return next();

      if (error instanceof multer.MulterError) {
        const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        return res.status(status).json({ error: error.message });
      }

      next(error);
    });
  };
}

module.exports = multipartUpload;
