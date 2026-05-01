const MEMBER_CODE_PREFIX = 'PTIJS-HTTS-';

const buildMemberCode = (userId) => `${MEMBER_CODE_PREFIX}${String(userId).padStart(3, '0')}`;

module.exports = {
  MEMBER_CODE_PREFIX,
  buildMemberCode,
};
