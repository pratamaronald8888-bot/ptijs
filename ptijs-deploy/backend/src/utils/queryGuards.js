const createMissingSchemaError = (message) => {
  const error = new Error(message);
  error.statusCode = 500;
  return error;
};

const hasColumns = (existingColumns, requiredColumns = []) =>
  requiredColumns.every((column) => existingColumns.has(String(column || '').toLowerCase()));

const hasIndexes = (existingIndexes, requiredIndexes = []) =>
  requiredIndexes.every((indexName) => existingIndexes.has(String(indexName || '').toLowerCase()));

module.exports = {
  createMissingSchemaError,
  hasColumns,
  hasIndexes,
};
