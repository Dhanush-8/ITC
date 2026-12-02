// This file only answers three questions: which ERPs can this user use,
//  which one is selected, and which modules does the role get.

const cds = require("@sap/cds");
const { SELECT } = require("@sap/cds/lib/ql/cds-ql");

const fail = (code, message) => Object.assign(new Error(message), { code });

const MODULE_MAP = {
  // role → menu modules
  Dealer: [
    "Order Enquiry Form",
    "Sales Order Creation",
    "Delivery Confirmation",
    "Sales Order Status",
    "Stock lot Sale",
    "Order Monitoring",
    "Dispatch Details",
    "Payment",
    "Adjustment",
    "Overview",
    "Claims",
    "Lodge Claim",
    "Rework and resubmit Claim",
    "Claims Dashboard",
    "Dealer FG Stock",
    "Invoice /CN/DN View",
    "Test Certificate",
    "SO Acknowledgement",
    "Complaint Status",
  ],

  Branch: ["Order Enquiry Form","Sales Order Creation","Sales Order Status","Order Monitoring","Dispatch Details"],
  SalesAdmin: ["Delivery Confirmation","Sales Order Status","Stock lot Sale","Order Monitoring","Dispatch Details","Test Certificate","SO Acknowledgement"],
  FinanceAdmin: ["Payment","Adjustment","Overview","Claim","Lodge Claim","Rework and resubmit Claim","Claims Dashboard","Invoice /CN/DN View","SO Acknowledgement"],
  NSM: ["Stock lot Sale","Approve/reject/rework"],
  Planner: ["Planning"],
  AccountManager: ["Approve/reject/rework","Send for rework to dealer","Claims Dashboard"],
};

// Question 1: which ERPs can this user use?

function configuredErps() {
  return cds.env.erp?.systems || [];
}

function getAllowedErps(user) {
  const all = configuredErps();
  const claim = user.attr?.erpAccess;
  if (!claim) return all;

  const codes = []
    .concat(claim)
    .flatMap((v) => String(v).split(","))
    .map((s) => s.trim.toUpperCase());

  return all.filter((s) => codes.includes(s.code));
}
// Question 2: which ERP is selected?
//   - only one allowed          → that one, automatically
//   - more than one allowed     → the one the user chose (must be in the allowed list)
//   - nothing valid chosen yet  → null (user must pick)

function pickErp(allowedErps, chosenCode) {
  if (allowedErps.length === 1) return allowedErps[0];
  return allowedErps.find((e) => e.code === chosenCode) || null;
}

// Used by business services (sales, finance...) on every request
async function resolveErp(req) {
  const allowed = await getAllowedErps(req.user);
  if (allowed.length === 0)
    throw fail(403, "No ERP system available for this user");
  const chosen = req.headers["x-erp"]; // sent by the UI after selection
  if (allowed.length > 1 && !chosen)
    throw fail(428, "Please select an ERP first");
  const erp = pickErp(allowed, chosen);
  if (!erp) throw fail(403, `ERP ${chosen} is not allowed for this user`);
  return erp;
}

// Question 3: which modules does this user's role get?
function modulesFor(user) {
  const modules = [];
  for (const [role, mods] of Object.entries(MODULE_MAP)) {
    if (user.is(role)) modules.push(...mods);
  }
  return [...new Set(modules)];
}

module.exports = {
  configuredErps,
  getAllowedErps,
  pickErp,
  resolveErp,
  modulesFor,
};
