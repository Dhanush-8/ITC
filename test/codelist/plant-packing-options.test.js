"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { filterPlantPackingOptions } = require("../../srv/services/codelist/lib/plant-packing-options");

const toOptions = (codes) =>
    codes
        .sort()
        .map((code) => ({ code, description: code }));
const allPackingTypes = toOptions([
    "BDL", "BP", "RPT", "R6A", "BO", "MON", "RL", "MOD", "GUN",
    "R6", "R7", "R6D", "R7D", "R6F", "R7F", "SH",
]);
const allPaperMachines = toOptions([
    "BPM1A", "BPM1", "BPM2", "BPM3", "BPM4", "BPM5", "BPM6", "BPM7",
    "EXP1", "RCC1", "KOVPM1", "RBM1", "TBNPM1", "TBNPM3", "TBNPM4",
    "BCMEX1",
]);
const allSubPackings = toOptions([
    "NRP", "EP", "RP", "WP", "R1", "R2", "R3", "R4", "R5", "R6",
    "R6D", "R7", "R7D", "R6F", "R7F", "R8", "R9", "R10", "STC",
    "CFC", "PL", "3CF", "3CD", "6CF", "4CF", "3PL", "IPL",
    "B1", "B2", "B3", "B4", "B5", "B6", "B7", "NKD",
]);

function getOptions(materialCode, plant, packingType) {
    return filterPlantPackingOptions({
        materialCode,
        plant,
        packingType,
        packingTypes: allPackingTypes,
        paperMachines: allPaperMachines,
        subPackings: allSubPackings,
    });
}

function codes(options) {
    return options.map(({ code }) => code);
}

test("filters packing types by material and plant, including 6xxx plants", () => {
    assert.deepEqual(codes(getOptions("S123", "2000").packingTypes), [
        "BDL", "BP", "R6A", "RPT",
    ]);
    assert.deepEqual(codes(getOptions("R123", "6000").packingTypes), [
        "GUN", "MOD", "R6A", "RL",
    ]);
    assert.deepEqual(codes(getOptions("R123", "5000").packingTypes), [
        "GUN", "MOD", "R6", "R6A", "R6D", "R6F", "R7", "R7D", "R7F", "RL",
    ]);
});

test("filters paper machines by plant and leaves other plants unrestricted", () => {
    assert.deepEqual(codes(getOptions("R123", "2000").paperMachines), [
        "BPM1A", "BPM2", "BPM3", "BPM4", "BPM5", "BPM6", "BPM7",
    ]);
    assert.deepEqual(codes(getOptions("R123", "5000").paperMachines), [
        "TBNPM1", "TBNPM3", "TBNPM4",
    ]);
    assert.equal(getOptions("R123", "6000").paperMachines.length, allPaperMachines.length);
});

test("filters sub-packing by material, plant, and packing type", () => {
    assert.deepEqual(codes(getOptions("R123", "5000", "R7").subPackings), ["R7", "STC"]);
    assert.deepEqual(codes(getOptions("R123", "5000", "R6D").subPackings), ["R6D"]);
    assert.deepEqual(codes(getOptions("B123", "3000", "BO").subPackings), [
        "3CD", "3CF", "3PL", "4CF", "6CF", "CFC", "IPL", "PL",
    ]);
    assert.equal(getOptions("R123", "4500", "MOD").subPackings.length, allSubPackings.length);
});
