require("dotenv").config();
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");

const authRoutes = require("./routes/auth.routes");
const dareGossipRoutes = require("./routes/daregossip.routes");
const preorderRoutes = require("./routes/preorder.routes");

const app = express();
const PORT = process.env.PORT || 8080;

app.use(helmet());
// Allow common HTTP methods including DELETE so browser preflight passes
app.use(
	cors({ origin: "*", methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] })
);
app.use(express.json());

app.get("/", (_req, res) => res.json({ ok: true, service: "LMS Backend (OAuth Sheets)" }));

app.use("/auth", authRoutes);
app.use("/api/dare-gossip", dareGossipRoutes);
app.use("/api/preorder", preorderRoutes);

app.use((req, res) => res.status(404).json({ ok: false, error: "Not found" }));

app.listen(PORT, () => console.log(`http://localhost:${PORT}`));
