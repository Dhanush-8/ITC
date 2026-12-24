"use strict";

function normalize(value) {
  return String(value ?? "")
    .trim()
    .toUpperCase();
}

function isPlant6xxx(plant) {
  return /^6/.test(plant);
}

function filterCodes(options, codes) {
  if (!codes) {
    return options;
  }

  const allowedCodes = new Set(codes);
  return options.filter(({ code }) => allowedCodes.has(normalize(code)));
}

function getPackingTypeCodes(materialPrefix, plant) {
  if (materialPrefix === "S") {
    return ["BDL", "BP", "RPT", "R6A"];
  }
  if (materialPrefix === "B") {
    return ["BO", "MON", "R6A"];
  }
  if (materialPrefix !== "R") {
    return null;
  }

  if (plant === "5000") {
    return ["RL", "MOD", "GUN", "R6", "R7", "R6D", "R7D", "R6F", "R7F", "R6A"];
  }
  if (["2000", "3000", "4000", "4500"].includes(plant) || isPlant6xxx(plant)) {
    return ["RL", "MOD", "GUN", "R6A"];
  }

  return null;
}

function getPaperMachineCodes(plant) {
  const plantMachineCodes = {
    "2000": ["BPM1A", "BPM2", "BPM3", "BPM4", "BPM5", "BPM6", "BPM7"],
    "3000": ["EXP1", "RCC1"],
    "4000": ["KOVPM1"],
    "4500": ["RBM1"],
    "5000": ["TBNPM1", "TBNPM3", "TBNPM4"],
  };
  return plantMachineCodes[plant] ?? null;
}

function getSubPackingCodes(materialPrefix, plant, packingType) {
  if (materialPrefix === "R") {
    if (["2000", "3000", "4000"].includes(plant) && packingType === "RL") {
      return ["NRP", "EP", "RP", "WP"];
    }

    if (plant === "5000") {
      if (packingType === "RL") {
        return [
          "NRP",
          "EP",
          "RP",
          "WP",
          "R1",
          "R2",
          "R3",
          "R4",
          "R5",
          "R8",
          "R9",
          "R10",
        ];
      }
      if (["R6", "R6D", "R7D", "R6F", "R7F"].includes(packingType)) {
        return [packingType];
      }
      if (packingType === "R7") {
        return ["R7", "STC"];
      }
      if (packingType === "GUN") {
        return ["R4", "R5"];
      }
    }
  }

  if (materialPrefix === "B" && packingType === "BO") {
    if (["2000", "3000", "4000"].includes(plant)) {
      return ["CFC", "PL", "3CF", "3CD", "6CF", "4CF", "3PL", "IPL"];
    }
    if (plant === "5000") {
      return ["CFC", "PL", "B1", "B2", "B3", "B4", "B5", "B6", "B7"];
    }
  }

  return null;
}

function filterPlantPackingOptions({
  materialCode,
  plant: plantValue,
  packingType: packingTypeValue,
  packingTypes,
  paperMachines,
  subPackings,
}) {
  const materialPrefix = normalize(materialCode).charAt(0);
  const plant = normalize(plantValue);
  const packingType = normalize(packingTypeValue);

  return {
    packingTypes: filterCodes(
      packingTypes,
      getPackingTypeCodes(materialPrefix, plant),
    ),
    paperMachines: filterCodes(
      paperMachines,
      getPaperMachineCodes(plant),
    ),
    subPackings: filterCodes(
      subPackings,
      getSubPackingCodes(materialPrefix, plant, packingType),
    ),
  };
}

module.exports = { filterPlantPackingOptions };
