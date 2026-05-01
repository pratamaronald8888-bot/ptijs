const parseUserId = (value) => {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const canAccessUserResource = (actor, targetUserId) => {
  const normalizedTargetUserId = parseUserId(targetUserId);

  if (!actor || !normalizedTargetUserId) {
    return false;
  }

  return actor.role === 'admin' || Number(actor.id) === normalizedTargetUserId;
};

module.exports = {
  canAccessUserResource,
  parseUserId,
};
