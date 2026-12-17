import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { EMAIL_REGISTRATION_REPOSITORY } from './domain/ports/email-registration.repository.js';
import { USER_AUTHENTICATION_REPOSITORY } from './domain/ports/user-authentication.repository.js';
import { ACCESS_TOKEN_IDENTITY_READER } from './application/ports/access-token-identity-reader.port.js';
import { PrismaAccessTokenIdentityReader } from './infrastructure/persistence/prisma-access-token-identity-reader.js';
import { PASSWORD_HASHER } from './application/ports/password-hasher.port.js';
import { PASSWORD_VERIFIER } from './application/ports/password-verifier.port.js';
import { EMAIL_VERIFICATION_TOKEN_FACTORY } from './application/ports/email-verification-token-factory.port.js';
import { ACCESS_TOKEN_ISSUER } from './application/ports/access-token-issuer.port.js';
import { ACCESS_TOKEN_VALIDATOR } from './application/ports/access-token-validator.port.js';
import { AUTH_SESSION_REPOSITORY } from './domain/ports/auth-session.repository.js';
import { REFRESH_TOKEN_FACTORY } from './application/ports/refresh-token-factory.port.js';
import {
  AUTH_SESSION_POLICY,
  type AuthSessionPolicy,
} from './application/ports/auth-session-policy.port.js';
import { PrismaAuthSessionRepository } from './infrastructure/persistence/prisma-auth-session.repository.js';
import { SecureRefreshTokenFactory } from './infrastructure/security/secure-refresh-token.factory.js';
import { RegisterWithEmailHandler } from './application/commands/register-with-email/register-with-email.handler.js';
import { VerifyEmailHandler } from './application/commands/verify-email/verify-email.handler.js';
import { LoginWithEmailHandler } from './application/commands/login-with-email/login-with-email.handler.js';
import { RefreshSessionHandler } from './application/commands/refresh-session/refresh-session.handler.js';
import { LogoutSessionHandler } from './application/commands/logout-session/logout-session.handler.js';
import { PrismaEmailRegistrationRepository } from './infrastructure/persistence/prisma-email-registration.repository.js';
import { PrismaUserAuthenticationRepository } from './infrastructure/persistence/prisma-user-authentication.repository.js';
import { Argon2PasswordHasher } from './infrastructure/security/argon2-password-hasher.js';
import { Argon2PasswordVerifier } from './infrastructure/security/argon2-password-verifier.js';
import { SecureEmailVerificationTokenFactory } from './infrastructure/security/secure-email-verification-token.factory.js';
import { JwtAccessTokenIssuer } from './infrastructure/security/jwt-access-token-issuer.js';
import { JwtAccessTokenValidator } from './infrastructure/security/jwt-access-token-validator.js';
import { BearerJwtStrategy } from './presentation/http/auth/strategies/bearer-jwt.strategy.js';
import { CookieJwtStrategy } from './presentation/http/auth/strategies/cookie-jwt.strategy.js';
import { OptionalPrincipalResolver } from './presentation/http/auth/resolvers/optional-principal.resolver.js';
import { IdentityAccessController } from './presentation/http/controllers/identity-access.controller.js';
import {
  AUTHENTICATION_STRATEGIES,
  type AuthenticationStrategy,
} from './presentation/http/auth/contracts/authentication-strategy.js';
import { ChangePasswordHandler } from './application/commands/change-password/change-password.handler.js';
import { SharedModule } from '../../shared/shared.module.js';
import { PASSWORD_RESET_REQUEST_STORE } from './application/ports/password-reset-request-store.port.js';
import { PrismaPasswordResetRequestStore } from './infrastructure/persistence/prisma-password-reset-request.store.js';
import { OutboundEmailModule } from '../outbound-email/outbound-email.module.js';
import { ForgotPasswordHandler } from './application/commands/forgot-password/forgot-password.handler.js';
import { PasswordPolicy } from './domain/services/password-policy.js';
import { PASSWORD_RESET_COMPLETION_STORE } from './application/ports/password-reset-completion-store.port.js';
import { PrismaPasswordResetCompletionStore } from './infrastructure/persistence/prisma-password-reset-completion.store.js';
import { ResetPasswordHandler } from './application/commands/reset-password/reset-password.handler.js';
import { PASSWORD_CHANGE_STORE } from './application/ports/password-change-store.port.js';
import { PrismaPasswordChangeStore } from './infrastructure/persistence/prisma-password-change.store.js';
import { EMAIL_VERIFICATION_COMPLETION_STORE } from './application/ports/email-verification-completion-store.port.js';
import { PrismaEmailVerificationCompletionStore } from './infrastructure/persistence/prisma-email-verification-completion.store.js';
import { IDENTITY_ACCESS_USER_LOOKUP } from './contracts/user-lookup.contract.js';

