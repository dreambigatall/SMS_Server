import 'reflect-metadata';
import dataSource from '../data-source';
import { In } from 'typeorm';
import { Permission } from '../../modules/roles/entities/permission.entity';
import { PERMISSIONS } from '../../modules/roles/permissions.catalog';
import { RecordStatus } from '../../common/enums/record-status.enum';

async function seedPermissions() {
  await dataSource.initialize();
  try {
    const repo = dataSource.getRepository(Permission);

    const keys = PERMISSIONS.map((p) => p.key);
    const existing = await repo.find({ where: { key: In(keys) } });
    const existingByKey = new Map(existing.map((p) => [p.key, p]));

    const toInsert: Permission[] = [];
    const toUpdate: Permission[] = [];

    for (const seed of PERMISSIONS) {
      const found = existingByKey.get(seed.key);
      if (!found) {
        const created = repo.create({
          key: seed.key,
          description: seed.description ?? null,
          status: RecordStatus.ACTIVE,
        });
        toInsert.push(created);
        continue;
      }

      const nextDescription = seed.description ?? null;
      if (
        found.description !== nextDescription ||
        found.status !== RecordStatus.ACTIVE
      ) {
        found.description = nextDescription;
        found.status = RecordStatus.ACTIVE;
        toUpdate.push(found);
      }
    }

    if (toInsert.length) await repo.save(toInsert);
    if (toUpdate.length) await repo.save(toUpdate);

    // Optional: warn about unknown permissions in DB
    // (we don't delete anything automatically in Phase 1)
    const total = await repo.count();

    console.log(
      `Seeded permissions. inserted=${toInsert.length} updated=${toUpdate.length} total_in_db=${total}`,
    );
  } finally {
    await dataSource.destroy();
  }
}

seedPermissions().catch((err) => {
  console.error(err);
  process.exit(1);
});
