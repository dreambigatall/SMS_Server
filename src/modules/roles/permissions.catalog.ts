import { PermissionKeys } from './permission-keys';

export type PermissionSeed = {
  key: string;
  description?: string;
};

// Phase 1 seed list (expand over time; keys are stable API identifiers)
export const PERMISSIONS: PermissionSeed[] = [
  { key: PermissionKeys.CREATE_STUDENT, description: 'Create student records' },
  { key: PermissionKeys.VIEW_STUDENTS, description: 'View student records' },
  { key: PermissionKeys.EDIT_STUDENTS, description: 'Edit student records' },
  {
    key: PermissionKeys.DELETE_STUDENTS,
    description: 'Soft-delete student records without academic history',
  },
  { key: PermissionKeys.EDIT_GRADES, description: 'Edit student grades' },
  { key: PermissionKeys.VIEW_FEES, description: 'View fees and billing data' },
  { key: PermissionKeys.GENERATE_REPORTS, description: 'Generate reports' },

  {
    key: PermissionKeys.MANAGE_ROLES,
    description: 'Create/update roles and permissions',
  },
  {
    key: PermissionKeys.GENERATE_INVITE_CODES,
    description: 'Generate invite codes',
  },
  {
    key: PermissionKeys.APPROVE_USERS,
    description: 'Approve pending users in the school',
  },

  {
    key: PermissionKeys.VIEW_ACADEMICS,
    description:
      'View academic years, terms, classes, streams, sections, and subjects',
  },
  {
    key: PermissionKeys.MANAGE_ACADEMIC_YEARS,
    description: 'Create and manage academic years',
  },
  {
    key: PermissionKeys.MANAGE_ACADEMIC_TERMS,
    description: 'Create and manage academic terms',
  },
  {
    key: PermissionKeys.MANAGE_CLASS_LEVELS,
    description: 'Create and manage class levels (grades)',
  },
  {
    key: PermissionKeys.MANAGE_SECTIONS,
    description: 'Create and manage sections under class levels',
  },
  {
    key: PermissionKeys.MANAGE_SUBJECTS,
    description: 'Create and manage subjects (courses)',
  },
  {
    key: PermissionKeys.MANAGE_TEACHER_ASSIGNMENTS,
    description: 'Assign teachers to subjects, sections, and academic years',
  },
  {
    key: PermissionKeys.MANAGE_ENROLLMENTS,
    description: 'Enroll students into sections for a year',
  },
  {
    key: PermissionKeys.TAKE_ATTENDANCE,
    description: 'Take attendance for assigned sections',
  },
  {
    key: PermissionKeys.VIEW_ATTENDANCE,
    description: 'View attendance records and attendance sheets',
  },
  {
    key: PermissionKeys.MANAGE_ATTENDANCE,
    description: 'Manage attendance for all sections and staff',
  },
  {
    key: PermissionKeys.ENTER_GRADES,
    description: 'Create assessments and enter grades for assigned classes',
  },
  {
    key: PermissionKeys.VIEW_GRADEBOOK,
    description: 'View gradebook assessments and scores',
  },
  {
    key: PermissionKeys.MANAGE_GRADEBOOK,
    description: 'Manage gradebook assessments and scores for all classes',
  },
  {
    key: PermissionKeys.MANAGE_EXAMS,
    description: 'Create and manage formal exam periods for the school',
  },
  {
    key: PermissionKeys.ENTER_EXAM_SCORES,
    description: 'Enter official exam scores for assigned subject sections',
  },
  {
    key: PermissionKeys.VIEW_EXAM_SCORES,
    description: 'View official exam scores',
  },
  {
    key: PermissionKeys.MANAGE_RESULT_RULES,
    description: 'Create and manage configurable grading scales and formulas',
  },
  {
    key: PermissionKeys.VIEW_RESULT_RULES,
    description: 'View grading scales and academic result formulas',
  },
  {
    key: PermissionKeys.VIEW_PARENT_PORTAL,
    description: 'Access the parent portal and view linked children',
  },
  {
    key: PermissionKeys.VIEW_CHILD_ATTENDANCE,
    description: 'View attendance records for linked children',
  },
  {
    key: PermissionKeys.VIEW_CHILD_REPORT_CARDS,
    description: 'View published report cards for linked children',
  },
  {
    key: PermissionKeys.MANAGE_STUDENT_ACCOUNTS,
    description: 'Create, reset and disable student login accounts',
  },
  {
    key: PermissionKeys.VIEW_STUDENT_PORTAL,
    description: 'Access the student portal for your own records',
  },
  {
    key: PermissionKeys.MANAGE_ONLINE_EXAMS,
    description: 'Create and manage every online exam in the school',
  },
  {
    key: PermissionKeys.AUTHOR_ONLINE_EXAMS,
    description: 'Create online exams for your assigned subject sections',
  },
  {
    key: PermissionKeys.TAKE_ONLINE_EXAMS,
    description: 'Take online exams assigned to your class',
  },
];
