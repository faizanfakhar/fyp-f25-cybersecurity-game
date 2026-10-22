const notFound = (req, res) => {
  res.status(404).json({ error: "Route not found." });
};

// Express error middleware must keep all four arguments.
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) {
    console.error("Unhandled API error:", err);
  }

  const payload = {
    error: status >= 500 ? "Internal server error." : err.message,
  };
  if (err.details) payload.details = err.details;

  res.status(status).json(payload);
};

module.exports = { notFound, errorHandler };
