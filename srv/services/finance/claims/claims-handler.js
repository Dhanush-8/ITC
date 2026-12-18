const claims = require("../../../mock/claims");
const claimFlags = require("./claim-flags");

const register = (srv) => {
  claimFlags.register(srv, srv.entities.ClaimFlags);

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
