import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { JwtService } from '@nestjs/jwt';
import { LoginDto } from '../dto/login.dto';
import { User } from '../../users/entities/user.entity';
import { Role } from '../../roles/entities/role.entity';
import { School } from '../../schools/entities/school.entity';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { JwtPayload } from '../types/jwt-payload';

@Injectable()
export class LoginSessionService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly jwtService: JwtService,
  ) {}

  async login(dto: LoginDto) {
    const usersRepo = this.dataSource.getRepository(User);
    const schoolsRepo = this.dataSource.getRepository(School);
    const rolesRepo = this.dataSource.getRepository(Role);

    const user = await usersRepo.findOne({ where: { email: dto.email } });
    if (!user) throw new UnauthorizedException('Invalid credentials');

    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('Invalid credentials');

    if (user.status !== RecordStatus.ACTIVE) {
      throw new UnauthorizedException('Waiting for approval');
    }

    const school = await schoolsRepo.findOne({ where: { id: user.schoolId } });
    if (!school) throw new UnauthorizedException('School not found');
    if (school.status !== RecordStatus.ACTIVE) {
      throw new UnauthorizedException('Waiting for platform approval');
    }

    const role = await rolesRepo.findOne({
      where: { id: user.roleId },
      relations: { permissions: true },
    });
    if (!role) throw new UnauthorizedException('Role not found');

    const permissions = (role.permissions ?? []).map((p) => p.key);

    const payload: JwtPayload = {
      sub: user.id,
      schoolId: user.schoolId,
      permissions,
    };
    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      user: {
        id: user.id,
        schoolId: user.schoolId,
        roleId: user.roleId,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        permissions,
      },
    };
  }
}
