const cds = require("@sap/cds");
const erp = require("../../lib/erp-context");

module.exports = cds.service.impl(function () {


  function buildMe(req, choosenCode) {
    const allowed = erp.getAllowedErps(req.user);
    const selected = erp.pickErp(allowed, chosenCode ?? req.headers["x-erp"]);

    return {
      userId: req.user.id,
      roles: Object.keys(req.user.roles),
      modules: erp.modulesFor(req.user),

      // Every configured system is listed; only allowed ones are enabled
      erpOptions: erp.configuredErps().map((e) => ({
        code: e.code,
        label: e.label,
        enabled: allowed.some((a) => a.code === e.code),
      })),

      selectedErp: selected ? selected.code : null,
      needsSelection: selected === null,
    };
  }

  // Called by the UI right after login
  this.on("me", (req) => buildMe(req));

  // Called when the user picks from the dropdown: validates and logs, stores nothing
  this.on("selectErp", (req) => {
    const allowed = erp.getAllowedErps(req.user);
    const code = String(req.data.erp || "")
      .trim()
      .toUpperCase();

    if (!allowed.some((e) => e.code === code))
      return req.reject(
        403,
        `ERP ${req.data.erp} is not allowed for this user`,
      );

    cds.log("erp").info("ERP selected", { user: req.user.id, erp: code });
    return buildMe(req, code);
  });
});