import { PrismaIdentityAccessUserLookup } from './infrastructure/persistence/prisma-identity-access-user-lookup.repository.js';

@Module({
  imports: [
    ConfigModule,
    CqrsModule,
    PrismaModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      }),
    }),

    SharedModule,
    OutboundEmailModule,
  ],
  controllers: [IdentityAccessController],
  providers: [
    PrismaEmailRegistrationRepository,
    PrismaEmailVerificationCompletionStore,
    PrismaUserAuthenticationRepository,
    PrismaAccessTokenIdentityReader,
    PrismaAuthSessionRepository,
    SecureRefreshTokenFactory,
    Argon2PasswordHasher,
    Argon2PasswordVerifier,
    SecureEmailVerificationTokenFactory,
    JwtAccessTokenIssuer,
    JwtAccessTokenValidator,
    BearerJwtStrategy,
    CookieJwtStrategy,
    RegisterWithEmailHandler,
    VerifyEmailHandler,
    LoginWithEmailHandler,
    RefreshSessionHandler,
    LogoutSessionHandler,
    ChangePasswordHandler,
    PrismaPasswordResetRequestStore,
    ForgotPasswordHandler,
    ResetPasswordHandler,
    PrismaPasswordResetCompletionStore,
    PrismaPasswordChangeStore,
    {
      provide: PasswordPolicy,
      useFactory: () => new PasswordPolicy(),
    },
    {
      provide: EMAIL_REGISTRATION_REPOSITORY,
      useExisting: PrismaEmailRegistrationRepository,
    },
    {
      provide: EMAIL_VERIFICATION_COMPLETION_STORE,
      useExisting: PrismaEmailVerificationCompletionStore,
    },
    {
      provide: USER_AUTHENTICATION_REPOSITORY,
      useExisting: PrismaUserAuthenticationRepository,
    },
    {
      provide: ACCESS_TOKEN_IDENTITY_READER,
      useExisting: PrismaAccessTokenIdentityReader,
    },
    {
      provide: PASSWORD_HASHER,
      useExisting: Argon2PasswordHasher,
    },
    {
      provide: PASSWORD_VERIFIER,
      useExisting: Argon2PasswordVerifier,
    },
    {
      provide: EMAIL_VERIFICATION_TOKEN_FACTORY,
      useExisting: SecureEmailVerificationTokenFactory,
    },
    {
      provide: AUTH_SESSION_REPOSITORY,
      useExisting: PrismaAuthSessionRepository,
    },
    {
      provide: REFRESH_TOKEN_FACTORY,
      useExisting: SecureRefreshTokenFactory,
    },
    {
      provide: PASSWORD_CHANGE_STORE,
      useExisting: PrismaPasswordChangeStore,
    },
    {
      provide: AUTH_SESSION_POLICY,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): AuthSessionPolicy => ({
        refreshTokenTtlSeconds: configService.getOrThrow<number>(
          'REFRESH_TOKEN_TTL_SECONDS',
        ),
        sessionTtlSeconds: configService.getOrThrow<number>(
          'AUTH_SESSION_TTL_SECONDS',
        ),
      }),
    },
    {
      provide: ACCESS_TOKEN_ISSUER,
      useExisting: JwtAccessTokenIssuer,
    },
    {
      provide: ACCESS_TOKEN_VALIDATOR,
      useExisting: JwtAccessTokenValidator,
    },
    {
      provide: PASSWORD_RESET_REQUEST_STORE,
      useExisting: PrismaPasswordResetRequestStore,
    },
    {
      provide: PASSWORD_RESET_COMPLETION_STORE,
      useExisting: PrismaPasswordResetCompletionStore,
    },
    {
      provide: AUTHENTICATION_STRATEGIES,
      inject: [BearerJwtStrategy, CookieJwtStrategy],
      useFactory: (
        bearerJwtStrategy: BearerJwtStrategy,
        cookieJwtStrategy: CookieJwtStrategy,
      ): readonly AuthenticationStrategy[] => [
        bearerJwtStrategy,
        cookieJwtStrategy,
      ],
    },
    {
      provide: IDENTITY_ACCESS_USER_LOOKUP,
      useClass: PrismaIdentityAccessUserLookup,
    },
    OptionalPrincipalResolver,
  ],
  exports: [
    AUTHENTICATION_STRATEGIES,
    IDENTITY_ACCESS_USER_LOOKUP,
    OptionalPrincipalResolver,
  ],
})
export class IdentityAccessModule {}
