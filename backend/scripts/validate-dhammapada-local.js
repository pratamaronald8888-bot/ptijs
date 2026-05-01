const mysql = require('mysql2/promise');
const { env } = require('../src/config/env');

const ALLOWED_LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);
const ALLOWED_LOCAL_PORTS = new Set([3306, 3307]);

const assertSafeLocalTarget = () => {
  if (env.nodeEnv === 'production') {
    throw new Error('Validasi diblokir: NODE_ENV=production.');
  }

  if (!ALLOWED_LOCAL_HOSTS.has(env.db.host) || !ALLOWED_LOCAL_PORTS.has(Number(env.db.port))) {
    throw new Error(`Validasi diblokir: target database bukan lokal/testing (${env.db.host}:${env.db.port}).`);
  }
};

const pickRows = (rows) => rows.map((row) => ({ ...row }));

const main = async () => {
  assertSafeLocalTarget();

  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.name,
    charset: 'utf8mb4',
  });

  try {
    const [[chapterTotals]] = await connection.query(
      'SELECT COUNT(*) AS total_chapter FROM dhammapada_chapters'
    );
    const [[verseTotals]] = await connection.query(
      'SELECT COUNT(*) AS total_verse FROM dhammapada_verses WHERE deleted_at IS NULL'
    );
    const [[storySuccessTotals]] = await connection.query(
      `SELECT COUNT(*) AS total_story_success
       FROM dhammapada_verses
       WHERE deleted_at IS NULL
         AND story_status IN ('success', 'resolved_by_fallback', 'redirected')`
    );
    const [[storyFailedTotals]] = await connection.query(
      `SELECT COUNT(*) AS total_story_failed
       FROM dhammapada_verses
       WHERE deleted_at IS NULL
         AND story_status = 'failed'`
    );

    const [successSamples] = await connection.query(
      `SELECT
         c.chapter_number,
         c.chapter_title,
         v.verse_number,
         v.story_title,
         v.story_status,
         v.story_fetch_method,
         v.story_url
       FROM dhammapada_verses v
       INNER JOIN dhammapada_chapters c ON c.id = v.chapter_id
       WHERE v.deleted_at IS NULL
         AND v.story_status IN ('success', 'resolved_by_fallback', 'redirected')
       ORDER BY c.chapter_number ASC, v.verse_number ASC
       LIMIT 5`
    );

    const [failedSamples] = await connection.query(
      `SELECT
         c.chapter_number,
         c.chapter_title,
         v.verse_number,
         v.story_title,
         v.story_status,
         v.story_error_message,
         v.story_url
       FROM dhammapada_verses v
       INNER JOIN dhammapada_chapters c ON c.id = v.chapter_id
       WHERE v.deleted_at IS NULL
         AND v.story_status = 'failed'
       ORDER BY c.chapter_number ASC, v.verse_number ASC
       LIMIT 5`
    );

    console.log(JSON.stringify({
      ok: true,
      database: env.db.name,
      host: env.db.host,
      port: env.db.port,
      total_chapter: chapterTotals.total_chapter,
      total_verse: verseTotals.total_verse,
      total_story_success: storySuccessTotals.total_story_success,
      total_story_failed: storyFailedTotals.total_story_failed,
      sample_success_records: pickRows(successSamples),
      sample_failed_records: pickRows(failedSamples),
    }, null, 2));
  } finally {
    await connection.end();
  }
};

main().catch((error) => {
  console.error(JSON.stringify({
    ok: false,
    message: error.message,
  }, null, 2));
  process.exitCode = 1;
});
