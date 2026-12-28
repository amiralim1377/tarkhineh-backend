import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedPrincipal } from '../../../../identity-access/presentation/http/auth/contracts/authentication-strategy.js';
import { AuthType } from '../../../../identity-access/presentation/http/auth/contracts/auth-type.enum.js';
import { Auth } from '../../../../identity-access/presentation/http/auth/decorators/auth.decorator.js';
import { CurrentUser } from '../../../../identity-access/presentation/http/auth/decorators/current-user.decorator.js';
import {
  ApiProblemBadRequestResponse,
  ApiProblemResponse,
  ApiProblemServiceUnavailableResponse,
  ApiProblemUnauthorizedResponse,
} from '../../../../../shared/presentation/http/api-problem-response.decorator.js';
import { AcceptMembershipInvitationCommand } from '../../../application/commands/accept-membership-invitation/accept-membership-invitation.command.js';
import { AcceptMembershipInvitationResponseDto } from '../dto/accept-membership-invitation-response.dto.js';
import { AcceptMembershipInvitationDto } from '../dto/accept-membership-invitation.dto.js';

@ApiTags('Membership Invitations')
@Auth(AuthType.Bearer, AuthType.Cookie)
@ApiBearerAuth()
@Controller('membership-invitations')
export class MembershipInvitationsController {
  constructor(private readonly commandBus: CommandBus) {}

  @Post('accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Accept a Membership Invitation',
    description:
      'Accepts a pending organization or branch membership invitation for the authenticated user.',
  })
  @ApiBody({ type: AcceptMembershipInvitationDto })
  @ApiOkResponse({
    description: 'Membership invitation accepted successfully.',
    type: AcceptMembershipInvitationResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request body is invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The invitation email does not match the authenticated user.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description:
      'Membership invitation, organization, branch, or user was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description:
      'The invitation is expired or not pending, user email is unverified, or target org/branch/membership state prevents acceptance.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async acceptInvitation(
    @Body() body: AcceptMembershipInvitationDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<AcceptMembershipInvitationResponseDto> {
    const result = await this.commandBus.execute(
      new AcceptMembershipInvitationCommand(principal.userId, body.token),
    );

    return AcceptMembershipInvitationResponseDto.from(result);
  }
}
