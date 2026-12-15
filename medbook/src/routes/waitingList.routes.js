const express = require("express");
const waitingListService = require("../services/waitingListService");
const { demoAuth } = require("../middleware/demoAuth");
const { requireRole } = require("../middleware/requireRole");

const router = express.Router();

// Patient endpoints
router.post("/waiting-list", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    const data = await waitingListService.registerWaitingList({
      patientId: req.user.patientId,
      specializationId: req.body.specializationId,
      doctorId: req.body.doctorId,
      anyDoctor: req.body.anyDoctor,
      preferredDate: req.body.preferredDate,
    });
    res.status(201).json({ data });
  } catch (error) {
    next(error);
  }
});

router.get("/waiting-list/my", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    res.json({ data: await waitingListService.listMyWaitingList(req.user.patientId) });
  } catch (error) {
    next(error);
  }
});

router.delete("/waiting-list/:id", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    const data = await waitingListService.cancelMyWaitingList({
      waitingListId: req.params.id,
      patientId: req.user.patientId,
    });
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

router.get("/offers/my", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    res.json({ data: await waitingListService.listMyOffers(req.user.patientId) });
  } catch (error) {
    next(error);
  }
});

router.post("/offers/:id/accept", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    const data = await waitingListService.acceptOffer({
      offerId: req.params.id,
      patientId: req.user.patientId,
    });
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

router.post("/offers/:id/reject", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    const data = await waitingListService.rejectOffer({
      offerId: req.params.id,
      patientId: req.user.patientId,
    });
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

// Staff endpoints
router.get("/waiting-list", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    const data = await waitingListService.listAllForStaff({
      date: req.query.date,
      specializationId: req.query.specializationId,
      doctorId: req.query.doctorId,
      priority: req.query.priority,
    });
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

router.patch("/waiting-list/:id/priority", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    const data = await waitingListService.updatePriorityForStaff({
      waitingListId: req.params.id,
      priority: req.body.priority,
    });
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

router.post("/slots/:id/override", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    const data = await waitingListService.manualOverrideSlot({
      slotId: req.params.id,
      patientId: req.body.patientId,
    });
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

router.get("/offers", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    res.json({ data: await waitingListService.listAllOffers() });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
