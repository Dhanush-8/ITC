"use strict";

const fail = (req, error, target) =>
    req.error({ status: error.status, code: error.code, message: error.message, target });

const reject = (req, error, target) =>
    req.reject({ status: error.status, code: error.code, message: error.message, target });

module.exports = { fail, reject };
