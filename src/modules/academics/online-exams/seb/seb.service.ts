import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';
import { AppErrorCodes } from '../../../../common/errors/app-error-codes';
import {
  AppBadRequestException,
  AppForbiddenException,
} from '../../../../common/errors/app-exceptions';
import { parseCorsOrigins } from '../../../../config/cors';
import type { OnlineExam } from '../../entities/online-exam.entity';
import {
  SebRequestContext,
  SebVerificationResult,
  verifySebRequest,
} from './seb-verification';

export type SebLinkPayload = {
  examId: string;
  schoolId: string;
  userId: string;
  exp: number;
};

/** Shared SEB plumbing: request verification, launch links, public URLs. */
@Injectable()
export class SebService {
  constructor(private readonly config: ConfigService) {}

  get publicApiUrl(): string | undefined {
    return this.config.get<string>('PUBLIC_API_URL') || undefined;
  }

  /** Frontend origin used for start/quit URLs and the JS fallback check. */
  get appOrigins(): string[] {
    const origins = new Set<string>();
    const app = this.config.get<string>('PUBLIC_APP_URL');
    if (app) origins.add(new URL(app).origin);
    for (const o of parseCorsOrigins(this.config.get<string>('CORS_ORIGINS'))) {
      try {
        origins.add(new URL(o).origin);
      } catch {
        // ignore malformed entries; env validation covers the common case
      }
    }
    return [...origins];
  }

  get appUrl(): string | null {
    return this.appOrigins[0] ?? null;
  }

  /** URLs the teacher puts into the SEB Config Tool. */
  sebUrlsFor(examId: string) {
    const app = this.appUrl;
    return {
      startUrl: app ? `${app}/seb/start` : null,
      examStartUrl: app ? `${app}/seb/start?exam=${examId}` : null,
      quitUrl: app ? `${app}/seb/finished` : null,
      appOrigins: this.appOrigins,
    };
  }

  verify(
    exam: Pick<OnlineExam, 'sebConfigKeys' | 'sebBrowserExamKeys'>,
    ctx: SebRequestContext | undefined,
  ): SebVerificationResult {
    return verifySebRequest(
      {
        configKeys: exam.sebConfigKeys ?? [],
        browserExamKeys: exam.sebBrowserExamKeys ?? [],
      },
      ctx,
      this.appOrigins,
    );
  }

  /** Throws SEB_REQUIRED when the exam needs SEB and the request isn't from it. */
  assertAllowed(
    exam: Pick<
      OnlineExam,
      'id' | 'sebRequired' | 'sebConfigKeys' | 'sebBrowserExamKeys'
    >,
    ctx: SebRequestContext | undefined,
  ): SebVerificationResult | null {
    if (!exam.sebRequired) return null;
    const result = this.verify(exam, ctx);
    if (!result.ok) {
      throw new AppForbiddenException(
        'This exam must be taken in Safe Exam Browser using the configuration from your school.',
        AppErrorCodes.SEB_REQUIRED,
        { examId: exam.id, reason: result.reason },
      );
    }
    return result;
  }

  // ---- signed launch links (the .seb download needs no login)

  createLinkToken(payload: Omit<SebLinkPayload, 'exp'>): {
    token: string;
    expiresAt: Date;
  } {
    const ttl = this.config.get<number>('SEB_LINK_TTL_SECONDS') ?? 600;
    const exp = Math.floor(Date.now() / 1000) + ttl;
    const body = Buffer.from(
      JSON.stringify({ ...payload, exp } satisfies SebLinkPayload),
    ).toString('base64url');
    return {
      token: `${body}.${this.sign(body)}`,
      expiresAt: new Date(exp * 1000),
    };
  }

  verifyLinkToken(token: string): SebLinkPayload {
    const invalid = () =>
      new AppBadRequestException(
        'This Safe Exam Browser link is invalid or has expired. Start the exam again from your exam list.',
        AppErrorCodes.SEB_LINK_INVALID,
      );
    const [body, signature] = token.split('.');
    if (!body || !signature) throw invalid();
    const expected = Buffer.from(this.sign(body));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      throw invalid();
    }
    let payload: SebLinkPayload;
    try {
      payload = JSON.parse(
        Buffer.from(body, 'base64url').toString('utf8'),
      ) as SebLinkPayload;
    } catch {
      throw invalid();
    }
    if (
      typeof payload.exp !== 'number' ||
      payload.exp * 1000 < Date.now() ||
      !payload.examId ||
      !payload.schoolId
    ) {
      throw invalid();
    }
    return payload;
  }

  /** sebs:// makes SEB download over HTTPS; seb:// over plain HTTP. */
  toSebScheme(httpUrl: string): string {
    return httpUrl
      .replace(/^https:\/\//i, 'sebs://')
      .replace(/^http:\/\//i, 'seb://');
  }

  private sign(body: string): string {
    const secret = this.config.getOrThrow<string>('JWT_SECRET');
    return createHmac('sha256', `${secret}:seb-link`)
      .update(body)
      .digest('base64url');
  }
}
