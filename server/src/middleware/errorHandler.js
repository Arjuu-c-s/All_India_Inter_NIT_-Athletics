function errorHandler(err, req, res, next) {
  console.error('[API Error]', {
    method: req.method,
    path: req.originalUrl,
    message: err.message,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
  });

  const statusCode = err.statusCode || (err.name === 'ValidationError' ? 400 : 500);
  
  res.status(statusCode).json({
    success: false,
    error: err.message || 'An unexpected internal error occurred on the server.'
  });
}

module.exports = errorHandler;
