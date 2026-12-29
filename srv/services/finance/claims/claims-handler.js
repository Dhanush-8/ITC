const claims = require("../../../mock/claims");
const claimSubmission = require("./claim-submission");
const claimDocuments = require("./claim-documents");

const register = (srv) => {
  claimSubmission.register(srv);
  claimDocuments.register(srv);

  srv.on("getClaims", () => claims.list());

  srv.on("getClaim", (req) => {
    const { ID } = req.data || {};
    if (!ID) return req.reject(400, "Claim ID is required");

    const claim = claims.find(ID);
    if (!claim) return req.reject(404, `Claim ${ID} not found`);

    return claim;
  });
};

module.exports = { register };
