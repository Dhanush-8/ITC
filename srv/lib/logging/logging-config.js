
"use strict";

const {
  normalizeLevel,
  LOG_PRIORITY
} = require("./logging-levels");

class LoggingConfig {

  constructor() {
    const initialLevel = cds.env.requires.logging?.level || "info";

    this.globalLevel = normalizeLevel(initialLevel);
    this.moduleLevels = new Map();
  }

  getLevel(moduleName) {
    return this.moduleLevels.get(moduleName)
      || this.globalLevel;
  }

  isEnabled(moduleName, requestedLevel) {
    const currentLevel = this.getLevel(moduleName);

    return LOG_PRIORITY[requestedLevel]
      <= LOG_PRIORITY[currentLevel];
  }

  setGlobalLevel(level) {
    this.globalLevel = normalizeLevel(level);
  }

  setModuleLevel(moduleName, level) {
    if (!moduleName) {
      throw new Error("Module name is required");
    }

    this.moduleLevels.set(
      moduleName,
      normalizeLevel(level)
    );
  }

  resetModuleLevel(moduleName) {
    this.moduleLevels.delete(moduleName);
  }

  getConfiguration() {
    return {
      globalLevel: this.globalLevel,
      moduleLevels: Object.fromEntries(
        this.moduleLevels
      )
    };
  }
}

// Singleton instance
module.exports = new LoggingConfig();
