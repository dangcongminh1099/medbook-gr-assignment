const express = require("express");
const path = require("path");
const { pool, waitForDatabase } = require("./src/db/pool");
const { migrate } = require("./src/db/migrate");
const { seed } = require("./src/db/seed");
const authRoutes = require("./src/routes/auth.routes");
const doctorRoutes = require("./src/routes/doctors.routes");
const appointmentRoutes = require("./src/routes/appointments.routes");
const offerRoutes = require("./src/routes/offers.routes");
const waitlistRoutes = require("./src/routes/waitlist.routes");
const reservationRoutes = require("./src/routes/reservations.routes");
const offerService = require("./src/services/offerService");
const reservationService = require("./src/services/reservationService");

const PORT = Number(process.env.PORT || 4300);
const OFFER_SWEEP_INTERVAL_MS = Number(process.env.OFFER_SWEEP_INTERVAL_MS) || 30000;
const RESERVATION_SWEEP_INTERVAL_MS = Number(process.env.RESERVATION_SWEEP_INTERVAL_MS) || 30000;

const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.get("/health", async (req, res, next) => {
  try {
    await pool.query("select 1");
    res.json({ ok: true, service: "medbook" });
  } catch (error) {
    next(error);
  }
});

app.use("/api", authRoutes);
app.use("/api", doctorRoutes);
app.use("/api", appointmentRoutes);
app.use("/api", offerRoutes);
app.use("/api", waitlistRoutes);
app.use("/api", reservationRoutes);

app.use("/api", (req, res) => {
  res.status(404).json({ error: "Không tìm thấy API" });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.use((error, req, res, _next) => {
  const status = error.statusCode || 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: error.message || "Lỗi máy chủ" });
});

async function migrateAndSeed(options = {}) {
  await migrate();
  await seed(options);
}

async function start() {
  await waitForDatabase();
  await migrateAndSeed();
  // Sweeper chỉ chạy khi server thật sự start(); tests không gọi start() nên không bị ảnh hưởng.
  setInterval(() => {
    offerService.sweepExpiredOffers().catch(console.error);
    reservationService.sweepExpiredReservations().catch(console.error);
  }, Math.min(OFFER_SWEEP_INTERVAL_MS, RESERVATION_SWEEP_INTERVAL_MS));
  app.listen(PORT, () => {
    console.log(`MedBook đang chạy tại http://localhost:${PORT}`);
  });
}

if (require.main === module) {
  start().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = { app, pool, migrateAndSeed, waitForDatabase };
