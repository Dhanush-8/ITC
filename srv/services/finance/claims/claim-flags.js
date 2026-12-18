const cds = require("@sap/cds");

const TABLE = "itc.finance.ClaimFlags";

const statusOf = (flag, now = new Date()) => {
  if (flag.cancelled) return "Cancelled";
  const start = new Date(flag.startDateTime);
  const end = new Date(flag.endDateTime);
  if (now < start) return "Scheduled";
  if (now <= end) return "Active";
  return "Expired";
};

const findActiveFlag = async (at = new Date()) => {
  const ts = at.toISOString();
  return SELECT.one.from(TABLE)
    .where({ cancelled: { "!=": true }, startDateTime: { "<=": ts }, endDateTime: { ">=": ts } })
    .orderBy("startDateTime");
};

const getClaimPortalStatus = async () => {
  const flag = await findActiveFlag();
  if (!flag) return { locked: false };
  return {
    locked: true,
    flagID: flag.ID,
    startDateTime: flag.startDateTime,
    endDateTime: flag.endDateTime,
    remarks: flag.remarks,
  };
};

const assertClaimsOpen = async (req) => {
  const status = await getClaimPortalStatus();
  if (!status.locked) return;
  const until = new Date(status.endDateTime).toISOString();
  req.reject(423, `Claim submission is locked until ${until}: ${status.remarks}`);
};

const loadSubject = async (req) => {
  const row = await SELECT.one.from(req.subject).columns("ID");
  return row && SELECT.one.from(TABLE).where({ ID: row.ID });
};

const register = (srv, ClaimFlags) => {
  const validate = async (req, existing) => {
    const d = { ...(existing || {}), ...req.data };
    const now = new Date();

    if (!d.startDateTime) req.error(400, "Start date & time is required", "startDateTime");
    if (!d.endDateTime) req.error(400, "End date & time is required", "endDateTime");
    if (!d.remarks || !String(d.remarks).trim()) req.error(400, "Reason / remarks is required", "remarks");
    if (req.errors) return;

    const start = new Date(d.startDateTime);
    const end = new Date(d.endDateTime);
    if (isNaN(start)) return req.error(400, "Invalid start date & time", "startDateTime");
    if (isNaN(end)) return req.error(400, "Invalid end date & time", "endDateTime");
    if (end <= start) return req.error(400, "End date & time must be after start date & time", "endDateTime");
    if (end <= now) return req.error(400, "End date & time must be in the future", "endDateTime");
    if (req.data.startDateTime !== undefined && start < now && (!existing || statusOf(existing) === "Scheduled")) {
      return req.error(400, "Start date & time must be in the future", "startDateTime");
    }

    const where = {
      cancelled: { "!=": true },
      startDateTime: { "<": end.toISOString() },
      endDateTime: { ">": start.toISOString() },
    };
    if (existing) where.ID = { "!=": existing.ID };
    const overlap = await SELECT.one.from(TABLE).where(where);
    if (overlap) {
      req.error(409, `Overlaps an existing claim flag (${overlap.startDateTime} - ${overlap.endDateTime})`, "startDateTime");
    }
  };

  srv.before("CREATE", ClaimFlags, async (req) => {
    delete req.data.cancelled;
    await validate(req);
  });

  srv.before("UPDATE", ClaimFlags, async (req) => {
    const existing = await loadSubject(req);
    if (!existing) return req.reject(404, "Claim flag not found");
    const status = statusOf(existing);
    if (status === "Cancelled" || status === "Expired") {
      return req.reject(400, `A ${status.toLowerCase()} claim flag cannot be changed`);
    }
    if (status === "Active" && req.data.startDateTime !== undefined &&
        new Date(req.data.startDateTime).getTime() !== new Date(existing.startDateTime).getTime()) {
      return req.reject(400, "Start date & time of an active claim flag cannot be changed");
    }
    delete req.data.cancelled;
    await validate(req, existing);
  });

  srv.before("DELETE", ClaimFlags, async (req) => {
    const existing = await loadSubject(req);
    if (existing && statusOf(existing) !== "Scheduled") {
      req.reject(400, "Only scheduled claim flags can be deleted; use cancel instead");
    }
  });

  srv.after("READ", ClaimFlags, (result) => {
    const rows = Array.isArray(result) ? result : result ? [result] : [];
    const now = new Date();
    for (const r of rows) if (r.startDateTime && r.endDateTime) r.status = statusOf(r, now);
  });

  srv.on("cancel", ClaimFlags, async (req) => {
    const existing = await loadSubject(req);
    if (!existing) return req.reject(404, "Claim flag not found");
    const status = statusOf(existing);
    if (status === "Cancelled" || status === "Expired") {
      return req.reject(400, `Claim flag is already ${status.toLowerCase()}`);
    }
    await UPDATE(TABLE).set({ cancelled: true }).where({ ID: existing.ID });
    const updated = await SELECT.one.from(TABLE).where({ ID: existing.ID });
    updated.status = statusOf(updated);
    return updated;
  });

  srv.on("getClaimPortalStatus", () => getClaimPortalStatus());
};

module.exports = { register, statusOf, findActiveFlag, getClaimPortalStatus, assertClaimsOpen };
