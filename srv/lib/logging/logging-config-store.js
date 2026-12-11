
"use strict";

const loggingConfig = require("./logging-config");

class LoggingConfigStore {

  async getConfiguration() {
    return loggingConfig.getConfiguration();
  }

  async updateGlobalLevel(level) {
    loggingConfig.setGlobalLevel(level);
    return this.getConfiguration();
  }

  async updateModuleLevel(moduleName, level) {
    loggingConfig.setModuleLevel(moduleName, level);
    return this.getConfiguration();
  }

  async resetModuleLevel(moduleName) {
    loggingConfig.resetModuleLevel(moduleName);
    return this.getConfiguration();
  }
}

module.exports = new LoggingConfigStore();
