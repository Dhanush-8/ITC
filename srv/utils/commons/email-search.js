"use strict";

const EMAIL_SEARCH_LENGTH = 19;

function getEmailSearchUsername(email) {
    const normalizedEmail = String(email ?? "").trim();
    const atIndex = normalizedEmail.indexOf("@");
    if (atIndex <= 0) {
        return "";
    }

    return normalizedEmail
        .slice(0, atIndex)
        .trim()
        .toUpperCase()
        .slice(0, EMAIL_SEARCH_LENGTH);
}

module.exports = { getEmailSearchUsername };
