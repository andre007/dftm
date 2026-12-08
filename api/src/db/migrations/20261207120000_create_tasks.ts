import type { Knex } from 'knex';

export const up = async (knex: Knex): Promise<void> => {
  await knex.schema.createTable('tasks', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('title', 200).notNullable();
    t.string('description', 1024).nullable();
    t.timestamp('created_at', { useTz: true, precision: 3 }).notNullable().defaultTo(knex.fn.now());
  });
  await knex.raw('CREATE INDEX tasks_created_at_id_idx ON tasks (created_at DESC, id DESC)');
};

export const down = async (knex: Knex): Promise<void> => {
  await knex.schema.dropTable('tasks');
};
