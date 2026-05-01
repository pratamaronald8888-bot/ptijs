const getActiveSessionConflictMessage = (activeSessionCount) => {
  if (activeSessionCount > 1) {
    return 'Multiple active attendance sessions detected. Resolve them before continuing.';
  }

  if (activeSessionCount === 1) {
    return 'An active attendance session already exists. Close or cancel it before starting a new one.';
  }

  return null;
};

module.exports = {
  getActiveSessionConflictMessage,
};
