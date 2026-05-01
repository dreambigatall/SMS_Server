export type PermissionSeed = {
  key: string;
  description?: string;
};

// Phase 1 seed list (expand over time; keys are stable API identifiers)
export const PERMISSIONS: PermissionSeed[] = [
  { key: 'create_student', description: 'Create student records' },
  { key: 'view_students', description: 'View student records' },
  { key: 'edit_students', description: 'Edit student records' },
  { key: 'edit_grades', description: 'Edit student grades' },
  { key: 'view_fees', description: 'View fees and billing data' },
  { key: 'generate_reports', description: 'Generate reports' },

  { key: 'manage_roles', description: 'Create/update roles and permissions' },
  { key: 'generate_invite_codes', description: 'Generate invite codes' },
  { key: 'approve_users', description: 'Approve pending users in the school' },
];
