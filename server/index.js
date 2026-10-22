// ============================================================
// index.js — Express server entry point
// FYP-F25 Cybersecurity Game — Backend API
// ============================================================

const app = require("./app");

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`✅ Server running at: http://localhost:${PORT}`);
});
