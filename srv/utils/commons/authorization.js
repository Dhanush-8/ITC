
"use strict";

const APP_ROLE_PREFIX = ".AppRole.";

function getApplicationRoles(user) {
  const scopes = Array.isArray(user?.scopes)
    ? user.scopes
    : [];

  return scopes
    .filter(scope => scope.includes(APP_ROLE_PREFIX))
    .map(scope => scope.split(APP_ROLE_PREFIX).pop());
}

module.exports = {
  getApplicationRoles
};
