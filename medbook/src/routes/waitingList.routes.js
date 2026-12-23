const express = require("express");
const { demoAuth } = require("../middleware/demoAuth");
const { requireRole } = require("../middleware/requireRole");
const waitingListService = require("../services/waitingListService");

const router = express.Router();

router.get("/waiting-list/my", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    const data = await waitingListService.listMyWaitingList(req.user);
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

router.post("/waiting-list", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    const entry = await waitingListService.registerWaitingList(req.user, req.body);
    res.status(201).json({ data: { entry } });
  } catch (error) {
    next(error);
  }
});

router.delete("/waiting-list/:id", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    const entry = await waitingListService.cancelWaitingList(req.user, req.params.id);
    res.json({ data: { entry } });
  } catch (error) {
    next(error);
  }
});

router.post("/waiting-list/offers/:offerId/respond", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    const result = await waitingListService.respondToOffer(req.user, req.params.offerId, req.body && req.body.action);
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
});

router.get("/waiting-list", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    const entries = await waitingListService.listAllWaitingList();
    res.json({ data: { entries } });
  } catch (error) {
    next(error);
  }
});

router.patch("/waiting-list/:id/priority", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    const entry = await waitingListService.updatePriority(req.params.id, req.body && req.body.priority);
    res.json({ data: { entry } });
  } catch (error) {
    next(error);
  }
});

router.post("/waiting-list/:id/assign", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    const appointment = await waitingListService.assignEntryToSlot(req.params.id, req.body && req.body.slotId);
    res.status(201).json({ data: { appointment } });
  } catch (error) {
    next(error);
  }
});

router.post("/waiting-list/offers/:offerId/cancel", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    const result = await waitingListService.cancelOffer(req.params.offerId);
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
