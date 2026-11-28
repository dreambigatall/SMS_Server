import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, ManyToOne } from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Subject } from './subject.entity';
import { Section } from './section.entity';
import { AcademicYear } from './academic-year.entity';
import { AcademicTerm } from './academic-term.entity';
import { TeacherAssignmentRole } from '../enums/teacher-assignment-role.enum';

@Entity({ name: 'teacher_assignments' })
export class TeacherAssignment extends BaseEntity {
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  teacher!: User;

  @ManyToOne(() => Subject, { onDelete: 'CASCADE' })
  subject!: Subject;

  @ManyToOne(() => Section, { onDelete: 'CASCADE' })
  section!: Section;

  @ManyToOne(() => AcademicYear, { onDelete: 'CASCADE' })
  academicYear!: AcademicYear;

  @ManyToOne(() => AcademicTerm, { nullable: true, onDelete: 'CASCADE' })
  academicTerm?: AcademicTerm | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: TeacherAssignmentRole.PRIMARY,
  })
  role!: TeacherAssignmentRole;
}
