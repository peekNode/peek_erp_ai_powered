/**
 * Replaces the old unique constraints of existing databases by the named rules of the models.
 *
 * `unique: true` on a column makes sync({ alter: true }) add one more identical constraint at
 * every start. Unique rules are therefore written as an index named `uq_…` in the model, with
 * the number as its last field. Runs before sync; does nothing once the old ones are gone.
 */
async function applyUniqueRules(sequelize) {
  const rules = Object.values(sequelize.models).flatMap((model) =>
    (model.options.indexes || [])
      .filter((index) => index.unique && index.name?.startsWith('uq_'))
      .map((index) => ({ table: model.getTableName(), name: index.name, fields: index.fields })),
  );

  await sequelize.transaction(async (transaction) => {
    for (const { table, name, fields } of rules) {
      const [old] = await sequelize.query(
        `SELECT k.conname FROM pg_constraint k
           JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1]
          WHERE k.conrelid = to_regclass(:table) AND k.contype = 'u'
            AND cardinality(k.conkey) = 1 AND a.attname = :column`,
        { replacements: { table, column: fields.at(-1) }, transaction },
      );
      if (!old.length) continue;
      // The new rule first, so that the numbers are protected all the time
      const columns = fields.map((f) => `"${f}"`).join(', ');
      await sequelize.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS "${name}" ON "${table}" (${columns})`,
        { transaction },
      );
      const drops = old.map((k) => `DROP CONSTRAINT "${k.conname}"`).join(', ');
      await sequelize.query(`ALTER TABLE "${table}" ${drops}`, { transaction });
      console.log(`[unique rules] ${table}: ${old.length} old constraints replaced by ${name}`);
    }
  });
}

module.exports = { applyUniqueRules };
