
"use strict";

const cds = require("@sap/cds");

const configStore = require("../../lib/logging/logging-config-store");

module.exports = cds.service.impl(function () {

  this.on("getConfiguration", async () => {
    return JSON.stringify(
      await configStore.getConfiguration()
    );
  });

  this.on("setGlobalLevel", async (req) => {

    const { level } = req.data;

    try {
      const config = await configStore.updateGlobalLevel(level);

      return JSON.stringify(config);

    } catch (error) {
      return req.reject(400, error.message);
    }
  });

  this.on("setModuleLevel", async (req) => {

    const { moduleName, level } = req.data;

    try {
      const config = await configStore.updateModuleLevel(
        moduleName,
        level
      );

      return JSON.stringify(config);

    } catch (error) {
      return req.reject(400, error.message);
    }
  });

  this.on("resetModuleLevel", async (req) => {

    const { moduleName } = req.data;

    try {
      const config = await configStore.resetModuleLevel(
        moduleName
      );

      return JSON.stringify(config);

    } catch (error) {
      return req.reject(400, error.message);
    }
  });

});
