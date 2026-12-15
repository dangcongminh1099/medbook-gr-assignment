const waitingListService = require("../services/waitingListService");

let timer = null;

function startTimeoutWorker(intervalMs = 30000) {
  if (timer) return timer;
  timer = setInterval(() => {
    waitingListService.processExpiredOffers().catch((err) => {
      console.error("[timeoutWorker] Lỗi xử lý offer quá hạn:", err.message);
    });
  }, intervalMs);
  if (typeof timer.unref === "function") timer.unref();
  return timer;
}

function stopTimeoutWorker() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

module.exports = { startTimeoutWorker, stopTimeoutWorker };
