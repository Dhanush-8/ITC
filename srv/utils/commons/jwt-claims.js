
"use strict";

function getJwtClaims(user) {
  const jwt = user?.authInfo?.token?.jwt;

  if (!jwt) {
    return {};
  }

  try {
    const [, payload] = jwt.split(".");

    return JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    );
  } catch {
    return {};
  }
}

function getScopes(user) {
  const claims = getJwtClaims(user);

  return Array.isArray(claims.scope)
    ? claims.scope
    : [];
}

function getApplicationRoles(user) {
  const claims = getJwtClaims(user);

  const roleCollections =
    claims["xs.system.attributes"]?.["xs.rolecollections"];

  return Array.isArray(roleCollections)
    ? roleCollections
    : [];
}

module.exports = {
  getJwtClaims,
  getScopes,
  getApplicationRoles
};
