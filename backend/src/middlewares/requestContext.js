const { randomUUID } = require('crypto');

const REQUEST_ID_HEADER = 'X-Request-Id';

const requestContext = (req, res, next) => {
  const incomingRequestId = typeof req.headers['x-request-id'] === 'string'
    ? req.headers['x-request-id'].trim()
    : '';

  const requestId = incomingRequestId || randomUUID();

  req.requestId = requestId;
  res.setHeader(REQUEST_ID_HEADER, requestId);
  next();
};

module.exports = {
  REQUEST_ID_HEADER,
  requestContext,
};
