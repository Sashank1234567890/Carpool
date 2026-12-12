import { reviewDecisionSchema } from "../validators/driver.validator.js";

import {
  listPendingApplications,
  reviewDriver,
  reviewVehicle
} from "../services/driver-review.service.js";

export async function pendingApplications(req, res, next) {
  try {
    const data = await listPendingApplications();

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function decideDriver(req, res, next) {
  try {
    const input = reviewDecisionSchema.parse(req.body);

    const data = await reviewDriver(
      req.params.id,
      req.user.id,
      input.decision,
      input.rejectionReason
    );

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function decideVehicle(req, res, next) {
  try {
    const input = reviewDecisionSchema.parse(req.body);

    const data = await reviewVehicle(
      req.params.id,
      req.user.id,
      input.decision,
      input.rejectionReason
    );

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}
