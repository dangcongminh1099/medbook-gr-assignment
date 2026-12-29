const express = require("express");
const reservationService = require("../services/reservationService");
const { demoAuth } = require("../middleware/demoAuth");
const { requireRole } = require("../middleware/requireRole");

const router = express.Router();

router.post("/reservations", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    const { reservation, created } = await reservationService.createReservation({
      slotId: req.body.slotId,
      patientId: req.user.patientId,
    });
    res.status(created ? 201 : 200).json({ data: reservation });
  } catch (error) {
    next(error);
  }
});

router.get("/my-reservation", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    res.json({ data: await reservationService.getMyReservation(req.user.patientId) });
  } catch (error) {
    next(error);
  }
});

router.post("/reservations/:id/confirm", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    const { appointment, created } = await reservationService.confirmReservation({
      reservationId: req.params.id,
      patientId: req.user.patientId,
      type: req.body.type,
    });
    res.status(created ? 201 : 200).json({ data: appointment });
  } catch (error) {
    next(error);
  }
});

router.delete("/reservations/:id", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    res.json({
      data: await reservationService.cancelReservation({
        reservationId: req.params.id,
        patientId: req.user.patientId,
      }),
    });
  } catch (error) {
    next(error);
  }
});

router.get("/reservations", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    res.json({ data: await reservationService.listActiveForStaff({ date: req.query.date }) });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
