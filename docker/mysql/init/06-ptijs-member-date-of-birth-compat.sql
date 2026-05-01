ALTER TABLE `member_profiles`
  ADD COLUMN IF NOT EXISTS `date_of_birth` DATE NULL AFTER `phone`;
