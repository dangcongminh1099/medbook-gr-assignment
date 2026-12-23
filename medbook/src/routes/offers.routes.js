const express = require("express");
const offerService = require("../services/offerService");
const { demoAuth } = require("../middleware/demoAuth");

const { requireRole } = require("../middleware/requireRole");

const router = express.Router();

router.get("/my-offers", demoAuth, async (req, res, next) => {
  try {
    res.json({ data: await offerService.listMyOffers(req.user.patientId) });
  } catch (error) {
    next(error);
  }
});

router.get("/offers", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    res.json({
      data: await offerService.listOffersForStaff({
        slotId: req.query.slotId,
        status: req.query.status,
      }),
    });
  } catch (error) {
    next(error);
  }
});

router.post("/offers/:id/accept", demoAuth, async (req, res, next) => {
  try {
    res.status(201).json({
      data: await offerService.acceptOffer({
        offerId: req.params.id,
        patientId: req.user.patientId,
      }),
    });
  } catch (error) {
    next(error);
  }
});

router.post("/offers/:id/decline", demoAuth, async (req, res, next) => {
  try {
    res.json({
      data: await offerService.declineOffer({
        offerId: req.params.id,
        patientId: req.user.patientId,
      }),
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
