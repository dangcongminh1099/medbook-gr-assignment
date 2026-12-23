const express = require("express");
const waitlistService = require("../services/waitlistService");
const { demoAuth } = require("../middleware/demoAuth");
const { requireRole } = require("../middleware/requireRole");

const router = express.Router();

router.post("/waitlist", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    res.status(201).json({ data: await waitlistService.addToWaitlist(req.body) });
  } catch (error) {
    next(error);
  }
});

router.get("/waitlist", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    res.json({
      data: await waitlistService.listWaiting({ specializationId: req.query.specializationId }),
    });
  } catch (error) {
    next(error);
  }
});

router.get("/my-waitlist", demoAuth, async (req, res, next) => {
  try {
    res.json({ data: await waitlistService.listMine(req.user.patientId) });
  } catch (error) {
    next(error);
  }
});

router.delete("/waitlist/:id", demoAuth, async (req, res, next) => {
  try {
    res.json({
      data: await waitlistService.leaveWaitlist({
        id: req.params.id,
        patientId: req.user.patientId,
      }),
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
