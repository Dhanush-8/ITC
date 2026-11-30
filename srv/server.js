const cds = require("@sap/cds");
const cov2ap = require("@cap-js-community/odata-v2-adapter");

cds.env.cov2ap = cds.env.cov2ap || {};
cds.env.cov2ap.path = "odata/v2";
cds.env.cov2ap.targetPath = "odata/v4";

cds.on("bootstrap", (app) => {
  app.use(cov2ap.singleton());
});

cds.on('served', () => {
  cds.log('env').info('Profiles:', cds.env._profiles || process.env.CDS_ENV,
                      '| PSPD URL:', cds.env.requires.ERP_PSPD?.credentials?.url);
});

module.exports = cds.server;