import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { envValidationSchema } from './config/env.validation';
import { DatabaseModule } from './database/database.module';
import { CommonModule } from './common/common.module';
import { SchoolsModule } from './modules/schools/schools.module';
import { AuthModule } from './modules/auth/auth.module';
import { RolesModule } from './modules/roles/roles.module';
import { InviteCodesModule } from './modules/invite-codes/invite-codes.module';
import { StudentsModule } from './modules/students/students.module';
import { UsersModule } from './modules/users/users.module';
import { AcademicsModule } from './modules/academics/academics.module';
import { ParentPortalModule } from './modules/parent-portal/parent-portal.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { SessionsModule } from './modules/sessions/sessions.module';
import { StudentPortalModule } from './modules/student-portal/student-portal.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: envValidationSchema,
      validationOptions: {
        abortEarly: false,
      },
    }),
    DatabaseModule,
    CommonModule,
    SchoolsModule,
    AuthModule,
    RolesModule,
    InviteCodesModule,
    UsersModule,
    StudentsModule,
    AcademicsModule,
    ParentPortalModule,
    StudentPortalModule,
    NotificationsModule,
    SessionsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
